import { Command } from 'commander';

const PLANNED: [name: string, description: string][] = [
  ['run', 'capture every screen in every language and check it'],
  ['report', 'build the static report for a run'],
  ['eval', 'score a run against a list of planted bugs'],
  ['strings', 'check translation files and source code for concatenated sentences'],
  ['fix', 'suggest CSS fixes and shorter translations'],
  ['baseline', 'accept known findings, with a reason and an expiry date'],
  ['compare', 'compare two runs: new, fixed and unchanged findings'],
];

export function createProgram(): Command {
  const program = new Command('akshar')
    .description('Finds layout and script bugs in web apps that speak Indian languages.')
    .version('0.0.0')
    .showHelpAfterError();
  for (const [name, description] of PLANNED) {
    program
      .command(name)
      .description(`${description} (not built yet)`)
      .allowUnknownOption()
      .action(() => {
        console.error(`"akshar ${name}" is planned but not built yet.`);
        process.exitCode = 2;
      });
  }
  return program;
}
