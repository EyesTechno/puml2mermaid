import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mermaidLines, reasons } from './helpers.js';

const NO_FORMAT = 'Mermaid cannot format the numbers';
const numbersIn = (...body) => mermaidLines(...body).filter((line) => line.startsWith('autonumber'));

test('the numbers have a start and a step', () => {
  assert.deepEqual(numbersIn('autonumber', 'A -> B'), ['autonumber']);
  assert.deepEqual(numbersIn('autonumber 7', 'A -> B'), ['autonumber 7']);
  assert.deepEqual(numbersIn('autonumber 10 5', 'A -> B'), ['autonumber 10 5']);
});

test('a second autonumber starts again, also after messages without numbers', () => {
  const body = ['A -> B', 'autonumber', 'A -> B', 'autonumber', 'A -> B'];
  assert.deepEqual(numbersIn(...body), ['autonumber 1', 'autonumber 1']);
});

test('the messages between stop and resume are not counted', () => {
  const body = ['autonumber 10 5', 'A -> B ++', 'return', 'autonumber stop', 'A -> B', 'autonumber resume', 'A -> B'];
  assert.deepEqual(numbersIn(...body), ['autonumber 10 5', 'autonumber off', 'autonumber 20 5']);
  assert.deepEqual(numbersIn(...body.with(5, 'autonumber resume 2')).at(-1), 'autonumber 20 2');
});

test('the format of the numbers is reported, and their start and step are kept', () => {
  const statements = ['autonumber 10 5 "<b>[000]"', 'autonumber resume "(0)"', 'autonumber 1.1'];
  const body = statements.flatMap((statement) => [statement, 'A -> B']);
  assert.deepEqual(numbersIn(...body), ['autonumber 10 5', 'autonumber 15 5', 'autonumber 1']);
  assert.deepEqual(reasons(...body), [NO_FORMAT, NO_FORMAT, NO_FORMAT]);
  assert.deepEqual(reasons('autonumber 1.1', 'A -> B', 'autonumber inc A', 'A -> B'), [NO_FORMAT, NO_FORMAT]);
});

test('a format with only markup is styling', () => {
  assert.deepEqual(reasons('autonumber "<b>##"', 'A -> B'), ['styling']);
});

test('a start at 0 is reported, because Mermaid does not have it', () => {
  assert.deepEqual(numbersIn('autonumber 0 10', 'A -> B'), ['autonumber 1 10']);
  assert.deepEqual(reasons('autonumber 0', 'A -> B'), ['Mermaid cannot count from 0, so it counts from 1']);
});
