#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { convert } from '../src/convert.js';
import { reportDiagram } from '../src/report.js';

const HELP = `Converts PlantUML diagrams to Mermaid.

  puml2mermaid diagram.puml > diagram.mmd
  cat diagram.puml | puml2mermaid

The Mermaid text goes to the standard output. What could not be converted goes to the standard error.

  --markdown   Put each diagram in a \`\`\`mermaid block, ready for a README. It is always so if there are several.
  --help       Show this text.

Exit code: 0 if all the diagrams were converted, 1 if one was not, 2 if there was nothing to read.`;

const STANDARD_INPUT = 0;

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { markdown: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help || (positionals.length === 0 && process.stdin.isTTY)) {
    console.log(HELP);
    return;
  }
  const files = positionals.length > 0 ? positionals : [STANDARD_INPUT];
  const diagrams = files.flatMap(readDiagrams);
  const converted = diagrams.filter(({ mermaid }) => mermaid);
  const inBlocks = values.markdown || converted.length > 1;
  const texts = converted.map(({ mermaid }) => (inBlocks ? markdownBlock(mermaid) : mermaid));
  if (texts.length > 0) console.log(texts.join('\n\n'));
  for (const diagram of diagrams) {
    for (const line of reportDiagram(diagram)) console.error(line);
  }
  if (converted.length < diagrams.length) process.exitCode = 1;
}

function markdownBlock(mermaid) {
  return `\`\`\`mermaid\n${mermaid}\n\`\`\``;
}

function readDiagrams(file) {
  const name = file === STANDARD_INPUT ? 'input' : file;
  return convert(readFileSync(file, 'utf8')).map((diagram) => ({ ...diagram, name }));
}

try {
  main();
} catch (error) {
  console.error(`puml2mermaid: ${error.message}`);
  process.exitCode = 2;
}
