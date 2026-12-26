import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, reasons } from './helpers.js';

test('a whole component diagram', () => {
  const { kind, mermaid, losses } = convertBody(
    'left to right direction',
    'actor User',
    'cloud Internet {',
    '  [Web shop] as shop',
    '  database "Orders" as db',
    '}',
    'User --> shop : buys',
    'shop ..> db',
  );
  assert.equal(kind, 'component');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'flowchart LR',
    '  User(("User"))',
    '  subgraph Internet["Internet"]',
    '    shop["Web shop"]',
    '    db[("Orders")]',
    '  end',
    '  User -->|"buys"| shop',
    '  shop -.-> db',
  ].join('\n'));
});

test('use cases, with a line that points to the left', () => {
  const lines = mermaidLines(':Clerk: as C', '(Sell a book) as sell', 'sell <.. C : <<include>>');
  assert.ok(lines.includes('sell(["Sell a book"])'));
  assert.ok(lines.includes('C -.->|"#lt;#lt;include#gt;#gt;"| sell'));
});

test('a note is a box joined to what it is about', () => {
  const lines = mermaidLines('[A]', 'note right of [A] : careful');
  assert.ok(lines.includes('note_1["careful"]'));
  assert.ok(lines.includes('note_1 -.- A'));
});

test('a hidden line only places things, so it is not drawn', () => {
  assert.ok(!mermaidLines('[A]', '[B]', '[A] -[hidden]-> [B]').some((line) => line.includes('-->')));
});

test('a label of several lines', () => {
  assert.ok(mermaidLines('usecase Pay as "Pay', 'by card"').includes('Pay(["Pay<br/>by card"])'));
});

test('macros of other files are reported', () => {
  assert.deepEqual(reasons('!include icons.puml', '[A]'), ['the file is not read, so what it defines is missing']);
});
