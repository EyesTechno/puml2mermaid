import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, reasons } from './helpers.js';

/** The links as `from label to`, with the text of the steps in the place of their ids. */
function paths(...lines) {
  const written = mermaidLines(...lines);
  const texts = new Map();
  for (const line of written) {
    const box = line.match(/^(?<id>\w+)[([{]+\/?"(?<text>.*?)"/);
    if (box) texts.set(box.groups.id, box.groups.text.trim() || box.groups.id);
  }
  const links = written.map((line) => line.match(/^(?<from>\w+) (?:-->|-\.->)(?:\|"(?<label>.*)"\|)? (?<to>\w+)$/));
  return links.filter(Boolean).map(({ groups: { from, label, to } }) => {
    return [texts.get(from) ?? from, label, texts.get(to) ?? to].filter(Boolean).join(' > ');
  });
}

test('a whole activity diagram', () => {
  const { kind, mermaid, losses } = convertBody(
    'start',
    ':Read the order;',
    'if (In stock?) then (yes)',
    '  :Send it;',
    'else (no)',
    '  :Tell the',
    '  customer;',
    '  end',
    'endif',
    'stop',
  );
  assert.equal(kind, 'activity');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'flowchart TB',
    '  start_1@{ shape: sm-circ }',
    '  action_1("Read the order")',
    '  decision_1{"In stock?"}',
    '  action_2("Send it")',
    '  action_3("Tell the<br/>customer")',
    '  end_1@{ shape: cross-circ }',
    '  stop_1@{ shape: fr-circ }',
    '  start_1 --> action_1',
    '  action_1 --> decision_1',
    '  decision_1 -->|"yes"| action_2',
    '  decision_1 -->|"no"| action_3',
    '  action_3 --> end_1',
    '  action_2 --> stop_1',
  ].join('\n'));
});

test('elseif asks the next question when the answer is no', () => {
  assert.deepEqual(
    paths('if (a (b)?) then (yes)', ':A;', '(no) elseif (c?) then (yes)', ':C;', 'endif', ':end;'),
    ['a (b)? > yes > A', 'a (b)? > no > c?', 'c? > yes > C', 'A > end', 'C > end', 'c? > end'],
  );
});

test('while goes back to its question', () => {
  assert.deepEqual(
    paths('while (more?) is (yes)', ':read;', 'endwhile (no)', ':close;'),
    ['more? > yes > read', 'read > more?', 'more? > no > close'],
  );
});

test('repeat goes back to its first step, through the one of backward', () => {
  assert.deepEqual(
    paths('repeat', ':try;', 'backward :wait;', 'repeat while (failed?) is (yes) not (no)', ':done;'),
    ['try > failed?', 'failed? > yes > wait', 'wait > try', 'failed? > no > done'],
  );
});

test('break leaves the loop', () => {
  const links = paths('while (more?)', 'if (bad?) then (yes)', 'break', 'endif', ':use;', 'endwhile', ':close;');
  assert.ok(links.includes('bad? > yes > close'));
  assert.ok(links.includes('use > more?'));
});

test('the paths of a fork start and end in a bar', () => {
  assert.deepEqual(
    paths('fork', ':A;', 'fork again', ':B;', 'end fork', ':C;'),
    ['bar_1 > A', 'bar_1 > B', 'A > bar_2', 'B > bar_2', 'bar_2 > C'],
  );
});

test('the paths of a split start in the step before it', () => {
  assert.deepEqual(
    paths(':S;', 'split', ':A;', 'split again', ':B;', 'detach', 'end split', ':C;'),
    ['S > A', 'S > B', 'A > C'],
  );
});

test('each case of a switch has its own path', () => {
  assert.deepEqual(
    paths('switch (size?)', 'case (big)', ':A;', 'case (small)', ':B;', 'endswitch', 'stop'),
    ['size? > big > A', 'size? > small > B', 'A > stop_1', 'B > stop_1'],
  );
});

test('swimlanes and partitions are boxes, and a lane that comes back is the same one', () => {
  const bank = ['|b| Bank', 'partition "Pay it" {', ':charge;', '}'];
  assert.deepEqual(
    mermaidLines('|Shop|', ':sell;', ...bank, '|Shop|', ':send;').slice(1, 11),
    ['subgraph lane_1["Shop"]', 'action_1("sell")', 'action_3("send")', 'end', 'subgraph lane_2["Bank"]',
      'subgraph group_1["Pay it"]', 'action_2("charge")', 'end', 'end', 'action_1 --> action_2'],
  );
});

test('a note is joined to the step before it, unless it floats', () => {
  const lines = mermaidLines(':A;', 'note right: one', 'floating note left', 'two', 'end note');
  assert.deepEqual(lines.slice(1), ['action_1("A")', 'note_1["one"]', 'note_2["two"]', 'note_1 -.- action_1']);
});

test('the text of an arrow is kept, even if nothing comes after it', () => {
  assert.deepEqual(paths(':A;', '-> then;', ':B;'), ['A > then > B']);
  assert.deepEqual(paths(':A;', '-> bye;', 'detach'), ['A > bye > decision_1']);
});

test('a floating note can say no side', () => {
  assert.ok(mermaidLines(':A;', 'floating note', 'two', 'end note').includes('note_1["two"]'));
});

test('a hidden arrow joins nothing', () => {
  assert.deepEqual(paths(':A;', '-[hidden]->', ':B;'), []);
});

test('a question can have several lines', () => {
  assert.deepEqual(paths('if (Is it', 'open?) then (yes)', ':A;', 'endif'), ['Is it<br/>open? > yes > A']);
});

test('what is not drawn is reported', () => {
  assert.deepEqual(reasons('|Empty|', '|Shop|', ':A;'), ['it is empty, so it is not drawn']);
  assert.deepEqual(reasons('#red|blue:A;'), ['styling']);
  assert.deepEqual(reasons(':A;', 'endif'), ['there is no "if" open here']);
  assert.deepEqual(reasons('if (a?) then (yes)', ':A;'), ['this block has no end']);
});

test('a line of a step that ends in a tag is not the last one', () => {
  assert.ok(mermaidLines(':open <i>the door</i>', 'and go in;').includes('action_1("open the door<br/>and go in")'));
});

test('an old ending of a step counts if another statement comes next', () => {
  assert.deepEqual(paths(':save|', ':send]', 'stop'), ['save > send', 'send > stop_1']);
  assert.ok(mermaidLines(':post {id}', 'to the shop;').includes('action_1("post #123;id#125;<br/>to the shop")'));
});

test('a colour can be before a question or after a step', () => {
  const lines = ['#pink:if (a?) then (yes)', '-[#red]->', ':A;<<#EEE>>', 'endif'];
  assert.deepEqual(paths(...lines), ['a? > yes > A']);
  assert.deepEqual(mermaidLines(...lines).slice(-3), [
    'style decision_1 fill:#ffc0cb,color:#000000', 'style action_1 fill:#eeeeee,color:#000000',
    'linkStyle 0 stroke:#ff0000',
  ]);
  assert.deepEqual(reasons(...lines), []);
});

test('lanes and partitions keep their colours', () => {
  const lines = mermaidLines('|#LightBlue|Shop|', ':A;', 'partition "Two" #navy {', ':B;', '}');
  assert.deepEqual(lines.slice(-2), [
    'style lane_1 fill:#add8e6,color:#000000', 'style group_1 fill:#000080,color:#ffffff',
  ]);
});

test('an answer can have several lines', () => {
  assert.deepEqual(paths('if (a?) then (yes,', 'always)', ':A;', 'endif'), ['a? > yes,<br/>always > A']);
});

test('an arrow can say its direction', () => {
  assert.deepEqual(paths(':A;', '-left-> then;', ':B;'), ['A > then > B']);
});

test('a list is a series of steps', () => {
  assert.deepEqual(paths('start', '* one', '** two', '- three'), ['start_1 > one', 'one > two', 'two > three']);
});

test('the mark of a heading is not text', () => {
  assert.ok(mermaidLines(':== Pay', 'by card;').includes('action_1("Pay<br/>by card")'));
});

test('a statement can end in a semicolon', () => {
  assert.deepEqual(paths('if (a?) then (yes)', '#pink :A;', 'endif;', 'stop;').at(-1), 'a? > stop_1');
});
