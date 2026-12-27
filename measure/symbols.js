#!/usr/bin/env node
// Draws texts with symbols in every place that takes text, with both versions of Mermaid, and reads the drawings.
// It fails if a text is not there as it was written.
//
//   node measure/symbols.js

import { convert } from '../src/convert.js';
import { drawMermaid, openBrowser, VERSIONS } from './browser.js';

const TEXTS = [
  '1. first', '1) first', '- item', '* item', '# item', '> item', '+ item', '---', '=', '+a', // the start of a line
  '*a* b', '_a_ b', '__a__ b', 'a_b_c', '~a~', '`a`', '$x$', '$$x$$', // text styles and formulas
  '#1', '#35; x', '&#35; x', '&amp; x', 'a & b', 'a # b', // codes of characters
  '<b', 'x < y > z', 'List<String>', 'List<S>', '{a}', '[a]', '(a)', '((a))', 'a "b" c', "it's", // brackets and quotes
  'a: b', 'a: b: c', 'a :b', ':a', 'a:', '::x', ':::x', 'a; b', 'a, b', 'a | b', 'a / b', 'a \\\\ b', 'a ^ b',
  'a --> b', 'a -- b', 'a -> b', '50% off', '%% no', '@a', '!a', 'end', 'graph', 'class', 'null', // Mermaid syntax
  'a@b.org', 'https://a.org/b?c=1&d=2', 'www.a.org', 'https://www.a.org/', 'status="active"&&name={x}', 'ñ é 日本 ✓ 🎉',
];

// Each place is a diagram with a hole for the text.
export const PLACES = {
  'title': (text) => `title ${text}\nA -> B : x`,
  'sequence message': (text) => `A -> B : ${text}`,
  'sequence participant': (text) => `participant "${text}" as A\nA -> B : x`,
  'sequence long participant': (text) => `participant A [\n${text}\n]\nA -> B : x`,
  'sequence created participant': (text) => `A -> B : x\ncreate participant "${text}" as C\nA -> C : x`,
  'sequence note': (text) => `A -> B : x\nnote over A : ${text}`,
  'sequence block': (text) => `A -> B : x\nalt ${text}\nA -> B : y\nelse ${text}\nA -> B : z\nend`,
  'sequence group': (text) => `A -> B : x\ngroup ${text}\nA -> B : y\nend`,
  'sequence box': (text) => `box "${text}"\nparticipant A\nend box\nA -> B : x`,
  'class name': (text) => `class "${text}" as A\nA --> B`,
  'class member': (text) => `class A {\n  ${text}\n}`,
  'class relation': (text) => `class A\nA --> B : ${text}`,
  'class line note': (text) => `class A\nA --> B : ${text}\nnote on link : ${text}`,
  'class count': (text) => `class A\nA "${text}" --> B`,
  'class stereotype': (text) => `class A <<${text}>>`,
  'class note': (text) => `class A\nnote right of A : ${text}`,
  'state name': (text) => `state "${text}" as A\n[*] --> A`,
  'state description': (text) => `[*] --> A\nA : ${text}`,
  'state arrow': (text) => `[*] --> A : ${text}`,
  'state line note': (text) => `[*] --> A\nA --> A : ${text}\nnote on link : ${text}`,
  'state note': (text) => `[*] --> A\nnote right of A : ${text}`,
  'component name': (text) => `component "${text}" as A\n[B] --> A`,
  'component group': (text) => `package "${text}" {\n[A]\n}`,
  'component line': (text) => `[A] --> [B] : ${text}`,
  'component line note': (text) => `[A] --> [B] : ${text}\nnote on link : ${text}`,
  'component note': (text) => `[A]\nnote right of A : ${text}`,
  'c4 element': (text) => `!include <C4/C4_Container>\nContainer(a, "${text}", "${text}", "${text}")`,
  'c4 relation': (text) => `!include <C4/C4_Context>\nSystem(a, "A")\nRel(a, a, "${text}", "${text}")`,
  'c4 box': (text) => `!include <C4/C4_Sequence>\nBoundary(b, "${text}", "x")\nSystem(a, "A")\nBoundary_End()`,
  'activity step': (text) => `start\n:${text};`,
  'activity question': (text) => `if (${text}) then (${text})\n:x;\nendif`,
  'activity arrow': (text) => `:x;\n-> ${text};\n:y;`,
  'activity lane': (text) => `|${text}|\n:x;`,
  'activity group': (text) => `partition "${text}" {\n:x;\n}`,
  'activity note': (text) => `:x;\nnote right: ${text}`,
  'old activity step': (text) => `(*) --> "${text}"`,
  'old activity question': (text) => `(*) --> A\nif "${text}" then\n--> B\nendif`,
  'old activity arrow': (text) => `(*) -->[${text}] A`,
  'mind map': (text) => `@startmindmap\n* ${text}\n** ${text}\n@endmindmap`,
  'breakdown': (text) => `@startwbs\n* ${text}\n@endwbs`,
};

// In these places PlantUML itself gives another meaning to the symbols.
const IMPOSSIBLE = [
  { places: /participant|box|name|group|count|old activity (?:step|question)/, text: /"/ },
  { places: /old activity arrow/, text: /\]/ },
  { places: /relation|line/, text: /^> / }, // PlantUML draws an arrow next to the text
  { places: /c4 box/, text: /<S>/ }, // the library writes more after it, so it starts a struck text
  { places: /stereotype/, text: /[<>]|^\(/ },
  { places: /activity lane/, text: /\|/ },
  { places: /title/, text: /^:/ },
  { places: /long participant/, text: /^---$|---\\n|\\n---$/ },
  { places: /block|sequence group/, text: /^#1/ },
  // Mermaid 11 would write a formula here, and its codes do not fit.
  { places: /block/, text: /\$\$/ },
  { places: /member/, text: /^[-+*#~]|^[{:]|^---$/ },
  // It is underlined, except in the names and members of classes and on the lines.
  { places: /^(?!(?:class (?:name|member|relation)|component line|(?:state|activity|old activity) arrow)$)/,
    text: /__a__/ },
];

const OTHER_ACCENT = 'ˋ';
const plain = (text) => text.replaceAll(OTHER_ACCENT, '`').normalize('NFKC').replace(/\s+/g, '');
// Mermaid 11 cuts the long words of a block with a hyphen.
const withoutHyphens = (text) => plain(text).replaceAll('-', '');

/** What a person sees: the text of the drawing, without its style. */
function readDrawing(page, svg) {
  return page.evaluate((content) => {
    const holder = document.createElement('div');
    holder.innerHTML = content;
    holder.querySelectorAll('style, title, desc').forEach((element) => element.remove());
    return holder.textContent;
  }, svg);
}

async function check(page, place, text) {
  const simplify = place === 'sequence block' ? withoutHyphens : plain;
  const [{ mermaid, problem, losses = [] }] = convert(PLACES[place](text));
  if (problem || losses.length > 0) return [];
  const faults = [];
  for (const [version, folder] of Object.entries(VERSIONS)) {
    const drawing = await drawMermaid(page, mermaid, folder);
    const seen = drawing.problem ?? await readDrawing(page, drawing.svg);
    const expected = simplify(text.replace('\\n', '').replaceAll('\\\\', '\\').replace('&#35;', '#'));
    const isThere = !drawing.problem && simplify(seen).includes(expected);
    const shown = JSON.stringify(seen.trim().slice(0, 90));
    if (!isThere) faults.push(`${version}, ${place}: ${text}\n  is drawn as ${shown}`);
  }
  return faults;
}

const { page, close } = await openBrowser();
const faults = [];
let count = 0;
for (const place of Object.keys(PLACES)) {
  const allTexts = TEXTS.flatMap((text) => [text, `one\\n${text}`, `${text}\\ntwo`]);
  for (const text of allTexts) {
    if (IMPOSSIBLE.some((rule) => rule.places.test(place) && rule.text.test(text))) continue;
    faults.push(...await check(page, place, text));
    count += 1;
  }
}
await close();
for (const fault of faults) console.log(fault);
console.log(`${count} texts, ${faults.length} faults`);
if (faults.length > 0) process.exitCode = 1;
