import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, reasons } from './helpers.js';

test('things and lines keep their colours', () => {
  const lines = ['package P #navy {', '[A] #LightBlue', '}', '[A] --> [B]'];
  lines.push('[A] -[#red]-> [B]', '[B] --> [A] #line:F00');
  assert.deepEqual(mermaidLines(...lines).slice(-4), [
    'style P fill:#000080,color:#ffffff', 'style A fill:#add8e6,color:#000000', 'linkStyle 1 stroke:#ff0000',
    'linkStyle 2 stroke:#ff0000',
  ]);
  assert.deepEqual(reasons(...lines), []);
  assert.deepEqual(reasons('[A] #nocolour', '[A] --> [B] #line:red;line.bold'), ['styling', 'styling']);
});

test('a note about a line is part of its text', () => {
  const lines = mermaidLines('[A] --> [B] : uses', 'note on link : why', 'note right of [A] : hi');
  assert.ok(lines.includes('A -->|"uses<br/>why"| B'));
  assert.deepEqual(reasons('[A] -[hidden]-> [B]', 'note on link : why'), ['there is no line for this note']);
});

test('a label can be in quotes, and have the counts in it', () => {
  const lines = mermaidLines('[A] --> [B] : "uses"', '[A] --> [B] : "1" has "many"');
  assert.deepEqual(lines.slice(-2), ['A -->|"uses"| B', 'A -->|"1 has many"| B']);
});

test('the ends that a flowchart does not have, and the direction in which a text is read, are reported', () => {
  const end = 'Mermaid does not have this end of a line';
  for (const arrow of ['--|>', '<|--', '--*', 'o--', '--(', '-(0-', '--#']) {
    assert.deepEqual(reasons(`[A] ${arrow} [B]`), [end], arrow);
  }
  for (const arrow of ['-->', '<--', '<..>', '->>', '--', '-[bold]-']) {
    assert.deepEqual(reasons(`[A] ${arrow} [B]`), [], arrow);
  }
  assert.deepEqual(reasons('[A] --> [B] : drives >'), [
    'Mermaid has no triangle for the direction in which the text is read',
  ]);
});

test('a direction next to a name is of the line', () => {
  const lines = mermaidLines(
    'component shop', 'component bank', 'shop-down->bank', 'shop-l-bank', 'shop-up[#red]->bank', 'web-shop --> bank',
  );
  assert.deepEqual(lines.filter((line) => line.includes('--')), [
    'shop --> bank', 'shop --- bank', 'shop --> bank', 'web_shop --> bank',
  ]);
});

test('the space before "as" can be left out', () => {
  const { mermaid, losses } = convertBody(
    'node "Web shop"as shop {', 'component [Orders]as orders', '}', '[Pay]as pay', ':Buyer:as buyer',
  );
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'flowchart TB',
    '  subgraph shop["Web shop"]',
    '    orders["Orders"]',
    '  end',
    '  pay["Pay"]',
    '  buyer(("Buyer"))',
  ].join('\n'));
});

test('a text in brackets can have more brackets in its lines', () => {
  const body = ['node Panel [', 'Switches [x]', 'see [[https://a.org the shop]]', 'USB', ']', 'Panel --> [B]'];
  assert.ok(mermaidLines(...body).includes('Panel["Switches [x]<br/>see the shop<br/>USB"]'));
  assert.deepEqual(reasons(...body), ['the web address is not kept']);
  assert.ok(mermaidLines('node Panel [', 'Switches', 'USB]', '[B]').includes('Panel["Switches<br/>USB"]'));
});

test('what is not kept of a thing is reported', () => {
  assert.deepEqual(reasons('component A [[https://a.org]]'), ['the web address is not kept']);
  assert.ok(mermaidLines('component A <<(S,#ff0000) server>>').includes('A["A<br/>«server»"]'));
});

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
  assert.ok(lines.includes('C -.->|"«include»"| sell'));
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
