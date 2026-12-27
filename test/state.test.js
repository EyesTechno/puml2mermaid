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

test('the descriptions of a state with braces and nothing inside are kept', () => {
  const lines = ['[*] --> A', 'state B {', 'B : one', '}', 'B : two'];
  assert.deepEqual(mermaidLines(...lines).slice(1), ['[*] --> A', 'state "B" as B', 'B : one', 'B : two']);
  assert.deepEqual(reasons(...lines), []);
});

test('a state that is declared again is written once, with its last label', () => {
  const lines = mermaidLines('state "One" as A', 'A : first', 'state "Two" as A : second', '[*] --> A');
  assert.deepEqual(lines.slice(1), ['state "Two" as A', 'A : first', 'A : second', '[*] --> A']);
});

test('a state that was declared or described before its braces is written once', () => {
  const lines = ['state "One" as A', 'A : first', 'state A {', 'state B', '}', 'state A {', 'state C', '}', 'state A'];
  assert.deepEqual(mermaidLines(...lines).slice(1), [
    'state "One" as A {', 'state "B" as B', 'state "C" as C', '}',
  ]);
  assert.deepEqual(convertBody(...lines).losses.map(({ line, reason }) => [line, reason]), [
    [3, 'Mermaid has no description for a state with others inside'],
  ]);
});

test('braces with another label change it', () => {
  const lines = mermaidLines('state "One" as A {', 'state B', '}', 'state "Two" as A {', 'state C', '}');
  assert.ok(lines.includes('state "Two" as A {'));
});

test('a stereotype that Mermaid does not have leaves the label', () => {
  assert.ok(mermaidLines('state "At work" as A <<busy>>', '[*] --> A').includes('state "At work" as A'));
});

test('the texts of a choice are not drawn, as in PlantUML', () => {
  const lines = mermaidLines('state "Paid?" as C <<choice>>', 'C : ask', '[*] --> C');
  assert.deepEqual(lines.slice(1), ['state C <<choice>>', '[*] --> C']);
});

test('an arrow of a state that is written inside it goes after it', () => {
  const lines = mermaidLines('[*] --> A', 'state A {', '[*] --> B', 'A --> C', '}');
  assert.deepEqual(lines.slice(-2), ['}', 'A --> C']);
});

test('a state can be called as a command', () => {
  const lines = ['[*] --> note', 'note --> hide', 'hide-->scale : a', 'scale --> show', 'hide : one', 'note : two'];
  assert.deepEqual(reasons(...lines), []);
  assert.deepEqual(mermaidLines(...lines).filter((line) => !line.startsWith('state')), [
    'n_note : two', '[*] --> n_note', 'n_note --> hide', 'hide --> n_scale : a', 'n_scale --> show', 'hide : one',
  ]);
  assert.deepEqual(reasons('[*] --> A', 'hide empty description', 'scale 1.5', 'hide x'), [
    'styling', 'styling', 'styling',
  ]);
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

test('Mermaid has only one kind of arrow between states, so the others are reported', () => {
  const lines = ['state A', 'A --> B', 'A -[dashed]-> B', 'A -[bold]-> B'];
  assert.deepEqual(reasons(...lines), ['styling', 'styling']);
  assert.deepEqual(reasons('state A', 'A x--> B', 'A <-- B'), ['Mermaid does not have this end of a line']);
});

test('a note about an arrow is part of its text', () => {
  const lines = mermaidLines('state A {', 'state B', '}', 'A --> B : go', 'note on link : why', 'B --> B',
    'note on link', 'one', 'two', 'end note');
  assert.ok(lines.includes('A --> B : go<br/>why'));
  assert.ok(lines.includes('B --> B : one<br/>two'));
  assert.deepEqual(
    reasons('state A', 'A --> A', 'A -[hidden]-> A', 'note on link : x'), ['there is no line for this note']);
});

test('a state that is only in a hidden line is drawn', () => {
  const lines = mermaidLines('state S {', '[*] --> A', 'A -[hidden]-> B', '}', 'S -[hidden]-> C', 'A -[hidden]-> S');
  assert.deepEqual(lines.slice(1), [
    'state "S" as S {', '[*] --> A', 'state "B" as B', '}', 'state "C" as C',
  ]);
  assert.deepEqual(reasons('[*] --> A', 'A -[hidden]-> B'), []);
  assert.deepEqual(reasons('[*] --> A', 'A -[hidden]-> [*]'), ['a [*] with only hidden lines is not drawn']);
});

test('a line to a note that is not drawn does not make a state of the note', () => {
  const body = ['[*] --> A', 'note "Only on Sundays" as N1 #pink', 'N1 -[hidden]-> A', 'N1 --> A'];
  assert.deepEqual(mermaidLines(...body), ['stateDiagram-v2', '[*] --> A']);
  assert.deepEqual(reasons(...body), ['Mermaid needs a state for each note', 'it goes to a note that is not drawn']);
});

test('a note about an arrow waits until the state is closed, as the arrow does', () => {
  const lines = mermaidLines('state A {', 'state B', 'B --> A : go', '}', 'note on link : why');
  assert.equal(lines.at(-1), 'B --> A : go<br/>why');
});

test('a state can have a name without letters', () => {
  assert.ok(mermaidLines('state " " as A', '[*] --> A').includes('state "#32;" as A'));
});
