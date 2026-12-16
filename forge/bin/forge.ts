#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
import { main } from '../src/interfaces/cli.ts';

main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
  process.stderr.write(`fatal: ${err?.stack ?? err}\n`);
  process.exitCode = 1;
});
