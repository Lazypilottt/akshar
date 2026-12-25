import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parse, parseExpression, type ParserOptions } from '@babel/parser';
import type { Expression, File, JSXElement, JSXFragment, JSXText, Node } from '@babel/types';
import { parse as parseVue, type ElementNode, type TemplateChildNode } from '@vue/compiler-dom';

/** A message that the code asks for. */
export interface Ref {
  key: string;
  /** The text that stands in the code, for example a defaultMessage. */
  fallback?: string | undefined;
  /** Whether the function is known to translate. Otherwise only the key looks like one. */
  known: boolean;
}

/** One part of a text that code puts together. */
export type Atom =
  /** One message, or one of several. */
  | { type: 'message'; refs: Ref[]; optional?: boolean }
  | { type: 'text'; text: string; optional?: boolean }
  /** A value that is only known when the app runs. In a template it can also be an icon. */
  | { type: 'value'; name: string; isElement?: boolean; optional?: boolean }
  /** The edge of an element inside the text, such as a link. */
  | { type: 'edge' }
  /** Something that is not part of the same text: a block, a list, a line break. */
  | { type: 'gap' };

/** A place in the code where a message stands next to something else. */
export interface Join {
  file: string;
  line: number;
  atoms: Atom[];
  /** Whether these are parts of a template and not of one string. */
  isTemplate: boolean;
}

const TRANSLATE = new Set(['t', '$t', 'tc', '$tc', 'translate', 'formatMessage', '$formatMessage']);
const MESSAGE_ELEMENT = /^(?:FormattedMessage|FormattedHTMLMessage|Trans|i18n-t|I18nT|i18n)$/;
const INLINE =
  /^(?:a|abbr|b|bdi|bdo|cite|code|em|i|kbd|mark|q|s|small|span|strong|sub|sup|time|u|var)$/;
/** Attributes that nobody reads. */
const NOT_TEXT =
  /^(?:class|className|id|key|ref|href|src|to|type|name|style|value|for|htmlFor|role|rel|target|is|slot|path|d|data-.*|on[A-Z].*)$/;
const LOGGER = /^(?:console|log|logger|debug|warn|assert|invariant)$/;

type Defined = Map<string, Ref>;
interface Module {
  file: string;
  /** Messages that this file defines, by the name of the object and their name in it. */
  defined: Map<string, Defined>;
  /** The name under which each is exported. */
  exported: Map<string, string>;
  scripts: File[];
  template?: ElementNode;
}

function optionsFor(file: string, lang?: string): ParserOptions {
  const name = lang ? `x.${lang}` : file;
  const isTypeScript = /\.[cm]?tsx?$/.test(name);
  const plugins: ParserOptions['plugins'] = ['decorators', isTypeScript ? 'typescript' : 'flow'];
  // In plain TypeScript <T>value is a cast, not an element.
  if (!/\.[cm]?ts$/.test(name)) plugins.push('jsx');
  return { sourceType: 'module', allowReturnOutsideFunction: true, errorRecovery: true, plugins };
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

const SKIPPED_KEYS = new Set([
  'loc',
  'leadingComments',
  'trailingComments',
  'innerComments',
  'extra',
]);
function childrenOf(node: Node): Node[] {
  const list: Node[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (SKIPPED_KEYS.has(key)) continue;
    if (Array.isArray(value)) list.push(...value.filter(isNode));
    else if (isNode(value)) list.push(value);
  }
  return list;
}

/** Takes away what TypeScript and brackets put around an expression. */
function bare(node: Node): Node {
  switch (node.type) {
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
    case 'TSTypeAssertion':
    case 'AwaitExpression':
      return bare(
        (node as { expression?: Node; argument?: Node }).expression ??
          (node as { argument: Node }).argument,
      );
    default:
      return node;
  }
}

/** The last name of a callee: t in i18n.t. */
function nameOfCallee(node: Node): string | undefined {
  const callee = bare(node);
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression') {
    return callee.property.type === 'Identifier' && !callee.computed
      ? callee.property.name
      : undefined;
  }
  return undefined;
}

function fixedString(node: Node | null | undefined): string | undefined {
  if (!node) return undefined;
  const inner = bare(node);
  if (inner.type === 'StringLiteral') return inner.value;
  if (inner.type === 'TemplateLiteral' && inner.expressions.length === 0) {
    return inner.quasis[0]!.value.cooked ?? undefined;
  }
  return undefined;
}

function property(node: Node | undefined, name: string): Node | undefined {
  if (node?.type !== 'ObjectExpression') return undefined;
  for (const item of node.properties) {
    if (item.type !== 'ObjectProperty' || item.computed) continue;
    const key = item.key.type === 'Identifier' ? item.key.name : fixedString(item.key);
    if (key === name) return item.value;
  }
  return undefined;
}

/** { id: 'cart.title', defaultMessage: 'Your cart' }, as FormatJS has it. */
function descriptor(node: Node | undefined): Ref | undefined {
  const fallback = fixedString(property(node, 'defaultMessage'));
  const key = fixedString(property(node, 'id')) ?? fallback;
  return key === undefined ? undefined : { key, fallback, known: true };
}

/** A short name for a value, for the placeholder of a better message. */
function nameOfValue(node: Node): string {
  const inner = bare(node);
  switch (inner.type) {
    case 'Identifier':
      return camel(inner.name);
    case 'NumericLiteral':
      return 'number';
    case 'MemberExpression':
    case 'OptionalMemberExpression': {
      if (inner.property.type !== 'Identifier' || inner.computed) return nameOfValue(inner.object);
      return inner.property.name === 'length' ? 'count' : camel(inner.property.name);
    }
    case 'CallExpression':
    case 'OptionalCallExpression': {
      const [first] = inner.arguments;
      const name = nameOfCallee(inner.callee);
      const isMethod = /^(?:to[A-Z]\w*|trim\w*|format|slice|join)$/.test(name ?? '');
      if (isMethod && 'object' in inner.callee) return nameOfValue(inner.callee.object as Node);
      const argument = first && first.type !== 'NumericLiteral' ? nameOfValue(first) : 'value';
      return argument === 'value' && name ? camel(name) : argument;
    }
    default:
      return 'value';
  }
}
const camel = (name: string) =>
  (/^[A-Z\d_]+$/.test(name) ? name.toLowerCase() : name)
    .replace(/^[_$]+|[_$]+$/g, '')
    .replace(/_+(\w)/g, (_, letter: string) => letter.toUpperCase())
    .replace(/^\w/, (letter) => letter.toLowerCase()) || 'value';

/** JSX removes line breaks and the spaces around them. */
const jsxText = ({ value }: JSXText) =>
  value.includes('\n')
    ? value
        .split('\n')
        .map((line, index, lines) => {
          const start = index === 0 ? line : line.trimStart();
          return index === lines.length - 1 ? start : start.trimEnd();
        })
        .filter(Boolean)
        .join(' ')
    : value;

/** Finds every place in one file where messages are put together with something else. */
class Reader {
  readonly joins: Join[] = [];
  readonly #constants = new Map<string, Atom[] | null>();

  constructor(
    private readonly file: string,
    private readonly hasKey: (key: string) => boolean,
    private readonly defined: Map<string, Defined>,
  ) {}

  readScript(ast: File) {
    this.#findConstants(ast.program);
    this.#visit(ast.program);
  }

  /** const label = t('label') can stand in for the message. */
  #findConstants(node: Node) {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init) {
      const refs = this.#message(node.init);
      // The same name with another meaning elsewhere in the file says nothing.
      if (refs) {
        const { name } = node.id;
        this.#constants.set(name, this.#constants.has(name) ? null : [{ type: 'message', refs }]);
      }
    }
    for (const child of childrenOf(node)) this.#findConstants(child);
  }

  #message(node: Node | null | undefined): Ref[] | undefined {
    if (!node) return undefined;
    const inner = bare(node);
    if (inner.type !== 'CallExpression' && inner.type !== 'OptionalCallExpression')
      return undefined;
    const name = nameOfCallee(inner.callee);
    const [first, second] = inner.arguments;
    if (!first) return this.#ofObject(inner);
    const known = name !== undefined && TRANSLATE.has(name);
    if (known) {
      const object = descriptor(first);
      if (object) return [object];
      const named = this.#defined(first);
      if (named) return [named];
    }
    const choice = bare(first);
    const keys =
      choice.type === 'ConditionalExpression'
        ? [fixedString(choice.consequent), fixedString(choice.alternate)]
        : [fixedString(choice.type === 'ArrayExpression' ? choice.elements[0] : choice)];
    if (keys.every((key) => key !== undefined && (known || this.hasKey(key)))) {
      const fallback = fixedString(second) ?? fixedString(property(second, 'defaultValue'));
      return keys.map((key) => ({
        key: key!,
        fallback,
        // Another function with the name of a message, such as "home", may do anything.
        known: known || /[._:]/.test(key!),
      }));
    }
    // capitalize(t('title')) is still the message.
    if (inner.arguments.length === 1 && !known)
      return this.#message(first) ?? this.#ofObject(inner);
    return this.#ofObject(inner);
  }

  /** t('title').toUpperCase() */
  #ofObject(node: Node): Ref[] | undefined {
    const { callee } = node as { callee: Node };
    return callee.type === 'MemberExpression' ? this.#message(callee.object) : undefined;
  }

  #defined(node: Node): Ref | undefined {
    const inner = bare(node);
    if (inner.type !== 'MemberExpression' || inner.object.type !== 'Identifier') return undefined;
    const name = inner.property.type === 'Identifier' ? inner.property.name : undefined;
    return name === undefined ? undefined : this.defined.get(inner.object.name)?.get(name);
  }

  /** The parts of a string expression. Expressions inside values go to `rest`, to be read later. */
  #atoms(node: Node, rest: Node[]): Atom[] {
    const inner = bare(node);
    const refs = this.#message(inner);
    if (refs) {
      rest.push(...childrenOf(inner));
      return [{ type: 'message', refs }];
    }
    const text = fixedString(inner);
    if (text !== undefined) return text ? [{ type: 'text', text }] : [];
    if (inner.type === 'Identifier') {
      const known = this.#constants.get(inner.name);
      if (known) return known;
    }
    const parts = partsOf(inner);
    if (parts) {
      return parts.flatMap((part): Atom[] =>
        typeof part === 'string'
          ? part
            ? [{ type: 'text', text: part }]
            : []
          : this.#atoms(part, rest),
      );
    }
    const choices = choicesOf(inner);
    if (choices) {
      const all = choices.map((choice) => this.#atoms(choice, rest));
      const messages = all.filter((atoms) => atoms.some((atom) => atom.type === 'message'));
      if (inner.type === 'ConditionalExpression') rest.push(inner.test);
      const [first] = messages;
      if (first) {
        // n === 1 ? t('item') : t('items')
        const single = messages.flatMap(([only, ...more]) =>
          only?.type === 'message' && more.length === 0 ? only.refs : [],
        );
        if (messages.length > 1 && single.length >= messages.length) {
          return [{ type: 'message', refs: single }];
        }
        return messages.length < all.length
          ? first.map((atom) => ({ ...atom, optional: true }))
          : first;
      }
    }
    rest.push(inner);
    return [{ type: 'value', name: nameOfValue(inner) }];
  }

  #visit(node: Node) {
    if (node.type === 'CallExpression' && 'callee' in node) {
      const callee = bare(node.callee);
      const owner = callee.type === 'MemberExpression' ? callee.object : callee;
      if (owner.type === 'Identifier' && LOGGER.test(owner.name)) return;
    }
    if (node.type === 'NewExpression' && /Error$/.test(nameOfCallee(node.callee) ?? '')) return;
    if (node.type === 'JSXAttribute' && node.name.type === 'JSXIdentifier') {
      if (NOT_TEXT.test(node.name.name)) {
        // Event handlers can hold elements and texts of their own.
        if (!/^on[A-Z]/.test(node.name.name)) return;
      }
    }
    if (node.type === 'JSXElement' || node.type === 'JSXFragment') return this.#element(node);
    const rest: Node[] = [];
    if (partsOf(node)) {
      this.#add(node.loc!.start.line, this.#atoms(node, rest), false);
      for (const other of rest) this.#visitInside(other);
      return;
    }
    this.#visitInside(node);
  }

  #visitInside(node: Node) {
    for (const child of childrenOf(node)) this.#visit(child);
  }

  #element(node: JSXElement | JSXFragment) {
    if (node.type === 'JSXElement') {
      for (const attribute of node.openingElement.attributes) this.#visit(attribute);
      if (MESSAGE_ELEMENT.test(tagOf(node))) return;
    }
    const rest: Node[] = [];
    const atoms = this.#inside(node, rest);
    const hasOwnMessage = !isOneExpression(node.children) && depthOfMessages(atoms) === 0;
    const line = lineOfFirst(node) ?? node.loc!.start.line;
    if (hasOwnMessage) this.#add(line, atoms, true);
    for (const child of node.children) {
      // A string inside {…} that was not part of a longer text, and elements with texts of their own.
      if (child.type === 'JSXExpressionContainer' && !hasOwnMessage) this.#visit(child.expression);
      else if (child.type === 'JSXElement' || child.type === 'JSXFragment') this.#visit(child);
    }
    if (hasOwnMessage) for (const other of rest) this.#visitInside(other);
  }

  /** What a reader sees inside an element, with links and other inline elements. */
  #inside(node: JSXElement | JSXFragment, rest: Node[]): Atom[] {
    return node.children.flatMap((child): Atom[] => {
      if (child.type === 'JSXText') {
        const text = jsxText(child);
        return text ? [{ type: 'text', text }] : [];
      }
      if (child.type === 'JSXFragment') return this.#inside(child, rest);
      if (child.type === 'JSXSpreadChild') return [{ type: 'gap' }];
      if (child.type === 'JSXExpressionContainer') {
        if (child.expression.type === 'JSXEmptyExpression') return [];
        if (hasElement(child.expression)) {
          rest.push(child);
          return [{ type: 'gap' }];
        }
        return this.#atoms(child.expression, rest).map((atom) =>
          atom.type === 'value' ? { ...atom, isElement: true } : atom,
        );
      }
      const tag = tagOf(child);
      if (MESSAGE_ELEMENT.test(tag)) {
        const ref = messageOfElement(child);
        return ref ? [{ type: 'message', refs: [ref] }] : [{ type: 'gap' }];
      }
      const isComponent = /^[A-Z]|\./.test(tag);
      if (!isComponent && !INLINE.test(tag)) return [{ type: 'gap' }];
      if (child.children.length === 0) {
        return isComponent ? [{ type: 'edge' }, elementValue(tag), { type: 'edge' }] : [];
      }
      return [{ type: 'edge' }, ...this.#inside(child, []), { type: 'edge' }];
    });
  }

  readTemplate(node: ElementNode) {
    for (const prop of node.props) {
      if (prop.type !== 7 || prop.name === 'for' || prop.name === 'on') continue;
      const name = prop.arg && 'content' in prop.arg ? prop.arg.content : '';
      if (prop.name === 'bind' && NOT_TEXT.test(name)) continue;
      this.#visitExpression(prop.exp);
    }
    if (MESSAGE_ELEMENT.test(node.tag)) return;
    const rest: Node[] = [];
    const atoms = this.#insideVue(node, rest);
    const isSingle = node.children.length === 1 && node.children[0]!.type === 5;
    const hasOwnMessage = !isSingle && depthOfMessages(atoms) === 0;
    if (hasOwnMessage) {
      const first = node.children.find((child) => child.type === 5) ?? node;
      this.#add(first.loc.start.line, atoms, true);
      for (const other of rest) this.#visitInside(other);
    }
    for (const child of node.children) {
      if (child.type === 1) this.readTemplate(child);
      else if (child.type === 5 && !hasOwnMessage) this.#visitExpression(child.content);
    }
  }

  #visitExpression(node: { content?: unknown; loc: { start: { line: number } } } | undefined) {
    if (typeof node?.content !== 'string') return;
    const expression = readExpression(node.content, node.loc.start.line);
    if (expression) this.#visit(expression);
  }

  #insideVue(node: ElementNode, rest: Node[]): Atom[] {
    return node.children.flatMap((child: TemplateChildNode): Atom[] => {
      if (child.type === 2) return child.content ? [{ type: 'text', text: child.content }] : [];
      if (child.type === 5) {
        const source = 'content' in child.content ? child.content.content : '';
        const expression = readExpression(source, child.loc.start.line);
        return expression ? this.#atoms(expression, rest) : [{ type: 'value', name: 'value' }];
      }
      if (child.type !== 1) return [];
      if (MESSAGE_ELEMENT.test(child.tag)) return [{ type: 'gap' }];
      const isComponent = /^[A-Z]|-/.test(child.tag);
      const isList = child.props.some((prop) => prop.type === 7 && prop.name === 'for');
      if (isList || (!isComponent && !INLINE.test(child.tag))) return [{ type: 'gap' }];
      if (child.children.length === 0) {
        return isComponent ? [{ type: 'edge' }, elementValue(child.tag), { type: 'edge' }] : [];
      }
      return [{ type: 'edge' }, ...this.#insideVue(child, []), { type: 'edge' }];
    });
  }

  #add(line: number, atoms: Atom[], isTemplate: boolean) {
    const shown = atoms.filter((atom) => atom.type !== 'edge' && atom.type !== 'gap');
    if (shown.length < 2 || !shown.some((atom) => atom.type === 'message')) return;
    this.joins.push({ file: this.file, line, atoms, isTemplate });
  }
}

/** <p>{a + b}</p> holds one string, which is not a template with parts. */
const isOneExpression = (children: (JSXElement | JSXFragment)['children']) => {
  const shown = children.filter((child) => child.type !== 'JSXText' || child.value.trim() !== '');
  return shown.length === 1 && shown[0]!.type === 'JSXExpressionContainer';
};

const elementValue = (tag: string): Atom => ({
  type: 'value',
  name: camel(tag.replace(/^.*\./, '').replaceAll('-', '_')),
  isElement: true,
});

/** 0 when a message stands directly in the element, 1 when all are in links and the like. */
function depthOfMessages(atoms: Atom[]): number {
  let isInside = false;
  for (const atom of atoms) {
    if (atom.type === 'edge') isInside = !isInside;
    else if (atom.type === 'message' && !isInside) return 0;
  }
  return 1;
}

const tagOf = (node: JSXElement): string => {
  const { name } = node.openingElement;
  if (name.type === 'JSXIdentifier') return name.name;
  if (name.type === 'JSXMemberExpression')
    return `${'name' in name.object ? name.object.name : ''}.${name.property.name}`;
  return name.name.name;
};

/** <FormattedMessage id="…" defaultMessage="…"/> and <Trans i18nKey="…"/> */
function messageOfElement(node: JSXElement): Ref | undefined {
  const values = new Map<string, string | undefined>();
  for (const attribute of node.openingElement.attributes) {
    if (attribute.type !== 'JSXAttribute' || typeof attribute.name.name !== 'string') continue;
    const { value } = attribute;
    values.set(
      attribute.name.name,
      fixedString(value?.type === 'JSXExpressionContainer' ? value.expression : value),
    );
  }
  const fallback = values.get('defaultMessage') ?? values.get('defaults');
  const key = values.get('id') ?? values.get('i18nKey') ?? values.get('keypath') ?? fallback;
  return key === undefined ? undefined : { key, fallback, known: true };
}

const hasElement = (node: Node): boolean =>
  node.type === 'JSXElement' || node.type === 'JSXFragment' || childrenOf(node).some(hasElement);

/** The first line with something to see, which is more useful than the line of the tag. */
function lineOfFirst(node: JSXElement | JSXFragment): number | undefined {
  const first = node.children.find(
    (child) => child.type !== 'JSXText' || child.value.trim() !== '',
  );
  return first?.loc?.start.line;
}

/** The parts of a + b, `a ${b}` and [a, b].join(' '). */
function partsOf(node: Node): (Node | string)[] | undefined {
  if (node.type === 'BinaryExpression' && node.operator === '+') return [node.left, node.right];
  if (node.type === 'TemplateLiteral' && node.expressions.length > 0) {
    return node.quasis.flatMap((quasi, index) => {
      const next = node.expressions[index];
      return [quasi.value.cooked ?? '', ...(next ? [next] : [])];
    });
  }
  if (
    node.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    node.callee.object.type === 'ArrayExpression' &&
    nameOfCallee(node.callee) === 'join'
  ) {
    const between = node.arguments.length === 0 ? ',' : (fixedString(node.arguments[0]) ?? ' ');
    return node.callee.object.elements.flatMap((item, index) =>
      item ? (index > 0 ? [between, item] : [item]) : [],
    );
  }
  return undefined;
}

function choicesOf(node: Node): Node[] | undefined {
  if (node.type === 'ConditionalExpression') return [node.consequent, node.alternate];
  if (node.type === 'LogicalExpression') {
    return node.operator === '&&'
      ? [node.right, { type: 'StringLiteral', value: '' } as Node]
      : [node.left, node.right];
  }
  return undefined;
}

/** The parser wants all three for code that is only a part of a file. */
const startAt = (line: number) => ({ startLine: line, startColumn: 0, startIndex: 0 });

function readExpression(source: string, line: number): Expression | undefined {
  try {
    return parseExpression(source, { ...optionsFor('x.ts'), ...startAt(line) });
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

/** Collects defineMessages({ … }) and the names under which a file exports them. */
function findDefined(module: Module, node: Node) {
  const messagesIn = (value: Node | null | undefined): Defined | undefined => {
    const call = value && bare(value);
    if (call?.type !== 'CallExpression' || nameOfCallee(call.callee) !== 'defineMessages') return;
    const list = call.arguments[0];
    if (list?.type !== 'ObjectExpression') return undefined;
    const found: Defined = new Map();
    for (const item of list.properties) {
      if (item.type !== 'ObjectProperty') continue;
      const ref = descriptor(item.value);
      const name = item.key.type === 'Identifier' ? item.key.name : fixedString(item.key);
      if (ref && name !== undefined) found.set(name, ref);
    }
    return found;
  };
  if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier') {
    const found = messagesIn(node.init);
    if (found) {
      module.defined.set(node.id.name, found);
      module.exported.set(node.id.name, node.id.name);
    }
  }
  if (node.type === 'ExportDefaultDeclaration') {
    const found = messagesIn(node.declaration);
    if (found) module.defined.set('default', found);
    if (node.declaration.type === 'Identifier') {
      module.exported.set('default', node.declaration.name);
    } else if (found) {
      module.exported.set('default', 'default');
    }
  }
  for (const child of childrenOf(node)) findDefined(module, child);
}

/** Adds what a file imports from others: import messages from './messages'. */
function addImported(module: Module, modules: Map<string, Module>) {
  for (const ast of module.scripts) {
    for (const node of ast.program.body) {
      if (node.type !== 'ImportDeclaration' || !node.source.value.startsWith('.')) continue;
      const path = resolve(dirname(module.file), node.source.value);
      const other = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '/index.ts', '/index.js']
        .map((end) => modules.get(path + end))
        .find((found) => found !== undefined);
      for (const item of other ? node.specifiers : []) {
        const name =
          item.type === 'ImportDefaultSpecifier'
            ? 'default'
            : item.type === 'ImportSpecifier' && item.imported.type === 'Identifier'
              ? item.imported.name
              : undefined;
        const found = other!.defined.get(other!.exported.get(name ?? '') ?? '');
        if (found) module.defined.set(item.local.name, found);
      }
    }
  }
}

function readModule(file: string, source: string): Module {
  const module: Module = { file, defined: new Map(), exported: new Map(), scripts: [] };
  if (file.endsWith('.vue')) {
    const root = parseVue(source, { parseMode: 'sfc', onError: () => undefined });
    for (const node of root.children) {
      if (node.type !== 1) continue;
      if (node.tag === 'template') module.template = node;
      const [text] = node.children;
      if (node.tag !== 'script' || text?.type !== 2) continue;
      const lang = node.props.find((prop) => prop.type === 6 && prop.name === 'lang');
      const { line } = text.loc.start;
      const options = optionsFor(file, (lang?.type === 6 && lang.value?.content) || 'js');
      module.scripts.push(parse(text.content, { ...options, ...startAt(line) }));
    }
  } else {
    module.scripts.push(parse(source, optionsFor(file)));
  }
  for (const ast of module.scripts) findDefined(module, ast.program);
  return module;
}

/** Every place in the files where a message is put together with something else. */
export async function findJoins(
  files: readonly string[],
  hasKey: (key: string) => boolean,
  onNote: (note: string) => void,
): Promise<Join[]> {
  const modules = new Map<string, Module>();
  for (const file of files) {
    try {
      modules.set(file, readModule(file, await readFile(file, 'utf8')));
    } catch (error) {
      onNote(`Akshar cannot read ${file}: ${(error as Error).message.split('\n')[0]}`);
    }
  }
  return [...modules.values()].flatMap((module) => {
    addImported(module, modules);
    return joinsOf(module, hasKey);
  });
}

/** The same for one file, given as text. */
export const findJoinsIn = (file: string, source: string, hasKey: (key: string) => boolean) =>
  joinsOf(readModule(file, source), hasKey);

function joinsOf(module: Module, hasKey: (key: string) => boolean): Join[] {
  const reader = new Reader(module.file, hasKey, module.defined);
  for (const ast of module.scripts) reader.readScript(ast);
  if (module.template) reader.readTemplate(module.template);
  return reader.joins;
}
