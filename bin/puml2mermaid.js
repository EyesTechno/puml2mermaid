#!/usr/bin/env node
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { convert } from '../src/convert.js';
import { includesOf, isFolder, isMarkdown, readText, writeWhole } from '../src/files.js';
import { planFiles } from '../src/migrate.js';
import { reportDiagram } from '../src/report.js';

const HELP = `Converts PlantUML diagrams to Mermaid.

  puml2mermaid diagram.puml > diagram.mmd
  cat diagram.puml | puml2mermaid
  puml2mermaid docs README.md            Say what would change in these folders and Markdown files.
  puml2mermaid --write docs README.md    Change it.

The Mermaid text goes to the standard output. What could not be converted goes to the standard error.

  --markdown   Put each diagram in a \`\`\`mermaid block, ready for a README. It is always so if there are several.
  --write      Replace the PlantUML blocks of the Markdown files, and write each diagram of the PlantUML files
               in a .mmd file next to it. A block that would lose something important stays as it is.
  --accept-losses  Replace those blocks too.
  --help       Show this text.

Exit code: 0 if all the diagrams were converted, 1 if one was not, 2 if a file could not be read or written.`;

const STANDARD_INPUT = 0;

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      markdown: { type: 'boolean' },
      write: { type: 'boolean' },
      'accept-losses': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help || (positionals.length === 0 && process.stdin.isTTY)) {
    console.log(HELP);
    return;
  }
  if (values.write && positionals.length === 0) throw new Error('--write needs the files or folders to change');
  if (values.write || positionals.some((path) => isFolder(path) || isMarkdown(path))) {
    migrate(positionals, { write: values.write, acceptLosses: values['accept-losses'] });
    return;
  }
  printDiagrams(positionals.length > 0 ? positionals : [STANDARD_INPUT], values);
}

function printDiagrams(files, values) {
  const diagrams = files.flatMap(readDiagrams);
  const converted = diagrams.filter(({ mermaid }) => mermaid);
  const inBlocks = values.markdown || converted.length > 1;
  const texts = converted.map(({ mermaid }) => (inBlocks ? markdownBlock(mermaid) : mermaid));
  if (texts.length > 0) console.log(texts.join('\n\n'));
  for (const diagram of diagrams) {
    for (const line of reportDiagram(diagram)) console.error(line);
  }
  if (converted.length < diagrams.length) process.exitCode = 1;
  if (diagrams.some(({ isUnreadable }) => isUnreadable)) process.exitCode = 2;
}

/** Converts files where they are, or only says what would change. */
function migrate(paths, { write, acceptLosses }) {
  const planned = planFiles(paths, { acceptLosses });
  const plans = write ? planned.map(writePlan) : planned;
  for (const plan of plans) {
    for (const line of plan.done) console.log(`${write ? 'converted' : 'would convert'} ${line}`);
    for (const line of plan.left) console.error(`not converted ${line}`);
    for (const line of plan.losses) console.error(line);
  }
  const count = plans.flatMap(({ done }) => done).length;
  if (!write && count > 0) console.log('Nothing has been written. Add --write to do it.');
  if (count === 0) console.log('There is nothing to convert.');
  if (plans.some(({ left }) => left.length > 0)) process.exitCode = 1;
  if (plans.some(({ isUnreadable }) => isUnreadable)) process.exitCode = 2;
}

/** One file that cannot be written does not stop the others. */
function writePlan(plan) {
  try {
    for (const { file, text } of plan.writes) writeWhole(file, text);
    return plan;
  } catch (error) {
    return { ...plan, done: [], left: [...plan.left, error.message], isUnreadable: true };
  }
}

function markdownBlock(mermaid) {
  return `\`\`\`mermaid\n${mermaid}\n\`\`\``;
}

/** One file that cannot be read does not stop the others. */
function readDiagrams(file) {
  const isInput = file === STANDARD_INPUT;
  const name = isInput ? 'input' : file;
  try {
    const text = readText(file);
    const readInclude = isInput ? undefined : includesOf(file, dirname(file));
    return convert(text, { readInclude }).map((diagram) => ({ ...diagram, name }));
  } catch (error) {
    return [{ name, problem: error.message, isUnreadable: true }];
  }
}

try {
  main();
} catch (error) {
  console.error(`puml2mermaid: ${error.message}`);
  process.exitCode = 2;
}
