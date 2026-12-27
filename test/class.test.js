import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convertBody, mermaidLines, reasons } from './helpers.js';

test('classes keep their colours, and their lines do not', () => {
  const lines = ['class A #LightBlue', 'class B #back:navy;line:red;text:yellow', 'class C ##F00', 'A -[#red]-> B'];
  assert.deepEqual(mermaidLines(...lines).slice(-3), [
    'style A fill:#add8e6,color:#000000', 'style B fill:#000080,stroke:#ff0000,color:#ffff00', 'style C stroke:#ff0000',
  ]);
  assert.deepEqual(reasons(...lines), ['styling']);
  assert.deepEqual(reasons('class A #red|blue'), ['styling']);
  assert.deepEqual(reasons('package p #red {', 'class A', '}'), ['styling']);
});

test('the types in a name or in a member are not markup', () => {
  const lines = mermaidLines(
    'class Shelf <S extends Shop> {', 'Map<S, B> all', 'Set<Color> colours', '}',
    'class "Plan<S, P extends Set<S>>" as P', 'P --> Shelf : a List<Size> of <b>all</b>',
  );
  assert.deepEqual(lines.slice(-6), [
    'class Shelf["Shelf#lt;S extends Shop#gt;"] {', 'Map#lt;S, B#gt; all', 'Set#lt;Color#gt; colours', '}',
    'class P["Plan#lt;S, P extends Set#lt;S#gt;#gt;"]', 'P --> Shelf : a List#lt;Size#gt; of all',
  ]);
});

test('a thick line is reported, and a dashed one is kept', () => {
  assert.deepEqual(reasons('class A', 'A -[bold]-> B', 'A -[thickness=4]-> B'), ['styling', 'styling']);
  assert.deepEqual(reasons('class A', 'A ==> B', 'A ..> B', 'A -[dashed]-> B'), []);
});

test('a note about a line is part of its text', () => {
  const lines = ['class A', 'A --> B : uses', 'note on link #pink : 1. why', 'A --> C'];
  lines.push('note right on link', 'x', 'end note');
  const mermaid = mermaidLines(...lines);
  assert.ok(mermaid.includes('A --> B : uses<br/>#65279;1#46; why'));
  assert.ok(mermaid.includes('A --> C : x'));
  assert.deepEqual(reasons(...lines), ['styling']);
  assert.deepEqual(reasons('class A', 'note on link : x'), ['there is no line for this note']);
});

test('the text on the line of a note is reported', () => {
  assert.deepEqual(reasons('note "x" as N', 'class A', 'N .. A : why'), ['Mermaid has no text on the line of a note']);
});

test('what follows the brackets of a method is kept, and the colon that Mermaid adds is reported', () => {
  const body = ['class A {', '+run(a) = 0', '+size() const', '+send(b)*', '+find(c) : Item', '}'];
  assert.deepEqual(mermaidLines(...body).slice(2, -1), [
    '+run(a) = 0', '+size() const', '+send(b) #42;', '+find(c) Item',
  ]);
  const colon = 'Mermaid writes a colon before what follows the brackets';
  assert.deepEqual(reasons(...body), [colon, colon, colon]);
});

test('a semicolon after a method is left out and reported', () => {
  assert.equal(mermaidLines('class A {', 'void run();', '}').at(-2), 'void run()');
  assert.match(reasons('class A {', 'void run();', '}')[0], /semicolon/);
});

test('a line with only the mark of an abstract member adds no member', () => {
  assert.deepEqual(mermaidLines('class A {', '{abstract}', '{abstract} run()', '}').slice(2, -1), ['run()*']);
});

test('the direction in which a text is read, and the ends that Mermaid does not have, are reported', () => {
  const direction = 'Mermaid has no triangle for the direction in which the text is read';
  assert.deepEqual(reasons('class A', 'A -- B : drives >', 'A -- B : < is driven', 'A -- B : List <T>'), [
    direction, direction,
  ]);
  const end = 'Mermaid does not have this end of a line';
  assert.deepEqual(reasons('class A', 'A --# B', 'A -(0- B', 'A <|-- B', 'A o-- B'), [end, end]);
});

test('a class can have a name without letters', () => {
  assert.ok(mermaidLines('class " " as A').includes('class A["#32;"]'));
});

test('two colons can be part of the name of a class', () => {
  const lines = mermaidLines('class CP::V3', 'class Order', 'CP::V3 --> Order::total');
  assert.equal(lines.at(-1), 'CP_V3 --> Order');
  assert.equal(mermaidLines('package p {', 'class CP::V3', 'CP::V3 --> Order', '}').at(-1), 'p_CP_V3 --> p_Order');
});

test('web addresses are reported', () => {
  const lost = ['the web address is not kept'];
  assert.deepEqual(reasons('class A [[https://a.org]]'), lost);
  assert.deepEqual(reasons('class A', 'A --> B : see [[https://a.org the shop]]'), lost);
  assert.deepEqual(reasons('class A', 'A --> B : [[https://a.org]]'), []);
});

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

test('a label can be in quotes, and have the counts in it', () => {
  const lines = mermaidLines(
    'class A', 'A --> B : "uses"', 'A --> B : "1" has "many"', 'A --> B : "one" x', 'A --> B : x "two"',
    'A "3" --> B : "uses"', 'A --> B : say "x" now',
  );
  assert.deepEqual(lines.slice(-6), [
    'A --> B : uses', 'A "1" --> "many" B : has', 'A "one" --> B : x', 'A --> "two" B : x',
    'A "3" --> B : uses', 'A --> B : say #quot;x#quot; now',
  ]);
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

test('the parameters can be apart from the name, or after quotes', () => {
  const body = ['class Bag <T extends Item> {', '}', 'interface "Shelf"<T>', 'class "Big bag" as Big <T> extends Bag'];
  assert.deepEqual(mermaidLines(...body).slice(1), [
    'class Bag["Bag#lt;T extends Item#gt;"]',
    'class Shelf["Shelf#lt;T#gt;"] {', '<<interface>>', '}',
    'class Big["Big bag#lt;T#gt;"]',
    'Big --|> Bag',
  ]);
  assert.deepEqual(reasons(...body), []);
});

test('the last parameters of a class that is declared twice are the good ones', () => {
  assert.deepEqual(mermaidLines('class "Bag"<in T>', 'class "Bag"<U>', 'class "Bag"').slice(1), [
    'class Bag["Bag#lt;U#gt;"]',
  ]);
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

test('a brace in its own line of a note is text', () => {
  const note = ['note right of A', '{', '"id": 1', '}', 'end note'];
  const { mermaid, losses } = convertBody('class A', ...note, 'class B', '{', '+run()', '}');
  assert.deepEqual(losses, []);
  assert.ok(mermaid.includes('note for A "#123;<br/>#quot;id#quot;#58; 1<br/>#125;"'));
  assert.ok(mermaid.includes('+run()'));
});

test('names in other alphabets keep their text', () => {
  assert.ok(mermaidLines('class 顧客').some((line) => line.endsWith('["顧客"]')));
});

test('packages in other alphabets keep their text, because Mermaid 11 shows no other label', () => {
  const lines = mermaidLines('package "Aplicación" {', 'class A', '}', 'package ドメイン {', 'class B', '}');
  assert.ok(lines.includes('namespace Aplicación {'));
  assert.ok(lines.includes('namespace ドメイン {'));
});

test('a package that is drawn with another name is reported once', () => {
  assert.match(reasons('package सेवा {', 'class A', '}')[0], /drawn as स_व$/);
  const body = ['package "Web shop" {', 'class A', 'package cart {', 'class B', '}', '}'];
  assert.deepEqual(reasons(...body), ['Mermaid 11 has no labels for packages, so this one is drawn as Web_shop']);
  assert.deepEqual(reasons('class shop.state.Order'), [
    'Mermaid 11 has no labels for packages, so this one is drawn as n_state',
  ]);
  assert.deepEqual(reasons('package shop {', 'class A', '}'), []);
});

test('all that is lost in one line is reported', () => {
  assert.deepEqual(reasons('package "[[https://a.org Web shop]]" {', 'class A', '}'), [
    'Mermaid 11 has no labels for packages, so this one is drawn as Web_shop', 'the web address is not kept',
  ]);
});

test('the markup in the name of a package is not part of it', () => {
  const body = ['package "<color:red>**shop**</color>" {', 'class A', '}'];
  assert.ok(mermaidLines(...body).includes('namespace shop {'));
  assert.deepEqual(reasons(...body), []);
});

test('the stereotype of a package is reported, and is only styling if it is a shape', () => {
  const lost = 'Mermaid has no stereotypes for packages';
  assert.deepEqual(reasons('package shop <<service>> {', 'class A', '}'), [lost]);
  assert.deepEqual(reasons('package shop <<service>> #red {', 'class A', '}'), ['styling', lost]);
  assert.deepEqual(reasons('package shop <<Folder>> {', 'class A', '}'), ['styling']);
});

const NO_MEMBER = 'Mermaid joins the whole class, and not one of its members';

test('a note about a member is a note about its class, and that is reported', () => {
  const { mermaid, losses } = convertBody('class A', 'note right of A::run', 'It is fast', 'end note');
  assert.deepEqual(losses.map(({ line, reason }) => [line, reason]), [[3, NO_MEMBER]]);
  assert.ok(mermaid.includes('note for A "It is fast"'));
});

test('a line to a member goes to its class, and the last name is the member', () => {
  const lines = ['class A', 'class shop::cart::B', 'A::x --> shop::cart::B::y', 'A --> shop::cart::B', 'A --> p::C::z'];
  assert.deepEqual(mermaidLines(...lines).slice(-3), ['A --> shop_cart_B', 'A --> shop_cart_B', 'A --> p_C']);
  assert.deepEqual(reasons(...lines), [NO_MEMBER, NO_MEMBER]);
});

test('a line or a note to a package adds no class', () => {
  const body = ['package shop {', 'class A', '}', 'class B', 'B --> shop::A', 'note "x" as N', 'N .. shop'];
  assert.doesNotMatch(convertBody(...body).mermaid, /class shop\b/);
  assert.deepEqual(reasons(...body), [
    'Mermaid cannot join packages in a class diagram', 'Mermaid can only join a note to a class',
  ]);
});

const TWO_ORDERS = [
  'package shop {', 'class Order {', 'items', '}', '}', 'package bank {', 'class Order {', 'amount', '}',
];

test('the classes with the same name in two packages are not the same', () => {
  assert.deepEqual(mermaidLines(...TWO_ORDERS, '}', 'class Order'), [
    'classDiagram', 'namespace shop {', 'class shop_Order["Order"] {', 'items', '}', '}',
    'namespace bank {', 'class bank_Order["Order"] {', 'amount', '}', '}', 'class Order',
  ]);
});

test('a line goes to the class of its package, or to the only one with that name', () => {
  const [inside] = mermaidLines(...TWO_ORDERS, 'Bill --> Order', '}').slice(-1);
  assert.equal(inside, 'bank_Bill --> bank_Order');
  assert.equal(mermaidLines('package shop {', 'class Order', '}', 'Bill --> Order').at(-1), 'Bill --> shop_Order');
  // PlantUML does not choose between two either: it draws another.
  assert.equal(mermaidLines(...TWO_ORDERS, '}', 'Bill --> Order').at(-1), 'Bill --> Order');
});

test('what a class extends is in its package, as in PlantUML', () => {
  const lines = ['class Item', 'package shop {', 'class Book extends Item', 'class Pen extends bank.Item', '}'];
  assert.deepEqual(mermaidLines(...lines).slice(-2), ['shop_Book --|> shop_Item', 'shop_Pen --|> shop_bank_Item']);
  assert.equal(mermaidLines('package bank {', 'class Item', '}', ...lines).at(-1), 'shop_Pen --|> bank_Item');
});

test('without a separator there is one class with each name', () => {
  const lines = mermaidLines('set separator none', ...TWO_ORDERS, 'class Bill extends Order', '}');
  assert.equal(lines.at(-1), 'bank_Bill --|> shop_Order');
  assert.ok(lines.includes('amount'));
});

test('a package is known by its alias', () => {
  const lines = mermaidLines(
    'package "Shop" as S {', 'class A', '}', 'package S {', 'class A {', 'total', '}', '}', 'B --> S.A');
  assert.deepEqual(lines, [
    'classDiagram', 'namespace Shop {', 'class S_A["A"] {', 'total', '}', '}', 'class B', 'B --> S_A',
  ]);
});

test('the class of a member can have its package before it', () => {
  assert.deepEqual(mermaidLines('class shop.Order', 'shop.Order : total'), [
    'classDiagram', 'namespace shop {', 'class shop_Order["Order"] {', 'total', '}', '}',
  ]);
});
