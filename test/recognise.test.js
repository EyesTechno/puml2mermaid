import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../src/convert.js';
import { convertMarkdown } from '../src/markdown.js';
import { convertBody } from './helpers.js';

const NOT_PLANTUML = {
  JSON: '{\n  "name": "shop",\n  "version": "1.0.0",\n  "scripts": {\n    "test": "node --test"\n  }\n}',
  'some lines of JSON': '"name": "shop",\n"version": "1.0.0",\n"private": true,',
  YAML: 'host: localhost\nport: 8080\nReject-Type: password',
  INI: '[server]\nhost=localhost\nport=80\n\n[db]\nname=shop',
  CSS: 'body {\n  color: red;\n  --desk: white;\n  margin: 0;\n}',
  JavaScript: 'class Shop extends Base {\n  constructor() {\n    super();\n  }\n}',
  TypeScript: 'interface User {\n  name: string;\n  age: number;\n}',
  Java: 'package shop;\n\nclass Shop {\n  private int count;\n}',
  Rust: 'struct Point {\n  x: i32,\n  y: i32,\n}',
  Go: 'package main\n\nfunc main() {\n  fmt.Println("hi")\n}',
  Python: 'def add(a, b) -> int:\n    return a + b\n\nprint(add(1, 2))',
  C: 'if (a->next == NULL) {\n  a->next = b;\n}\nreturn a;',
  SQL: 'CREATE TABLE shop (\n  id INT,\n  name TEXT\n);',
  'a log': 'INFO: started\nWARN: slow query\nERROR: failed',
  'a log with dates': '2026-01-02 10:00:00 INFO A -> B took 3 ms\n2026-01-02 10:00:01 INFO done',
  CSV: 'id,name,city\n1,Ada,London\n2,Bob,Paris',
  Markdown: '# Title\n\nText here.\n\n---\n\n- one\n- two\n\nMore: text here.',
  'a letter': 'Dear Ada,\n\nNote: remember to buy milk.\n\nBob',
  'an email': 'From: ada@example.org\nTo: bob@example.org\nSubject: Hello\n\nsee you -- Ada',
  'one word': 'start',
  'web addresses': 'https://example.org/a\nhttps://example.org/b',
};

for (const [name, text] of Object.entries(NOT_PLANTUML)) {
  test(`${name} is not a diagram`, () => {
    const [{ mermaid, problem }] = convert(text);
    assert.equal(mermaid, undefined);
    assert.match(problem, /not recognised as PlantUML.* write @startuml/);
  });
}

const WITHOUT_START = {
  sequence: ['A -> B', 'participant Shop\nparticipant Pay', 'Ada->Bob: hi\nwhat is this\nBob-->Ada: bye'],
  class: [
    'class Shop {\n  name: String\n  open()\n}', 'interface Store', 'Shop <|-- Bakery\nShop : name',
    'class Shop {\n  int size;\n}\nShop --> Order', 'entity User {\n  * id : number\n  --\n  name : text\n}',
  ],
  component: [
    '[Shop] --> [Bank]', ':Ada: --> (Buy)', 'component Shop\ndatabase Orders', 'package "Shop" {\n  [Web]\n}',
  ],
  state: ['[*] --> Open\nOpen : waits\nOpen --> [*]', 'state Open {\n}'],
  activity: ['start\n:pay;\nstop', ':pay;', 'start\nif (paid?) then (yes)\n  :send;\nelse (no)\n  :ask;\nendif\nstop'],
};

for (const [kind, texts] of Object.entries(WITHOUT_START)) {
  test(`a ${kind} diagram does not need @startuml`, () => {
    for (const text of texts) assert.equal(convert(text)[0].kind, kind, text);
  });
}

test('with @startuml, or in a block that says so, it is a diagram although other texts have the same lines', () => {
  assert.equal(convertBody('Open: waits', 'Closed: waits').kind, 'state');
  assert.match(convertMarkdown('```puml\nOpen: waits\nClosed: waits\n```').text, /stateDiagram/);
});

test('a diagram that is already in Mermaid is not converted again', () => {
  const texts = [
    'sequenceDiagram\n  A->>B: hi', 'graph LR\n  A --> B', 'flowchart TD;\n  A --> B', 'classDiagram\n  A <|-- B',
    'stateDiagram-v2\n  [*] --> A', 'pie title Pets\n  "Dogs" : 3', 'gantt\n  title Plan',
    '---\ntitle: Shop\n---\nsequenceDiagram\n  A->>B: hi',
    "%%{init: {'theme': 'dark'}}%%\n\nerDiagram\n  A ||--o{ B : has",
    '```mermaid\ngraph LR\n  A --> B\n```', '@startuml\nsequenceDiagram\n  A->>B: hi\n@enduml',
  ];
  for (const text of texts) {
    assert.deepEqual(convert(text), [{ kind: 'unknown', problem: 'this diagram is already in Mermaid' }], text);
  }
});

test('things can have the names of the Mermaid diagrams', () => {
  assert.equal(convertBody('timeline -> graph : draw').kind, 'sequence');
});
