import { checkFormats, groupInLakhs } from '@akshar/script';

console.log(groupInLakhs('14500000'));

for (const { found, problem, expected } of checkFormats('कुल 145,000 ₹, 11/18/2026 तक', 'hi'))
  console.log(problem, '·', found, '→', expected);
