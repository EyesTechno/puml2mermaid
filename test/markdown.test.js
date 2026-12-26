import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertMarkdown } from '../src/markdown.js';

const convertLines = (...lines) => convertMarkdown(lines.join('\n')).text.split('\n');

test('a block is replaced, and the text around it stays', () => {
  assert.deepEqual(
    convertLines('# Shop  ', '```plantuml', '@startuml', 'A -> B : hi', '@enduml', '```', '', '```js', 'x', '```'),
    ['# Shop  ', '```mermaid', 'sequenceDiagram', '  participant A', '  participant B', '  A->>B: hi', '```', '',
      '```js', 'x', '```'],
  );
});

test('a block can be in a list, in a quote and without @startuml', () => {
  assert.deepEqual(convertLines('- ```puml', '  class A', '  ```'), [
    '- ```mermaid', '  classDiagram', '    class A', '  ```']);
  assert.deepEqual(convertLines('> ~~~PUML', '> class A', '> ~~~'), [
    '> ~~~mermaid', '> classDiagram', '>   class A', '> ~~~']);
});

test('a block with two diagrams becomes two blocks', () => {
  const lines = convertLines(
    '```puml', '@startuml', 'class A', '@enduml', '@startuml', 'class B', '@enduml', '```');
  assert.deepEqual(lines, [
    '```mermaid', 'classDiagram', '  class A', '```', '', '```mermaid', 'classDiagram', '  class B', '```']);
});

test('the line breaks of Windows are kept', () => {
  assert.equal(convertMarkdown('a\r\n```puml\r\nclass A\r\n```\r\nb').text,
    'a\r\n```mermaid\r\nclassDiagram\r\n  class A\r\n```\r\nb');
});

test('an example inside a longer block is not a diagram', () => {
  const text = '````markdown\n```puml\nclass A\n```\n````';
  assert.deepEqual(convertMarkdown(text), { text, blocks: [] });
});

test('a block that would lose something important stays, and says what', () => {
  const text = 'text\n```puml\nclass A\nwhat is this\n```';
  const { text: after, blocks } = convertMarkdown(text);
  assert.equal(after, text);
  assert.equal(blocks[0].isReplaced, false);
  assert.deepEqual(blocks[0].diagrams[0].losses, [{ line: 4, text: 'what is this', reason: 'not understood' }]);
  assert.match(convertMarkdown(text, { acceptLosses: true }).text, /```mermaid/);
});

test('a block that only loses its colours is replaced', () => {
  assert.equal(convertMarkdown('```puml\nskinparam monochrome true\nclass A\n```').blocks[0].isReplaced, true);
});

test('what cannot be replaced safely stays, even if losses are accepted', () => {
  const texts = {
    '```puml\nclass A': /no end/,
    '```puml {width=100}\nclass A\n```': /options/,
    '```plantuml:shop.md\nclass A\n```': /options/,
    '```puml\nhello\n@startuml\nclass A\n@enduml\n```': /outside/,
    '> ```puml\nclass A\n```': /quote ends/,
  };
  for (const [text, problem] of Object.entries(texts)) {
    const { text: after, blocks } = convertMarkdown(text, { acceptLosses: true });
    assert.equal(after, text);
    assert.match(blocks[0].problem, problem);
  }
  const unknown = '```puml\n@startditaa\n@endditaa\n```';
  assert.equal(convertMarkdown(unknown, { acceptLosses: true }).text, unknown);
});
