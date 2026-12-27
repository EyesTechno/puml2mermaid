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

test('a hidden message is not drawn, but it has a number', () => {
  const body = ['autonumber', 'A -> B : one', 'A -[hidden]-> C : two', 'B [hidden]-> C', 'A -> B : four'];
  assert.deepEqual(mermaidLines(...body).slice(1), [
    'participant A', 'participant B', 'participant C',
    'autonumber', 'A->>B: one', 'autonumber 3', 'autonumber 4', 'A->>B: four',
  ]);
  assert.deepEqual(reasons(...body), []);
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

test('return can have a colon, and does not make it a state diagram', () => {
  const { kind, mermaid, losses } = convertBody('A -> B : ask', 'return: yes');
  assert.equal(kind, 'sequence');
  assert.ok(mermaid.endsWith('B-->>A: #58; yes'));
  assert.deepEqual(losses, []);
});

test('return answers the message of the last activation, whoever was made active', () => {
  const lines = mermaidLines('A -> B : ask', 'activate A', 'activate B', 'return one', 'return two');
  assert.deepEqual(lines.slice(-3), ['B-->>A: one', 'deactivate B', 'B-->>A: two']);
});

test('any deactivation ends the last call, but the end of a participant does not', () => {
  const calls = ['A -> B ++ : ask', 'B -> C ++ : look'];
  assert.ok(mermaidLines(...calls, 'deactivate B', 'return found').includes('B-->>A: found'));
  assert.ok(mermaidLines(...calls, 'destroy C', 'return found').includes('C-->>B: found'));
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
  assert.deepEqual(lines.slice(1, 5), [
    'box rgba(0, 0, 255, 0.3) Inside', 'participant B', 'end', 'participant Z',
  ]);
});

test('a participant that was used before its box is in the box', () => {
  assert.deepEqual(mermaidLines('A -> B', 'box "Shop"', 'participant A', 'end box').slice(1, 5), [
    'box transparent Shop', 'participant A', 'end', 'participant B',
  ]);
});

test('a participant can be called as a block', () => {
  assert.deepEqual(mermaidLines('box --> rider : a', 'rider -> loop : b', 'loop <- box : c').slice(-3), [
    'n_box-->>rider: a', 'rider->>n_loop: b', 'n_box->>n_loop: c',
  ]);
});

test('a participant can be called as a command', () => {
  const lines = ['hide -> show : a', 'scale->newpage : b'];
  assert.deepEqual(mermaidLines(...lines).slice(-2), ['hide->>show: a', 'n_scale->>newpage: b']);
  assert.deepEqual(reasons(...lines), []);
});

test('the pages are reported', () => {
  const lost = 'Mermaid has no pages, so all of them are in the same drawing';
  assert.deepEqual(reasons('A -> B', 'newpage', 'A -> B', 'newpage The end', 'A -> B'), [lost, lost]);
});

test('only the inner boxes are drawn', () => {
  const lines = ['box "Out"', 'participant A', 'box "In"', 'participant B', 'end box'];
  lines.push('participant C', 'end box', 'A -> B');
  assert.deepEqual(mermaidLines(...lines).slice(1, 6), [
    'participant A', 'box transparent In', 'participant B', 'end', 'participant C',
  ]);
  assert.deepEqual(reasons(...lines), ['Mermaid has no boxes inside others, so only the inner ones are drawn']);
});

test('a participant can have a label of several lines', () => {
  const { mermaid, losses } = convertBody('participant A [', '=Shop', '----', '""on line""', ']', 'A -> B : hi');
  assert.ok(mermaid.includes('participant A as Shop<br/>on line'));
  assert.deepEqual(losses, []);
});

test('a participant is drawn where a message creates it', () => {
  const lines = mermaidLines('A -> B : hi', 'create actor "Big one" as C', 'B -> C : new', 'A -> D ** : new');
  assert.deepEqual(lines.slice(1), [
    'participant A', 'participant B', 'A->>B: hi', 'create actor C as Big one', 'B->>C: new',
    'create participant D', 'A->>D: new',
  ]);
});

test('a participant ends in its last message, and is not active any more', () => {
  const end = ['activate B', 'deactivate B', 'destroy B', 'B-->>A: done'];
  assert.deepEqual(mermaidLines('A -> B ++ : hi', 'B --> A -- : done', 'destroy B').slice(-4), end);
  assert.deepEqual(mermaidLines('A -> B ++ : hi', 'B --> A : done', 'destroy B', 'deactivate B').slice(-4), end);
  assert.deepEqual(mermaidLines('A -> B ++ : hi', 'destroy B', 'B -> A').slice(-3), [
    'activate B', 'deactivate B', 'B->>A: #32;',
  ]);
  assert.deepEqual(mermaidLines('A -> B : hi', 'A -> B !! : bye').slice(-2), ['destroy B', 'A->>B: bye']);
});

test('what Mermaid cannot create or end is reported', () => {
  const top = 'it is drawn at the top, not where it is created';
  const end = 'the end of a participant is not drawn';
  assert.deepEqual(reasons('A -> A', 'create B', 'B -> A'), [top]);
  assert.deepEqual(reasons('A -> A', 'create B', 'note over B : hi', 'A -> B'), [top]);
  assert.deepEqual(reasons('box', 'participant B', 'end box', 'create B', 'A -> B'), [top]);
  assert.deepEqual(reasons('A -> A', 'create B'), [top]);
  assert.deepEqual(reasons('A -> B', 'alt x', 'destroy B', 'end'), [end]);
  assert.deepEqual(reasons('A -> B', 'destroy A', 'destroy B'), [end]);
  assert.deepEqual(
    reasons('A -> B', 'destroy B', 'A -> B'), ['it is used again after its end, so the end is not drawn']);
});

test('the colours that Mermaid cannot keep are reported', () => {
  for (const line of ['participant A #red', 'A -[#red]> B', 'activate A #red', 'note over A #red : hi', 'alt #red x']) {
    assert.deepEqual(reasons('A -> B', line), ['styling'], line);
  }
});

test('the ends of a message that Mermaid does not have are reported', () => {
  const circle = 'Mermaid has no circle at the end of a message';
  const half = 'Mermaid 11.4 has no arrows with half a head';
  const cross = 'Mermaid has no cross at the start of a message';
  assert.deepEqual(reasons('A ->o B', 'A o-> B'), [circle, circle]);
  assert.deepEqual(reasons('A -\\ B', 'A //-- B'), [half, half]);
  assert.deepEqual(reasons('A x-> B', 'A <-x B'), [cross, cross]);
  assert.deepEqual(reasons('A ->x B', 'A x<- B'), []);
});

test('a cross is only drawn at the end of a message', () => {
  const lines = mermaidLines('A ->x B', 'A x<- B', 'A x-> B', 'A <-x B');
  assert.deepEqual(lines.slice(3), ['A-xB: #32;', 'B-xA: #32;', 'A->>B: #32;', 'B->>A: #32;']);
});

test('the stereotype of a participant is part of its label', () => {
  assert.ok(mermaidLines('participant A <<server>>', 'A -> B').includes('participant A as «server»<br/>A'));
});

test('the spot of a stereotype is not text', () => {
  assert.ok(mermaidLines('participant A <<(D,orchid) jar>>', 'A -> B').includes('participant A as «jar»<br/>A'));
  assert.ok(mermaidLines('participant A <<(D,orchid)>>', 'A -> B').includes('participant A'));
});

test('notes of several lines', () => {
  const lines = mermaidLines('A -> B : hi', 'note over A, B', 'one', 'two', 'end note');
  assert.ok(lines.includes('Note over A,B: one<br/>two'));
});

test('a line of dashes, or an arrow with nothing at its ends, is not a message', () => {
  for (const line of ['-----', '[-> ]', '-> as C']) {
    const { mermaid, losses } = convertBody('A -> B : hi', line);
    assert.doesNotMatch(mermaid, /outside/);
    assert.equal(losses.length, 1, line);
  }
});
