import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, reasons } from './helpers.js';

test('a whole sequence diagram', () => {
  const { kind, mermaid, losses } = convertBody(
    'title Sign in',
    'actor User',
    'participant "Web shop" as Shop',
    'User -> Shop ++ : name; password',
    'alt correct',
    '  Shop --> User : welcome',
    'else wrong',
    '  Shop --> User : try again',
    'end',
    'deactivate Shop',
  );
  assert.equal(kind, 'sequence');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    '---',
    'title: "Sign in"',
    '---',
    'sequenceDiagram',
    '  actor User',
    '  participant Shop as Web shop',
    '  User->>Shop: name#59; password',
    '  activate Shop',
    '  alt correct',
    '    Shop-->>User: welcome',
    '  else wrong',
    '    Shop-->>User: try again',
    '  end',
    '  deactivate Shop',
  ].join('\n'));
});

test('an arrow that points to the left changes the order of its ends', () => {
  assert.ok(mermaidLines('A <-- B : hi').includes('B-->>A: hi'));
});

test('each kind of arrow', () => {
  const lines = mermaidLines('A -> B', 'A ->> B', 'A ->x B', 'A <-> B', 'A -[#red]> B', 'A <[#green]- B');
  assert.deepEqual(lines.slice(3), [
    'A->>B: #32;', 'A-)B: #32;', 'A-xB: #32;', 'A<<->>B: #32;', 'A->>B: #32;', 'B->>A: #32;',
  ]);
});

test('a message can come from outside', () => {
  const lines = mermaidLines('A -> B : one', '[-> A : two');
  assert.deepEqual(lines.slice(1), [
    'participant outside', 'participant A', 'participant B', 'A->>B: one', 'outside->>A: two',
  ]);
});

test('return goes back to who called', () => {
  assert.ok(mermaidLines('A -> B ++ : ask', 'return answer').includes('B-->>A: answer'));
});

test('a group is a grey box with its name in a note', () => {
  const lines = mermaidLines('group Payment', 'A -> B : pay', 'end');
  assert.ok(lines.includes('rect rgba(128, 128, 128, 0.1)'));
  assert.ok(lines.includes('Note over A,B: Payment'));
});

test('else in a block that has no parts in Mermaid turns it into alt', () => {
  const body = ['opt paid', 'A -> B : send', 'else', 'A -> B : wait', 'end'];
  assert.ok(mermaidLines(...body).includes('alt opt paid'));
  assert.match(reasons(...body)[0], /became "alt"/);
});

test('deactivating what is not active is left out, because Mermaid refuses it', () => {
  const body = ['A -> B : hi', 'deactivate B'];
  assert.ok(!mermaidLines(...body).includes('deactivate B'));
  assert.deepEqual(reasons(...body), ['it was not active']);
});

test('participants follow their order and stay in their boxes', () => {
  const lines = mermaidLines(
    'participant Z order 20', 'box "Inside" #blue', 'participant B order 10', 'end box', 'Z -> B',
  );
  assert.deepEqual(lines.slice(1, 5), ['box transparent Inside', 'participant B', 'end', 'participant Z']);
});

test('the stereotype of a participant is part of its label', () => {
  assert.ok(mermaidLines('participant A <<server>>', 'A -> B').includes('participant A as «server»<br/>A'));
});

test('notes of several lines', () => {
  const lines = mermaidLines('A -> B : hi', 'note over A, B', 'one', 'two', 'end note');
  assert.ok(lines.includes('Note over A,B: one<br/>two'));
});
