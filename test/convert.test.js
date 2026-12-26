import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../src/convert.js';
import { reportDiagram } from '../src/report.js';
import { convertBody, mermaidLines } from './helpers.js';

test('a file can have several diagrams', () => {
  const kinds = convert('@startuml\nA -> B\n@enduml\ntext\n@startuml\nclass C\n@enduml').map(({ kind }) => kind);
  assert.deepEqual(kinds, ['sequence', 'class']);
});

test('a text without @startuml is one diagram', () => {
  assert.equal(convert('A -> B : hi')[0].kind, 'sequence');
});

test('comments are not converted, and the line numbers stay right', () => {
  const [{ losses }] = convert("@startuml\n' note\n/' long\ncomment '/\nA -> B\nwhat is this\n@enduml");
  assert.deepEqual(losses, [{ line: 6, text: 'what is this', reason: 'not understood' }]);
});

test('text markup is removed and special characters are escaped', () => {
  assert.ok(mermaidLines('A -> B : **big** <color:red>#1</color>\\nend').includes('A->>B: big #35;1<br/>end'));
});

test('a title keeps its symbols, because Mermaid does not read codes such as #59; there', () => {
  const lines = mermaidLines('title Login; "quick" & 100% #1\\nnew', 'A -> B');
  assert.ok(lines.includes(String.raw`title: "Login; \"quick\" & 100% #1 new"`), lines[1]);
});

test('a title can start with markup', () => {
  assert.ok(mermaidLines('title **Big** plan', 'A -> B').includes('title: "Big plan"'));
});

test('a reserved word cannot be an id', () => {
  assert.ok(mermaidLines('participant end', 'end -> B').includes('participant n_end as end'));
});

test('what is not supported says so and gives no Mermaid text', () => {
  const activity = convertBody('start', ':Work;', 'stop');
  assert.equal(activity.mermaid, undefined);
  assert.match(activity.problem, /activity diagrams are not supported/);
  assert.match(convert('@startmindmap\n* a\n@endmindmap')[0].problem, /@startmindmap/);
  assert.match(convertBody('!include <C4/C4_Context>', 'Person(a, "b")').problem, /C4/);
  assert.match(convertBody().problem, /not supported/);
});

test('a block without an end does not hide the rest of the diagram', () => {
  const { mermaid, losses } = convertBody('A -> B : one', 'note over A', 'A -> B : two');
  assert.match(mermaid, /two/);
  assert.equal(losses[0].reason, 'this block has no end');
});

test('the report puts the styling together', () => {
  const { losses } = convertBody('skinparam a b', 'scale 2', 'A -> B', '!include x');
  assert.deepEqual(reportDiagram({ name: 'x.puml', losses }), [
    'x.puml:5: !include x\n  the file is not read, so what it defines is missing',
    'x.puml: colours, fonts and other styling were left out (lines 2, 3)',
  ]);
});
