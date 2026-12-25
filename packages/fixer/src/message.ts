/**
 * Messages of a translation file, seen as fixed words and the blocks between them: placeholders
 * such as {name}, {{name}}, %s and whole plural rules. A shorter text has to keep every block.
 */
import { loosely } from '@akshar/checkers';

export interface Block {
  source: string;
  start: number;
  end: number;
}

export function blocksOf(message: string): Block[] {
  const blocks: Block[] = [];
  const add = (start: number, end: number) =>
    blocks.push({ source: message.slice(start, end), start, end });
  for (let at = 0; at < message.length; at++) {
    const printf = /^%(?:\d+\$|\(\w+\))?[sd@]/.exec(message.slice(at));
    if (printf) {
      add(at, at + printf[0].length);
      at += printf[0].length - 1;
    } else if (message[at] === '{' || message.startsWith('%{', at)) {
      const start = at;
      let depth = 0;
      for (; at < message.length; at++) {
        if (message[at] === '{') depth++;
        else if (message[at] === '}' && --depth === 0) break;
      }
      add(start, at + 1);
    }
  }
  return blocks;
}

/**
 * The words that a screen shows for each block, in order. Undefined when the screen shows
 * something other than this message.
 */
export function valuesOn(shown: string, message: string): string[] | undefined {
  let end = 0;
  const parts = blocksOf(message).map((block) => {
    const before = message.slice(end, block.start);
    end = block.end;
    return `${loosely(before)}([^]*?)`;
  });
  const found = new RegExp(`^\\s*${parts.join('')}${loosely(message.slice(end))}\\s*$`, 'u').exec(
    shown,
  );
  return found?.slice(1);
}

/** Whether two messages have the same blocks, in any order. */
export function sameBlocks(one: string, other: string): boolean {
  const list = (message: string) => blocksOf(message).map((block) => block.source);
  return list(one).sort().join('\n') === list(other).sort().join('\n');
}

export const withoutBlocks = (message: string): string =>
  blocksOf(message).reduceRight(
    (text, { start, end }) => `${text.slice(0, start)} ${text.slice(end)}`,
    message,
  );

/** Puts the words of the screen into another version of a message with the same blocks. */
export function fillIn(message: string, from: string, values: string[]): string {
  const waiting = new Map<string, string[]>();
  blocksOf(from).forEach(({ source }, index) =>
    waiting.set(source, [...(waiting.get(source) ?? []), values[index]!]),
  );
  let end = 0;
  let text = '';
  for (const block of blocksOf(message)) {
    text += message.slice(end, block.start) + (waiting.get(block.source)?.shift() ?? '');
    end = block.end;
  }
  return (text + message.slice(end)).replace(/\s+/g, ' ').trim();
}
