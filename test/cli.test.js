import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const PROGRAM = fileURLToPath(new URL('../bin/puml2mermaid.js', import.meta.url));

function run(input, ...args) {
  return spawnSync(process.execPath, [PROGRAM, ...args], { input, encoding: 'utf8' });
}

test('Mermaid goes to the output and the losses to the errors', () => {
  const { status, stdout, stderr } = run('@startuml\nscale 2\nA -> B : hi\n@enduml');
  assert.equal(status, 0);
  assert.match(stdout, /^sequenceDiagram\n/);
  assert.match(stderr, /styling were left out \(lines 2\)/);
});

test('--markdown gives a block for a README', () => {
  assert.match(run('A -> B : hi', '--markdown').stdout, /^```mermaid\nsequenceDiagram[^`]+```\n$/);
});

test('a diagram that cannot be converted gives exit code 1', () => {
  const { status, stdout } = run('@startgantt\n@endgantt');
  assert.equal(status, 1);
  assert.equal(stdout, '');
});

test('a file that does not exist gives exit code 2', () => {
  assert.equal(run('', 'no-such-file.puml').status, 2);
});
