import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../src/convert.js';

const convertTree = (tag, ...lines) => convert([`@start${tag}`, ...lines, `@end${tag}`].join('\n'))[0];
const mindMap = (...lines) => convertTree('mindmap', ...lines);
const breakdown = (...lines) => convertTree('wbs', ...lines);
const linesOf = ({ mermaid }) => mermaid.split('\n').map((line) => line.trim());
const reasonsOf = ({ losses }) => losses.map(({ line, reason }) => `${line}: ${reason}`);

test('a whole mind map', () => {
  const { kind, mermaid, losses } = mindMap('* Shop', '** Orders', '*** Pay', '** Stock');
  assert.equal(kind, 'mindmap');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'mindmap',
    '  n1("Shop")',
    '    n2("Orders")',
    '      n3("Pay")',
    '    n4("Stock")',
  ].join('\n'));
});

test('one mark with more spaces or tabs than the first line has its level in them', () => {
  const { mermaid } = mindMap('* Shop', '** Orders', '*** Pay', '** Stock');
  assert.equal(mindMap('* Shop', '\t* Orders', '\t\t* Pay', '\t* Stock').mermaid, mermaid);
  assert.equal(mindMap('  * Shop', '    * Orders', '      * Pay', '    * Stock').mermaid, mermaid);
  assert.equal(mindMap(' * Shop', ' ** Orders', ' *** Pay', ' ** Stock').mermaid, mermaid);
});

test('each side of a mind map goes on from its own last line', () => {
  const { mermaid } = mindMap('+ Shop', '++ Orders', '-- Stock', '--- Count', '+++ Pay');
  assert.equal(mermaid, [
    'mindmap', '  n1("Shop")', '    n2("Orders")', '      n5("Pay")', '    n3("Stock")', '      n4("Count")',
  ].join('\n'));
  const sides = mindMap('* Shop', '** Orders', 'left side', '** Stock', 'right side', '*** Pay');
  assert.match(sides.mermaid, /n2\("Orders"\)\n {6}n4\("Pay"\)/);
  assert.deepEqual(sides.losses, []);
});

test('a text of several lines ends in a semicolon', () => {
  const lines = linesOf(mindMap('* Shop', '**:Orders', 'of today;', '**:Stock;'));
  assert.deepEqual(lines.slice(2), ['n2("Orders<br/>of today")', 'n3("#58;Stock#59;")']);
});

test('a mind map with several roots is a flowchart, because Mermaid only takes one', () => {
  const { kind, mermaid } = mindMap('title All', '* Shop', '** Orders', '* Bank');
  assert.equal(kind, 'mindmap');
  assert.equal(mermaid, [
    '---', 'title: "All"', '---', 'flowchart LR', '  n1("Shop")', '  n2("Orders")', '  n3("Bank")', '  n1 --- n2',
  ].join('\n'));
});

test('a mind map with symbols that Mermaid 11 would write wrong is a flowchart', () => {
  assert.match(mindMap('* Shop', '** shop.org/?old=1&new=2').mermaid, /^flowchart LR\n/);
  assert.match(mindMap('* Shop', '** *new* & "old" orders').mermaid, /^mindmap\n/);
});

test('the signs of a mark can be mixed', () => {
  const boxes = linesOf(mindMap('+ Shop', '+- Orders', '-++ Pay')).slice(1);
  assert.deepEqual(boxes, ['n1("Shop")', 'n2("Orders")', 'n3("Pay")']);
  assert.deepEqual(linesOf(breakdown('+ Shop', '++ Orders', '++- Pay')).slice(-2), ['n1 --- n2', 'n2 --- n3']);
});

test('what a mind map of Mermaid does not have is reported', () => {
  const result = mindMap('title All', '*[#orange] Shop', '**[#red]_ Orders', '** Stock <<big>>', 'what is this');
  assert.deepEqual(reasonsOf(result), [
    '2: the mind maps of Mermaid have no title', '3: styling', '4: styling', '5: styling', '6: not understood',
  ]);
});

test('a whole work breakdown', () => {
  const { kind, mermaid, losses } = breakdown(
    '* Shop', '**< Orders', '***(p) Pay', '**[#LightBlue] "Stock" as stock', 'p -> stock', 'stock ..> p');
  assert.equal(kind, 'wbs');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'flowchart TB',
    '  n1("Shop")',
    '  n2("Orders")',
    '  n3("Pay")',
    '  n4("Stock")',
    '  n1 --- n2',
    '  n1 --- n4',
    '  n2 --- n3',
    '  n3 --> n4',
    '  n4 -.-> n3',
    '  style n4 fill:#add8e6,color:#000000',
  ].join('\n'));
});

test('in a work breakdown the signs only say the side', () => {
  const lines = linesOf(breakdown('+ Shop', '++ Orders', '--- Pay', '-- Stock'));
  assert.deepEqual(lines.slice(-3), ['n1 --- n2', 'n1 --- n4', 'n2 --- n3']);
});

test('an arrow to a name that is not there, and the colour of an arrow, are reported', () => {
  assert.deepEqual(reasonsOf(breakdown('* Shop', '**(p) Pay', 'p -> q')), ['4: there is nothing with that name']);
  const { mermaid, losses } = breakdown('*(s) Shop', '**(p) Pay', 'p -> s #green');
  assert.match(mermaid, /n2 --> n1/);
  assert.deepEqual(losses, [{ line: 4, text: 'p -> s #green', reason: 'styling' }]);
});

test('a text without any item has nothing to draw', () => {
  assert.deepEqual(mindMap('title All'), { kind: 'mindmap', problem: 'there is nothing to draw' });
});
