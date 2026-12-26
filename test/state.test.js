import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, reasons } from './helpers.js';

test('a whole state diagram', () => {
  const { kind, mermaid, losses } = convertBody(
    '[*] --> Idle',
    'Idle : waits',
    'state "At work" as Busy {',
    '  [*] --> Reading',
    '}',
    'Idle --> Busy : start',
    'Busy --> [*]',
  );
  assert.equal(kind, 'state');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'stateDiagram-v2',
    '  [*] --> Idle',
    '  state "Idle" as Idle',
    '  Idle : waits',
    '  state "At work" as Busy {',
    '    [*] --> Reading',
    '  }',
    '  Idle --> Busy : start',
    '  Busy --> [*]',
  ].join('\n'));
});

test('a state with braces and nothing inside is a normal state', () => {
  assert.deepEqual(mermaidLines('[*] --> A', 'state B {', '}').slice(1), ['[*] --> A', 'state "B" as B']);
});

test('an arrow of a state that is written inside it goes after it', () => {
  const lines = mermaidLines('[*] --> A', 'state A {', '[*] --> B', 'A --> C', '}');
  assert.deepEqual(lines.slice(-2), ['}', 'A --> C']);
});

test('history is reported', () => {
  assert.match(reasons('[*] --> A', 'A --> [H]')[0], /no history/);
});

test('the link of a state does not hide the state', () => {
  const { kind, mermaid, losses } = convertBody('state "Ready" as A [[a.md {"Go"}]]', 'state B', 'A --> B');
  assert.equal(kind, 'state');
  assert.deepEqual(losses.map(({ reason }) => reason), ['the web address is not kept']);
  assert.ok(mermaid.includes('state "Ready" as A'));
});

test('states keep their colours, but not the ones with others inside', () => {
  const lines = ['state A #LightBlue', 'state B #red {', 'state C ##blue', '}', 'A --> C'];
  assert.deepEqual(mermaidLines(...lines).slice(-4), [
    'classDef colour1 fill:#add8e6,color:#000000', 'class A colour1', 'classDef colour2 stroke:#0000ff',
    'class C colour2',
  ]);
  assert.deepEqual(reasons(...lines), ['styling']);
});

test('a note about an arrow is part of its text', () => {
  const lines = mermaidLines('state A {', 'state B', '}', 'A --> B : go', 'note on link : why', 'B --> B',
    'note on link', 'one', 'two', 'end note');
  assert.ok(lines.includes('A --> B : go<br/>why'));
  assert.ok(lines.includes('B --> B : one<br/>two'));
  assert.deepEqual(
    reasons('state A', 'A --> A', 'A -[hidden]-> A', 'note on link : x'), ['there is no line for this note']);
});

test('a note about an arrow waits until the state is closed, as the arrow does', () => {
  const lines = mermaidLines('state A {', 'state B', 'B --> A : go', '}', 'note on link : why');
  assert.equal(lines.at(-1), 'B --> A : go<br/>why');
});

test('a state can have a name without letters', () => {
  assert.ok(mermaidLines('state " " as A', '[*] --> A').includes('state "#32;" as A'));
});
