import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert } from '../src/convert.js';
import { convertBody, mermaidLines, reasons } from './helpers.js';

test('a whole C4 diagram', () => {
  const { mermaid, losses } = convertBody(
    '!include https://raw.githubusercontent.com/plantuml-stdlib/C4-PlantUML/master/C4_Container.puml',
    'LAYOUT_LEFT_RIGHT()',
    'Person(buyer, "Buyer", "Buys things")',
    'System_Boundary(shop, "Shop") {',
    '  Container(web, "Web", "Node.js", $descr="Shows the products")',
    '  ContainerDb(db, "Orders", "PostgreSQL")',
    '}',
    'System_Ext(bank, "Bank")',
    'Rel(buyer, web, "Uses", "HTTPS")',
    'Rel_D(web, db, "Reads")',
    'Rel_Back(web, bank, "Confirms")',
    'BiRel(web, bank, "Talks")',
    'Lay_R(db, bank)',
  );
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'flowchart LR',
    '  buyer["Buyer<br/><br/>Buys things<br/>«person»"]',
    '  subgraph shop["Shop [system]"]',
    '    web["Web<br/>[Node.js]<br/><br/>Shows the products<br/>«container»"]',
    '    db[("Orders<br/>[PostgreSQL]<br/>«container»")]',
    '  end',
    '  bank["Bank<br/>«external_system»"]',
    '  buyer -->|"Uses<br/>[HTTPS]"| web',
    '  web -->|"Reads"| db',
    '  bank -->|"Confirms"| web',
    '  web <-->|"Talks"| bank',
  ].join('\n'));
});

test('nodes can have others inside', () => {
  const lines = mermaidLines(
    '!include <C4/C4_Deployment>', 'Deployment_Node(server, "Server", "Linux") {', 'Node(docker, "Docker")', '}');
  assert.ok(lines.includes('subgraph server["Server [Linux] «node»"]'));
  assert.ok(lines.includes('docker["Docker<br/>«node»"]'));
});

test('the relations of a dynamic diagram have numbers', () => {
  const lines = mermaidLines(
    '!include <C4/C4_Dynamic>', 'System(a, "A")', 'Rel(a, a, "one")', 'RelIndex(7, a, a, "seven")', 'increment()',
    'Rel(a, a, "three")',
  );
  assert.deepEqual(lines.slice(2), ['a -->|"1#58; one"| a', 'a -->|"7#58; seven"| a', 'a -->|"3#58; three"| a']);
});

test('a C4 sequence diagram is a sequence diagram, with its boundaries as boxes', () => {
  const lines = mermaidLines(
    '!include <C4/C4_Sequence>', 'System(a, "A")', 'Container_Boundary(z, "Zone")', 'System(b, "B")',
    'Boundary_End()', 'Rel(a, b, "asks")',
  );
  assert.equal(lines[0], 'sequenceDiagram');
  assert.ok(lines.includes('box transparent Zone [container]'));
  assert.ok(lines.includes('a->>b: asks'));
});

test('colours, icons and legends of C4 are styling', () => {
  const styles = ['AddElementTag("new", $bgColor=#ff0000)', 'System(a, "A", $sprite="docker")', 'SHOW_LEGEND()'];
  assert.deepEqual(reasons('!include <C4/C4_Context>', ...styles), ['styling', 'styling', 'styling']);
});

test('a copy of the library in the repository is not read, and another file with its name is', () => {
  const files = {
    'lib/C4_Context.puml': '!unquoted procedure Person($alias, $label)\nrectangle nothing\n!endprocedure',
    'C4_Context.puml': 'A -> B : own',
  };
  const readInclude = (path) => ({ file: path, text: files[path] });
  const [copy] = convert('@startuml\n!include lib/C4_Context.puml\nPerson(a, "A")\n@enduml', { readInclude });
  assert.match(copy.mermaid, /«person»/);
  const [own] = convert('@startuml\n!include C4_Context.puml\n@enduml', { readInclude });
  assert.match(own.mermaid, /own/);
});

test('things can be called hide', () => {
  assert.ok(mermaidLines('[hide]', 'hide --> db : x').includes('hide -->|"x"| db'));
});
