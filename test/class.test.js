import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, reasons } from './helpers.js';

test('a whole class diagram', () => {
  const { kind, mermaid, losses } = convertBody(
    'package shop {',
    '  abstract class Item {',
    '    - price : int',
    '    + {static} find(id : int) : Item',
    '  }',
    '  class Book extends Item',
    '}',
    'Order "1" *-- "many" Item : contains',
  );
  assert.equal(kind, 'class');
  assert.deepEqual(losses, []);
  assert.equal(mermaid, [
    'classDiagram',
    '  namespace shop {',
    '    class shop_Item["Item"] {',
    '      <<abstract>>',
    '      -price : int',
    '      +find(id : int) Item$',
    '    }',
    '    class shop_Book["Book"]',
    '  }',
    '  class Order',
    '  shop_Book --|> shop_Item',
    '  Order "1" *-- "many" shop_Item : contains',
  ].join('\n'));
});

test('the ends of the lines of an entity diagram become numbers', () => {
  assert.ok(mermaidLines('entity A', 'entity B', 'A ||--o{ B').includes('A "1" -- "0..*" B'));
});

test('a colon next to a name starts the label', () => {
  assert.ok(mermaidLines('class A', 'A ..> B: uses').includes('A ..> B : uses'));
});

test('all the stereotypes go in the only annotation that Mermaid draws', () => {
  assert.ok(mermaidLines('interface A <<service>> <<public>>').includes('<<interface, service, public>>'));
});

test('directions in an arrow, with and without a dash after them', () => {
  const lines = mermaidLines('class A', 'A -up-|> B', 'A -left|> C', 'A --user');
  assert.deepEqual(lines.slice(-3), ['A --|> B', 'A --|> C', 'A -- user']);
});

test('a class can be called Header', () => {
  const lines = mermaidLines('class Header', 'Header "1" --> "2" Title', 'Title --> Header');
  assert.ok(lines.includes('n_Title --> Header'));
});

test('generic classes keep their parameters', () => {
  assert.ok(mermaidLines('class "List" as L', 'class Map<K, V>').includes('class Map["Map#lt;K, V#gt;"]'));
});

test('a note with a name is joined to the class of its line', () => {
  const lines = mermaidLines('class A', 'note "be careful" as N1', 'N1 .. A');
  assert.ok(lines.includes('note for A "be careful"'));
});

test('an association class is joined to both ends', () => {
  const body = ['class A', 'class B', 'class C', '(A, B) .. C'];
  assert.deepEqual(mermaidLines(...body).slice(-2), ['C .. A', 'C .. B']);
  assert.equal(reasons(...body).length, 1);
});

test('a line between packages is reported', () => {
  const body = ['package a {', 'class A', '}', 'package b {', 'class B', '}', 'a --> b'];
  assert.deepEqual(reasons(...body), ['Mermaid cannot join packages in a class diagram']);
});

test('a package without classes is reported', () => {
  assert.match(reasons('class A', 'package b {', '}')[0], /package b has no new classes/);
});

test('a class and a package with the same name have different ids', () => {
  const lines = mermaidLines('class view', 'package view {', 'class Page', '}');
  assert.ok(lines.includes('class view'));
  assert.ok(lines.includes('namespace view_2 {'));
});

test('a brace in its own line', () => {
  assert.ok(mermaidLines('class A', '{', '+run()', '}').includes('+run()'));
});

test('names in other alphabets keep their text', () => {
  assert.ok(mermaidLines('class 顧客').some((line) => line.endsWith('["顧客"]')));
});

test('packages in other alphabets keep their text, because Mermaid 11 shows no other label', () => {
  const lines = mermaidLines('package "Aplicación" {', 'class A', '}', 'package ドメイン {', 'class B', '}');
  assert.ok(lines.includes('namespace Aplicación {'));
  assert.ok(lines.includes('namespace ドメイン {'));
});

test('a package with letters that Mermaid does not take is reported', () => {
  assert.match(reasons('package सेवा {', 'class A', '}')[0], /all the letters/);
});

test('a note about a member is a note about its class', () => {
  const { mermaid, losses } = convertBody('class A', 'note right of A::run', 'It is fast', 'end note');
  assert.deepEqual(losses, []);
  assert.ok(mermaid.includes('note for A "It is fast"'));
});
