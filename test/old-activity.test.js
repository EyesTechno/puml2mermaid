import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, paths, reasons } from './helpers.js';

test('a whole activity diagram with the old syntax', () => {
  const { kind, mermaid, losses } = convertBody(
    '(*) --> "Read the order"',
    'if "In stock?" then',
    '  -->[yes] "Send it"',
    'else',
    '  -->[no] "Tell the',
    '  customer" as tell',
    'endif',
    '--> (*)',
    '"Send it" --> (*)',
  );
  assert.equal(kind, 'activity');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'flowchart TB',
    '  start_1@{ shape: sm-circ }',
    '  action_Read_the_order("Read the order")',
    '  decision_3{"In stock?"}',
    '  action_Send_it("Send it")',
    '  action_tell("Tell the<br/>customer")',
    '  stop_1@{ shape: fr-circ }',
    '  start_1 --> action_Read_the_order',
    '  action_Read_the_order --> decision_3',
    '  decision_3 -->|"yes"| action_Send_it',
    '  decision_3 -->|"no"| action_tell',
    '  action_tell --> stop_1',
    '  action_Send_it --> stop_1',
  ].join('\n'));
});

test('a line that starts with an arrow goes on from the last step', () => {
  assert.deepEqual(
    paths('(*) --> "A" as first', '--> "B"', 'first ..> "C"', '-left-> first', '(*) --> "B"'),
    ['start_1 > A', 'A > B', 'A > C', 'C > A', 'start_1 > B'],
  );
});

test('after endif only the last step goes on, as in PlantUML', () => {
  assert.deepEqual(
    paths('(*) --> "A"', 'if "Q" then', '-->[1] "B"', 'else', '-->[2] "C"', 'endif', '--> "D"'),
    ['start_1 > A', 'A > Q', 'Q > 1 > B', 'Q > 2 > C', 'C > D'],
  );
});

test('a question can be inside another, and come after an arrow with a text', () => {
  assert.deepEqual(
    paths('(*) -->[go] if "a" then', '-->[1] if "b" as other then', '--> "B"', 'endif', 'else', '-->[2] "C"', 'endif',
      'other --> "D"'),
    ['start_1 > go > a', 'a > 1 > b', 'b > B', 'a > 2 > C', 'b > D'],
  );
});

test('a bar with the same name is the same one', () => {
  const lines = mermaidLines('(*) --> ===all===', '--> "A"', '===all=== --> "B"');
  assert.ok(lines.includes('bar_all@{ shape: fork }'));
  assert.deepEqual(lines.slice(-3), ['start_1 --> bar_all', 'bar_all --> action_A', 'bar_all --> action_B']);
});

test('a step stays in the partition where it is first', () => {
  const lines = mermaidLines(
    'partition Shop {', '(*) --> "A"', '}', 'partition Bank #LightBlue {', '"A" --> "B"', '}', '"B" --> "C" in Shop');
  assert.deepEqual(lines.slice(1, 9), [
    'subgraph lane_1_Shop["Shop"]', 'start_1@{ shape: sm-circ }', 'action_A("A")', 'action_C("C")', 'end',
    'subgraph lane_1_Bank["Bank"]', 'action_B("B")', 'end',
  ]);
  assert.equal(lines.at(-1), 'style lane_1_Bank fill:#add8e6,color:#000000');
});

test('a note is about the last step, and a note on a line goes to its label', () => {
  const lines = mermaidLines('(*) --> "A"', 'note right: big', '-->[yes] "B"', 'note on link: soon');
  assert.ok(lines.includes('note_1["big"]'));
  assert.deepEqual(lines.slice(-2), ['note_1 -.- action_A', 'action_A -->|"yes<br/>soon"| action_B']);
});

test('a step and a question can be several words without quotes', () => {
  assert.deepEqual(
    paths('(*) --> Open the door', '--> [now] Go in #red', 'if [is it] "open" then', '--> "Open the door"', 'endif'),
    ['start_1 > Open the door', 'Open the door > now > Go in', 'Go in > [is it] #quot;open#quot;',
      '[is it] #quot;open#quot; > Open the door']);
});

test('a question can be empty', () => {
  assert.deepEqual(paths('(*) --> "A"', 'if then', '--> "B"', 'endif').slice(1), ['A > decision_3', 'decision_3 > B']);
});

test('there is an end for each number', () => {
  const lines = mermaidLines('(*) --> "A"', '--> (*1)', '"A" --> (*2)', '"A" --> (*1)');
  assert.deepEqual(lines.slice(-3), ['action_A --> stop_1', 'action_A --> stop_2', 'action_A --> stop_1']);
});

test('nothing is joined to a line that is not understood', () => {
  const body = ['(*) --> "A"', '--> "B" : what', '--> "C"', 'if then what', '--> "D"', 'else', '--> "E"', 'endif'];
  assert.deepEqual(paths(...body), ['start_1 > A']);
  const inside = ['(*) --> "A"', 'if "Q" then', '--> "B"', '[no] if "R" then', '--> "C"', 'endif', 'else', '--> "D"'];
  assert.deepEqual(paths(...inside), ['start_1 > A', 'A > Q', 'Q > B', 'Q > D']);
  assert.deepEqual(reasons(...body), [
    'not understood', 'there is no step before it', 'not understood', 'there is no step before it',
    'there is no step before it',
  ]);
});

test('what does not belong to anything is reported', () => {
  assert.deepEqual(reasons('(*) --> "A" <<big>>', 'else', 'endif', '}'), [
    '<<big>> is not drawn', 'there is no "if" open here', 'there is no "if" open here', 'there is nothing to close',
  ]);
});
