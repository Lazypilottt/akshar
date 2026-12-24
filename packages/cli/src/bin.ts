#!/usr/bin/env node
import { createProgram } from './cli';

try {
  await createProgram().parseAsync();
} catch (error) {
  // Problems the user can solve are one plain sentence; the stack is there when asked for.
  console.error(error instanceof Error && !process.env['DEBUG'] ? error.message : error);
  process.exitCode = 1;
}
