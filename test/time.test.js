// A pattern that can match a text in several ways takes minutes with a long line that almost fits. These tests put long
// repeated text in each place of a diagram, and compare the time with the one of plain words of the same length. So it
// does not matter how fast the computer is: the slow patterns took hundreds or thousands of times longer.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../src/convert.js';
import { convertMarkdown } from '../src/markdown.js';
import { Reader } from '../src/reader.js';

const REPEATED = [
  '.', '-', ' ', '\t', '=', '*', '/', '|', '#', '"', ':', ';', '<', '>', '(', ')', '[', ']', '{', '}', '_', '~', '\\',
  '`', '0', 'a', 'a.', '-a', '#a', ' #a', '[[a ', '[]', '<<a', '()', ') is (', '{a', '** a', ' **a', '<br/>', "/'", ',',
];
// The repeated text goes in the place of …, and in many places a sign that does not fit comes after it.
const PLACES = {
  'a line alone': ['…', '…!', 'A…'],
  'a line between two things': ['A…B', 'A ….> B', '[A]…[B]', 'A -…-> B', 'A -> B…', 'A --> B #red…', '"A…" --> B'],
  'a text': ['A -> B : …', 'A -> B : **a…', 'title …', 'title "a…', 'header "a" …', '== a …!'],
  'a statement of a sequence': [
    'activate A …', 'box …', 'box a …!', 'ref over A …', '...…!', '||…!', '&…!', 'note over A…!',
  ],
  'a declaration': [
    'class A …', 'class A <T…', 'class "A"<…', 'class A extends …!', 'class A extends B …', 'package …!',
    'package a …', 'component A …', '[A] #red…', 'component A [[a…', 'state A …', 'participant A …', 'hide a…',
  ],
  'a class': ['class A {\n--…!\n}', 'class A {\na …\n}', 'class A {\na(…\n}', 'class A extends B<…'],
  'a step of an activity': [
    'start\n:a;…!', 'start\n:a; <<…', 'start\n:a; <<a …!', 'start\npartition …!', 'start\npartition a …;',
    'start\ngroup …!', 'start\n|a|…|', 'start\nend …;',
  ],
  'a question of an activity': [
    'if (a…', 'if (a…) then', '(a…) elseif (b) then (c)', 'while (a…) is (b', 'case (…', 'repeat while (a) …',
  ],
  'the old syntax of an activity': [
    '(*) --> "a…', '(*) --> A…', '(*) --> A\nA…> B', '(*) --> A\nA -…> B', '(*) --> A\n-->[…] B', '(*) --> A\nif …',
    '(*) --> A\nif "…" the', '(*) --> A\n=…= --> B', '(*) --> A #…!', '(*) --> A <<…', '-->…(*)',
    '(*) --> A b…<', '(*) --> A b…=> c', '(*) --> A b in …!', '(*) --> A b <<…', '(*) --> A\nif "a" …"b',
  ],
  'a tree': [
    '@startmindmap\n…', '@startmindmap\n* …', '@startmindmap\n**[#…', '@startmindmap\n* a\n**:…',
    '@startmindmap\n* a <<…!', '@startwbs\n* "…" as', '@startwbs\n* a\na …> b', '@startwbs\n* a\n**(…',
    '@startwbs\n* a\n**<…',
  ],
  'the preprocessor': [
    '!define A…', '!define A(…', '!$a = …', '!$a = "…', '!if (…', '!include a…', '!function $a(…', '%upper(…',
    '!while 0…',
  ],
  'a comment': ["/' a…", "a…'/", "a /'…", 'participant A as "a…'],
};
const IN_MARKDOWN = ['…', '~~~…`', '```puml …`', '> …```puml', '1. …'];
const LINES = ['legend\n', 'note over A\n', 'skinparam a {\n', "/' a\n", 'A \\\n', 'class A as "\n', '\n'];

const LENGTHS = [25, 100, 400, 2_000, 20_000];
// The slowest text that is in proportion takes some 30 times longer.
const MOST_TIMES_LONGER = 150;
const ATTEMPTS = 5;

function timeOf(action) {
  const start = performance.now();
  action();
  return performance.now() - start;
}

const repeat = (unit, length) => unit.repeat(length / unit.length);

/** Another program can slow down one attempt, but not make a slow pattern fast. So one good attempt is enough. */
function isInProportion(read, text, plain) {
  return Array.from({ length: ATTEMPTS }).some(() => {
    return timeOf(() => read(text)) < MOST_TIMES_LONGER * timeOf(() => read(plain));
  });
}

/** From short to long, to stop before a slow pattern takes hours. */
function assertInProportion(read, places, units, plain) {
  for (const place of places) {
    for (const unit of units) {
      for (const length of LENGTHS) {
        const text = place.replace('…', () => repeat(unit, length));
        const name = `${length} letters of ${JSON.stringify(unit)} in ${JSON.stringify(place)}`;
        assert.ok(isInProportion(read, text, plain(length)), `it takes too long with ${name}`);
      }
    }
  }
}

const plainLine = (length) => `A -> B : ${repeat('word ', length)}`;
const plainLines = (length) => repeat('A -> B : word\n', length);
const inBlock = (text) => `\`\`\`puml\n${text}\n\`\`\``;
const plainBlock = (plain) => (length) => inBlock(plain(length));

for (const [name, places] of Object.entries(PLACES)) {
  test(`the time grows in proportion to a long text in ${name}`, () => {
    assertInProportion(convert, places, REPEATED, plainLine);
  });
}

test('the time grows in proportion to a long line of a Markdown file', () => {
  assertInProportion(convertMarkdown, IN_MARKDOWN, REPEATED, plainBlock(plainLine));
});

test('the time grows in proportion to the number of lines', () => {
  assertInProportion(convert, ['A -> B\n…'], LINES, plainLines);
  assertInProportion(convertMarkdown, [inBlock('…')], [...LINES, '@startuml\n'], plainBlock(plainLines));
});

test('an included file can have many empty lines', () => {
  const include = (text) => convert('!include C4.puml\nA -> B', { readInclude: () => ({ text, file: 'C4.puml' }) });
  assertInProportion(include, ['…'], ['\n'], plainLine);
});

test('the end of a block that has none is looked for only once', () => {
  const lines = Array.from({ length: 1000 }, (_, number) => ({ text: 'legend', number }));
  let count = 0;
  const end = {
    source: 'end legend',
    test: () => {
      count += 1;
      return false;
    },
  };
  const reader = new Reader(lines);
  while (reader.next()) reader.takeUntil(end);
  assert.equal(count, lines.length - 1);
});

test('a loop without end stops as soon with a long condition as with a short one', () => {
  assert.ok(isInProportion(convert, `!while ${'1'.repeat(100_000)}`, '!while 1'));
});
