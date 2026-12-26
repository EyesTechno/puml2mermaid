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
  assert.deepEqual(losses, []);
  assert.ok(mermaid.includes('state "Ready" as A'));
});
