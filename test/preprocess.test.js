import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../src/convert.js';
import { convertBody, mermaidLines, reasons } from './helpers.js';

const NOT_SUPPORTED = 'this part of the preprocessor is not supported';

test('variables are replaced in names and in texts', () => {
  const lines = mermaidLines('!$shop = "Web shop"', '!$count = 2 * 3 + 1', 'A -> B : $shop has $count');
  assert.ok(lines.includes('A->>B: Web shop has 7'));
});

test('?= only gives a value to a variable that has none', () => {
  const lines = mermaidLines('!$a = "1"', '!$a ?= "2"', '!$b ?= "3"', 'A -> B : $a $b');
  assert.ok(lines.includes('A->>B: 1 3'));
});

test('a definition is a whole word, with or without parameters', () => {
  const lines = mermaidLines(
    '!define T(name, desc="none") class name as "desc"', '!define KIND interface',
    'T(User, "All users")', 'T(Order)', 'KIND KINDLY',
  );
  assert.deepEqual(lines, [
    'classDiagram', 'class User["All users"]', 'class Order["none"]', 'class KINDLY {', '<<interface>>', '}',
  ]);
});

test('a procedure writes several lines, and a function gives a value', () => {
  const lines = mermaidLines(
    '!function $loud($text)', '!return %upper($text) + "!"', '!endfunction',
    '!procedure $ask($who, $what="pay")', '$who -> Shop : $loud($what)', 'Shop --> $who', '!endprocedure',
    '$ask(Ann)', '$ask("Bob", $what="look")',
  );
  assert.deepEqual(lines.slice(4), ['Ann->>Shop: PAY!', 'Shop-->>Ann: #32;', 'Bob->>Shop: LOOK!', 'Shop-->>Bob: #32;']);
});

test('the texts of an unquoted procedure have no quotes', () => {
  const lines = mermaidLines(
    '!unquoted procedure Ask($who, $what)', '$who -> Shop : $what', '!endprocedure', 'Ask(Ann, two of these)',
  );
  assert.ok(lines.includes('Ann->>Shop: two of these'));
});

test('procedures with the same name and other parameters', () => {
  const lines = mermaidLines(
    '!function $n($a) return "one " + $a', '!function $n($a, $b) return "two " + $a + $b', 'A -> B : $n("x")',
    'A -> B : $n("x", "y")',
  );
  assert.deepEqual(lines.slice(3), ['A->>B: one x', 'A->>B: two xy']);
});

test('only the lines of the right part of an !if count', () => {
  const body = (size) => [
    `!$size = ${size}`, '!if ($size > 10) && %not(false)', 'A -> B : big', '!elseif $size == 5', 'A -> B : five',
    '!if 1', 'A -> B : inside', '!endif', '!else', 'A -> B : small', '!endif',
    '!ifdef NOTHING', 'A -> B : no', '!endif',
  ];
  assert.deepEqual(mermaidLines(...body(11)).slice(3), ['A->>B: big']);
  assert.deepEqual(mermaidLines(...body(5)).slice(3), ['A->>B: five', 'A->>B: inside']);
  assert.deepEqual(mermaidLines(...body(1)).slice(3), ['A->>B: small']);
});

test('!while repeats its lines', () => {
  const lines = mermaidLines('!$i = 0', '!while $i < 2', 'A -> B : $i', '!$i = $i + 1', '!endwhile');
  assert.deepEqual(lines.slice(3), ['A->>B: 0', 'A->>B: 1']);
});

test('what the preprocessor cannot do is reported with its line', () => {
  const { losses } = convertBody('!foreach $x in [1, 2]', 'A -> B : $x', '!endfor', 'A -> B : %date()');
  assert.deepEqual(losses.map(({ line, reason }) => [line, reason]), [[2, NOT_SUPPORTED], [5, NOT_SUPPORTED]]);
});

test('macros that grow without end are stopped', () => {
  const calls = 'D('.repeat(40) + 'x' + ')'.repeat(40);
  const endless = [
    ['!define D(x) x x', `A -> B : ${calls}`],
    ['!while 1', '!$x = 1', '!endwhile', 'A -> B'],
    ['!procedure $again()', '$again()', '!endprocedure', '$again()'],
    ['!function $f($n) return $f($n) + $f($n)', 'A -> B : $f(1)'],
    [`!$x = ${'('.repeat(50_000)}`, 'A -> B'],
  ];
  for (const body of endless) assert.match(convertBody(...body).problem, /without end/);
});

test('an include gives its lines, and their losses have the line of the include', () => {
  const files = {
    'parts/all.iuml': '!include people.iuml\n!$verb = "buys"\nskinparam shadowing false',
    'parts/people.iuml': '@startuml\nactor Ann\n@enduml',
  };
  const readInclude = (path, from) => {
    const file = from ? from.replace(/[^/]*$/, path) : path;
    return { file, text: files[file] };
  };
  const text = '@startuml\n!include parts\\all.iuml\nAnn -> Shop : $verb\n@enduml';
  const [{ mermaid, losses }] = convert(text, { readInclude });
  assert.ok(mermaid.includes('actor Ann'));
  assert.ok(mermaid.includes('Ann->>Shop: buys'));
  assert.deepEqual(losses.map(({ line, reason }) => [line, reason]), [[2, 'styling']]);
});

test('!includesub takes one part of a file', () => {
  const text = '!startsub ONE\nA -> B : one\n!endsub\n!startsub TWO\nA -> B : two\n!endsub';
  const readInclude = () => ({ file: 'all', text });
  const [{ mermaid }] = convert('@startuml\n!includesub all.puml!TWO\n@enduml', { readInclude });
  assert.ok(mermaid.includes('two') && !mermaid.includes('one'));
});

test('a file that includes itself is read once', () => {
  const readInclude = () => ({ file: 'self', text: '!include self\nA -> B' });
  const [{ mermaid }] = convert('@startuml\n!include self\n@enduml', { readInclude });
  assert.equal(mermaid.match(/A->>B/g).length, 1);
});

test('nothing is downloaded, and the library of PlantUML is not here', () => {
  assert.deepEqual(reasons('!include https://a.org/x.puml', '!includeurl a.org/x', '!include <aws/common>', 'A -> B'), [
    'nothing is downloaded, so what it defines is missing',
    'nothing is downloaded, so what it defines is missing',
    'the library of PlantUML is not here, so what it defines is missing',
  ]);
});

test('a file that only defines things has nothing to draw', () => {
  assert.equal(convertBody('!$a = 1', '!define B b').problem, 'there is nothing to draw');
});
