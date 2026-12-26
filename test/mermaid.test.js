// Asks Mermaid itself if it understands what we write.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import mermaid from 'mermaid';
import { convert } from '../src/convert.js';

const EXAMPLES = new URL('../examples/', import.meta.url);

for (const file of readdirSync(EXAMPLES)) {
  test(`Mermaid accepts examples/${file}`, async () => {
    const [{ mermaid: text }] = convert(readFileSync(new URL(file, EXAMPLES), 'utf8'));
    await assert.doesNotReject(mermaid.parse(text));
  });
}

test('Mermaid accepts text with every special character', async () => {
  const text = '#1; "a" <b> {c} [d] (e) 50% `f` g:h | i \\\\ end';
  const starts = ['A -> B', 'class A\nA --> B', '[A] --> [B]', '[*] --> A'];
  const steps = [`start\n:${text};`, `if (${text}) then (${text})\n:A;\nendif`, `|${text.replace('|', '')}|\n:A;`];
  for (const start of starts) {
    const body = `${start} : ${text}`;
    await assert.doesNotReject(mermaid.parse(convert(body)[0].mermaid), body);
  }
  for (const body of steps) await assert.doesNotReject(mermaid.parse(convert(body)[0].mermaid), body);
});
