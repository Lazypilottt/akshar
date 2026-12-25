import { scriptOf, scriptsOf, words } from '@akshar/script';

console.log(scriptOf('ক'.codePointAt(0)!));

// Many scripts share the danda.
console.log(scriptsOf('।'.codePointAt(0)!).slice(0, 5));

console.log(words('UPI से 500 रुपये').map(({ text, script }) => [text, script]));
