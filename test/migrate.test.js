import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync }
  from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const PROGRAM = fileURLToPath(new URL('../bin/puml2mermaid.js', import.meta.url));
const GOOD = '```puml\nclass A\n```\n';
const LOSSY = '```puml\nclass A\nwhat is this\n```\n';

/** Runs the program in a new folder with these files, and gives what it says and the files after it. */
function runWith(t, files, ...args) {
  const folder = mkdtempSync(join(tmpdir(), 'puml2mermaid-'));
  t.after(() => rmSync(folder, { recursive: true }));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
  const run = (...others) => spawnSync(process.execPath, [PROGRAM, ...others], { cwd: folder, encoding: 'utf8' });
  const read = (name) => readFileSync(join(folder, name), 'utf8');
  return { folder, run, read, ...run(...args) };
}

test('a folder is only written with --write', (t) => {
  const files = { 'docs/a.md': GOOD, 'docs/deep/b.puml': 'class B' };
  const { stdout, status, folder, read, run } = runWith(t, files, 'docs');
  assert.equal(status, 0);
  assert.match(stdout, /would convert docs.a\.md:1: class/);
  assert.equal(read('docs/a.md'), GOOD);
  assert.deepEqual(readdirSync(join(folder, 'docs/deep')), ['b.puml']);

  assert.match(run('--write', 'docs').stdout, /^converted docs.a\.md:1: class/);
  assert.match(read('docs/a.md'), /^```mermaid\nclassDiagram/);
});

test('each diagram of a PlantUML file goes to its own file, and the PlantUML stays', (t) => {
  const source = '@startuml\nclass A\n@enduml\n@startuml\nclass B\n@enduml\n';
  const { folder, read, run } = runWith(t, { 'a.puml': source }, '--write', '.');
  assert.deepEqual(readdirSync(folder).sort(), ['a-2.mmd', 'a.mmd', 'a.puml']);
  assert.equal(read('a-2.mmd'), 'classDiagram\n  class B\n');
  assert.equal(read('a.puml'), source);
  assert.match(run('--write', '.').stdout, /nothing to convert/);
});

test('a .mmd file that is different is not replaced', (t) => {
  const files = { 'a.puml': '@startuml\nclass A\n@enduml', 'a.mmd': 'mine' };
  const { status, stderr, read } = runWith(t, files, '--write', '.');
  assert.equal(status, 1);
  assert.match(stderr, /a\.mmd is there already/);
  assert.equal(read('a.mmd'), 'mine');
});

test('a block with important losses stays until they are accepted', (t) => {
  const { status, stderr, read, run } = runWith(t, { 'a.md': GOOD + LOSSY }, '--write', 'a.md');
  assert.equal(status, 1);
  assert.match(stderr, /not converted a\.md:4: it would lose what is listed below\na\.md:6: what is this/);
  assert.match(read('a.md'), /^```mermaid[^`]*```\n```puml\nclass A\nwhat is this\n```\n$/);

  assert.match(run('--write', '--accept-losses', 'a.md').stderr, /what is this/);
  assert.doesNotMatch(read('a.md'), /puml/);
});

test('comments of a block are not kept, and it says so', (t) => {
  assert.match(runWith(t, { 'a.md': "```puml\n' why\nclass A\n```" }, 'a.md').stdout, /without its comments/);
});

test('a file that is not UTF-8 stays as it is, and the others are converted', (t) => {
  const latin = Buffer.concat([Buffer.from([0xe9, 0x0a]), Buffer.from(GOOD)]);
  const { status, stderr, folder, read } = runWith(t, { 'a.md': latin, 'b.md': `\uFEFF${GOOD}` }, '--write', '.');
  assert.equal(status, 2);
  assert.match(stderr, /a\.md: it is not in UTF-8/);
  assert.deepEqual(readFileSync(join(folder, 'a.md')), latin);
  assert.match(read('b.md'), /^\uFEFF```mermaid/);
});

test('packages, hidden folders and links are not touched', { skip: process.platform === 'win32' }, (t) => {
  const files = { 'node_modules/a.md': GOOD, '.git/b.md': GOOD, 'outside/c.md': GOOD, 'docs/d.txt': '' };
  const { folder, run } = runWith(t, files);
  symlinkSync(join(folder, 'outside'), join(folder, 'docs/link'));
  symlinkSync(join(folder, 'outside/c.md'), join(folder, 'docs/c.md'));
  assert.match(run('docs').stdout, /nothing to convert/);
  rmSync(join(folder, 'outside'), { recursive: true });
  assert.match(run('.').stdout, /nothing to convert/);
});

test('the permissions of a file are kept, and no temporary file stays', { skip: process.platform === 'win32' }, (t) => {
  const { folder, run } = runWith(t, { 'a.md': GOOD });
  chmodSync(join(folder, 'a.md'), 0o640);
  run('--write', 'a.md');
  assert.equal(statSync(join(folder, 'a.md')).mode & 0o777, 0o640);
  assert.deepEqual(readdirSync(folder), ['a.md']);
});

test('an include is read inside of the folder that is converted, and not out of it', (t) => {
  const files = {
    'docs/deep/a.puml': '@startuml\n!include ../people.iuml\n!include ../../secret.iuml\nAnn -> Bob\n@enduml\n',
    'docs/people.iuml': 'actor Ann',
    'secret.iuml': 'actor Secret',
  };
  const { stderr, read } = runWith(t, files, '--write', 'docs');
  assert.match(read('docs/deep/a.mmd'), /actor Ann/);
  assert.doesNotMatch(read('docs/deep/a.mmd'), /Secret/);
  assert.match(stderr, /a\.puml:3: .*secret.*\n {2}the file is out of the folder that is converted/);
});

test('an include that is a link to another folder is not read', { skip: process.platform === 'win32' }, (t) => {
  const files = { 'docs/a.md': '```puml\n!include link.iuml\nA -> B\n```\n', 'secret.iuml': 'actor Secret' };
  const { folder, run, read } = runWith(t, files, 'docs');
  symlinkSync(join(folder, 'secret.iuml'), join(folder, 'docs/link.iuml'));
  assert.match(run('--write', '--accept-losses', 'docs').stderr, /out of the folder/);
  assert.doesNotMatch(read('docs/a.md'), /Secret/);
});

test('one file alone can only include what is in its folder', (t) => {
  const source = '!include b.iuml\n!include ../c.iuml\nA -> B';
  const files = { 'docs/a.puml': source, 'docs/b.iuml': 'actor A', 'c.iuml': 'actor B' };
  const { stdout, stderr } = runWith(t, files, 'docs/a.puml');
  assert.match(stdout, /actor A/);
  assert.match(stderr, /out of the folder/);
});

test('a file that is not there does not stop the others', (t) => {
  const files = { 'a.puml': '@startuml\nclass A\n@enduml', 'b.puml': '@startuml\nclass B\n@enduml' };
  const { status, stdout, stderr } = runWith(t, files, 'a.puml', 'no.puml', 'b.puml');
  assert.equal(status, 2);
  assert.match(stdout, /class A[^]*class B/);
  assert.match(stderr, /^no\.puml: .*no such file/);
});

// The administrator can read everything, and Windows has other permissions.
const canClose = process.platform !== 'win32' && process.getuid() !== 0;

test('a folder that cannot be read does not stop the others', { skip: !canClose }, (t) => {
  const { folder, run, read } = runWith(t, { 'docs/a.md': GOOD, 'docs/closed/b.md': GOOD });
  chmodSync(join(folder, 'docs/closed'), 0);
  const { status, stderr } = run('--write', 'docs');
  chmodSync(join(folder, 'docs/closed'), 0o755);
  assert.equal(status, 2);
  assert.match(stderr, /not converted docs.closed: .*permission denied/);
  assert.match(read('docs/a.md'), /classDiagram/);
});

test('a PlantUML file without @startuml is not converted, and it says so', (t) => {
  const { status, stdout, stderr, folder } = runWith(t, { 'a.puml': 'A -> B' }, '--write', 'a.puml');
  assert.equal(status, 0);
  assert.match(stdout, /nothing to convert/);
  assert.match(stderr, /^a\.puml: it has no @startuml, so it is not converted/);
  assert.deepEqual(readdirSync(folder), ['a.puml']);
});

test('two files cannot go to the same .mmd file, and it says so', (t) => {
  const files = { 'a.pu': '@startuml\nclass A\n@enduml', 'a.puml': '@startuml\nclass B\n@enduml' };
  const { status, stderr } = runWith(t, files, '.');
  assert.equal(status, 1);
  assert.match(stderr, /^not converted a\.puml: a\.mmd is already for another of these files, so it is not written/);
});

test('a file without extension goes to a .mmd file too', (t) => {
  const { read } = runWith(t, { shop: '@startuml\nclass A\n@enduml' }, '--write', 'shop');
  assert.equal(read('shop.mmd'), 'classDiagram\n  class A\n');
});
