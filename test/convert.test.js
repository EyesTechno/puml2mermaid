import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../src/convert.js';
import { reportDiagram } from '../src/report.js';
import { convertBody, mermaidLines, reasons } from './helpers.js';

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

test('two underscores are text in classes and on lines, and underline the text in other places, as in PlantUML', () => {
  const mermaid = mermaidLines('class "__main__" as A {', '+ __init__(self)', '}', 'note right of A : __now__',
    'A --> B : __call__', 'object "__cart__" as C');
  assert.ok(mermaid.includes('class A["#95;#95;main#95;#95;"] {'));
  assert.ok(mermaid.includes('+#95;#95;init#95;#95;(self)'));
  assert.ok(mermaid.includes('A --> B : #95;#95;call#95;#95;'));
  assert.ok(mermaid.includes('note for A "now"'));
  assert.ok(mermaid.includes('class C["cart"]'));
  assert.ok(mermaidLines('[*] --> A : __call__').includes('[*] --> A : #95;#95;call#95;#95;'));
  assert.ok(mermaidLines('[A] --> [B] : __call__').includes('A -->|"#95;#95;call#95;#95;"| B'));
  assert.ok(mermaidLines('A -> B : __now__').includes('A->>B: now'));
});

test('<<include>> is «include» in any text, as in PlantUML', () => {
  assert.ok(mermaidLines('(Buy) .> (Pay) : <<include>>').includes('Buy -.->|"«include»"| Pay'));
  assert.ok(mermaidLines('participant "Shop <<web>>" as A', 'A -> B : 1 << 2').includes('participant A as Shop «web»'));
  assert.ok(mermaidLines('A -> B : 1 << 2 >> 3').includes('A->>B: 1 «2» 3'));
  assert.ok(mermaidLines('A -> B : 1 << 2').includes('A->>B: 1 #lt;#lt; 2'));
});

test('Mermaid would read these as Markdown or as a code, so they are escaped', () => {
  const texts = ['1. pay', '- item', '*a* b', '_a_ b', 'a@b.org', '&amp;', 'www.a.org'];
  const lines = mermaidLines(...texts.map((text) => `A -> B : ${text}`));
  assert.deepEqual(lines.slice(3), [
    'A->>B: 1#46; pay', 'A->>B: #45; item', 'A->>B: #42;a#42; b', 'A->>B: #95;a#95; b', 'A->>B: a#64;b.org',
    'A->>B: #38;amp#59;', 'A->>B: www#46;a.org',
  ]);
});

test('a label of several lines has a space without width next to what Mermaid 11 would read as Markdown', () => {
  assert.ok(mermaidLines('A -> B : ask\\na@b.org').includes('A->>B: ask<br/>a#65279;#64;b.org'));
  assert.ok(mermaidLines('A -> B : ask\\nwww.b.org').includes('A->>B: ask<br/>www#65279;#46;b.org'));
  assert.ok(mermaidLines('A -> B : - ask\\n- pay').includes('A->>B: #65279;#45; ask<br/>#45; pay'));
});

test('text that cannot be taken for something else is not escaped', () => {
  assert.ok(mermaidLines('A -> B : order_id - 0..* & 2. (x)').includes('A->>B: order_id - 0..* & 2. (x)'));
});

test('PlantUML writes characters with their number, and symbols without their meaning after a ~', () => {
  const lines = mermaidLines('A -> B : <U+2713> &#9989; ~**x~** a \\\\ b');
  assert.ok(lines.includes('A->>B: ✓ ✅ #42;#42;x#42;#42; a #92; b'), lines[3]);
});

test('a title has the wide form of what Mermaid 11 would take for HTML', () => {
  assert.ok(mermaidLines('title List<String>', 'A -> B').includes('title: "List＜String＞"'));
});

test('the text of a block is easy to read, because Mermaid 11 cuts it when it is long', () => {
  assert.ok(mermaidLines('alt status="paid": {x}', 'A -> B', 'end').includes('alt status="paid": {x}'));
});

test('a title keeps its symbols, because Mermaid does not read codes such as #59; there', () => {
  const lines = mermaidLines('title Login; "quick" & 100% #1\\nnew', 'A -> B');
  assert.ok(lines.includes(String.raw`title: "Login; \"quick\" & 100% #1 new"`), lines[1]);
});

test('a title can be in quotes', () => {
  assert.ok(mermaidLines('title "Sign in"', 'A -> B').includes('title: "Sign in"'));
  assert.ok(mermaidLines('title "Ask" and "pay"', 'A -> B').includes(String.raw`title: "\"Ask\" and \"pay\""`));
});

test('a title can start with markup', () => {
  assert.ok(mermaidLines('title **Big** plan', 'A -> B').includes('title: "Big plan"'));
});

test('a reserved word cannot be an id', () => {
  assert.ok(mermaidLines('participant end', 'end -> B').includes('participant n_end as end'));
  assert.ok(mermaidLines('A -> Properties').includes('participant n_Properties as Properties'));
  assert.ok(mermaidLines('[*] --> A', 'A --> scale').includes('state "scale" as n_scale'));
  assert.ok(mermaidLines('class toString').includes('class n_toString["toString"]'));
});

test('a picture in a text is reported, also in a line with colours', () => {
  const component = 'component "Shop <img:shop.png{scale=0.5}>" as A #red;text.bold';
  const { mermaid, losses } = convertBody(component, '[B] --> A');
  assert.ok(mermaid.includes('"Shop"'), mermaid);
  assert.deepEqual(losses.map(({ line, reason }) => [line, reason]), [[2, 'styling'], [2, 'the picture is not kept']]);
});

test('the marks of a block of code are not text', () => {
  const lines = mermaidLines('class A', 'note right', 'as in', '<code>', 'List<S>', '</code>', 'end note');
  assert.equal(lines.at(-1), 'note for A "as in<br/>List#lt;S#gt;"');
});

test('a formula is written as its code, and reported', () => {
  const { mermaid, losses } = convertBody(String.raw`A -> B : <math>a < b</math> and <latex>x \neq y</latex>`);
  assert.ok(mermaid.includes('A->>B: a #lt; b and x #92;neq y'));
  assert.deepEqual(losses.map(({ reason }) => reason), ['the formula is not drawn, and its code is written']);
});

test('a diagram with thousands of blocks inside each other says so', () => {
  const problemOf = (depth, open, inside, close, tag = 'uml') => {
    const lines = [...Array(depth).fill(open), inside, ...Array(depth).fill(close)];
    return convert([`@start${tag}`, ...lines, `@end${tag}`].join('\n'))[0].problem;
  };
  const blocks = [
    ['package p {', 'component a', '}'], ['package p {', 'class A', '}'], ['state s {', '[*] --> A', '}'],
    ['alt x', 'A -> B', 'end'], ['if (x) then (y)', ':a;', 'endif'], ['partition p {', ':a;', '}'],
    ['partition p {', '(*) --> A', '}'],
  ];
  for (const block of blocks) {
    assert.equal(problemOf(400, ...block), undefined, block[0]);
    assert.equal(problemOf(10_000, ...block), 'it has more than 500 blocks inside each other', block[0]);
  }
  const mindMap = Array.from({ length: 2000 }, (_, level) => `${' '.repeat(level)}* x`).join('\n');
  assert.match(convert(`@startmindmap\n${mindMap}\n@endmindmap`)[0].problem, /more than 500 blocks/);
});

test('what is not supported says so and gives no Mermaid text', () => {
  const [wireframe] = convert('@startsalt\n{ a }\n@endsalt');
  assert.equal(wireframe.mermaid, undefined);
  assert.match(wireframe.problem, /@startsalt/);
  assert.match(convertBody().problem, /nothing to draw/);
});

test('only the last line from a thing to itself is drawn by Mermaid 11.4, so those before it are reported', () => {
  for (const first of ['class A', 'state A', 'component A']) {
    const { losses } = convertBody(first, 'A --> A : one', 'A --> B', 'A --> A : two', 'A --> B', 'B --> B');
    assert.deepEqual(losses.map(({ line, reason }) => [line, reason]), [
      [3, 'Mermaid 11.4 draws only the last of the lines that join a thing with itself'],
    ], first);
  }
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

test('the name of the frame around a diagram is text, so its loss is important', () => {
  assert.deepEqual(reasons('mainframe Pay', 'A -> B'), ['Mermaid has no frame around the diagram']);
});

test("a comment starts with a line or ends with it, and /' in the middle of a line is text", () => {
  const lines = mermaidLines(
    "/' one '/ A -> B : a/'b", "A -> B : two /' c '/", "/' many", "lines '/", 'A -> B : three');
  assert.deepEqual(lines.slice(3), ["A->>B: a/'b", 'A->>B: two', 'A->>B: three']);
});

test('the letter of a generic type is not a style', () => {
  const lines = mermaidLines('A -> B : List<S>', 'A -> B : Set<B>\\n<b>old</b>');
  assert.deepEqual(lines.slice(-2), ['A->>B: List#lt;S#gt;', 'A->>B: Set#lt;B#gt;<br/>old']);
});
