// Component, deployment and use case diagrams. Mermaid has none of them, so they become flowcharts.

import { describeBody, relationPattern, relationText } from './arrow.js';
import { commonRules, heading } from './common.js';
import { Names } from './names.js';
import { noteRules } from './notes.js';
import { COLOURS, STEREOTYPE } from './patterns.js';
import { joinLines, toMermaidText, unquote } from './text.js';

// The brackets that draw each thing in a flowchart. The rest are rectangles.
const SHAPES = {
  actor: ['((', '))'], person: ['((', '))'], usecase: ['([', '])'], interface: ['((', '))'], circle: ['((', '))'],
  database: ['[(', ')]'], storage: ['[(', ')]'], queue: ['[[', ']]'], collections: ['[[', ']]'], stack: ['[[', ']]'],
  cloud: ['(', ')'], card: ['(', ')'], hexagon: ['{{', '}}'],
};
const RECTANGLE = ['[', ']'];
const OTHER_KINDS = [
  'action', 'agent', 'artifact', 'boundary', 'component', 'control', 'entity', 'file', 'folder', 'frame', 'label',
  'node', 'package', 'port', 'portin', 'portout', 'process', 'rectangle',
];
const KIND = [...Object.keys(SHAPES), ...OTHER_KINDS].sort((one, other) => other.length - one.length).join('|');

const PLAIN_NAME = String.raw`[\p{L}\p{N}_][\p{L}\p{N}_.$/]*(?:-[\p{L}\p{N}_]+)*`;
const COMPONENT = String.raw`\[[^\]*][^\]]*\]`;
const USE_CASE = String.raw`\((?!\))[^()]*(?:\([^()]*\)[^()]*)*\)`;
const ACTOR = ':[^:]+:';
const INTERFACE = String.raw`\(\)\s*(?:"[^"]+"|${PLAIN_NAME})`;
const SHORT_FORM = `${INTERFACE}|${COMPONENT}|${USE_CASE}|${ACTOR}`;
const NAME = `${SHORT_FORM}|"[^"]+"|${PLAIN_NAME}`;

const STEREOTYPES = String.raw`(?<stereotypes>(?:\s*${STEREOTYPE})*)(?:\s*\$\w+)*(?:\s*\[\[.*?\]\])?`;
const ENDING = String.raw`${STEREOTYPES}${COLOURS}\s*(?<open>\{(?<empty>\s*\})?|\[(?<long>[^\]]*)\]?)?$`;
const DECLARATION = new RegExp(
  String.raw`^(?<kind>${KIND})/?\s+(?<first>${NAME})(?<early>(?:\s*${STEREOTYPE})*)`
  + String.raw`(?:\s+as\s+(?<second>${NAME}))?${ENDING}`,
  'iu',
);
const SHORT_DECLARATION = new RegExp(
  String.raw`^(?<first>${SHORT_FORM}|"[^"]+")(?:\s+as\s+(?<second>${NAME}))?${ENDING}`, 'iu');
const ALIAS_DECLARATION = new RegExp(
  String.raw`^(?<second>${PLAIN_NAME})\s+as\s+(?<first>${SHORT_FORM})${ENDING}`, 'iu');
const NAMELESS_CONTAINER = new RegExp(String.raw`^(?<kind>${KIND})${ENDING}`, 'iu');

class FlowDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.things = new Map();
    this.root = { children: [] };
    this.scopes = [this.root];
    this.links = [];
    this.last = null;
    this.noteCount = 0;
  }

  add(key, kind, label) {
    const thing = { id: this.names.idFor(key), kind, label, children: [], isContainer: false };
    this.things.set(key, thing);
    this.scopes.at(-1).children.push(thing);
    return thing;
  }

  /** The thing with this name, which is created on its first use. */
  find(written) {
    const { kind, name } = readName(written);
    return this.things.get(name) ?? this.add(name, kind, toMermaidText(name));
  }

  declare({ kind, first, second, early = '', stereotypes = '', open, empty, long }, line) {
    // Both `"Long name" as X` and `X as "Long name"` are valid.
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const written = readName(isLabelFirst ? second : first);
    const label = second === undefined ? written : readName(isLabelFirst ? first : second);
    const thing = this.things.get(written.name) ?? this.add(written.name, written.kind, '');
    thing.kind = kind?.toLowerCase() ?? (label.kind || written.kind);
    thing.label = [toMermaidText(label.name), ...stereotypeTexts(early + stereotypes)].join('<br/>');
    this.last = thing;
    if (long !== undefined) thing.label = this.readLongLabel(long, line);
    else if (open && !empty) this.openContainer(thing);
  }

  readLongLabel(start, line) {
    if (line.text.endsWith(']')) return toMermaidText(start);
    const lines = this.reader.takeUntil(/\]$/);
    const lastText = this.reader.lines[this.reader.position - 1]?.text.replace(/\]$/, '') ?? '';
    return joinLines([{ text: start }, ...lines, { text: lastText }]);
  }

  openContainer(thing) {
    thing.isContainer = true;
    this.scopes.push(thing);
  }

  openNameless({ kind, open }, line) {
    if (!open?.startsWith('{')) {
      this.reader.lose(line, 'not understood');
      return;
    }
    this.openContainer(this.add(`${kind} ${line.number}`, kind.toLowerCase(), toMermaidText(kind)));
  }

  close(line) {
    if (this.scopes.length > 1) this.scopes.pop();
    else this.reader.lose(line, 'there is nothing to close');
  }

  relate(groups) {
    const { from, fromCount, left = '', body, right = '', toCount, to } = groups;
    const start = this.find(from);
    const end = this.find(to);
    const { isDotted, isThick, isHidden } = describeBody(body);
    if (isHidden) return;
    const texts = [fromCount, relationText(groups), toCount].filter(Boolean).map(toMermaidText);
    // A flowchart cannot have an arrow only at the start, so the line is written from the other side.
    const isReversed = isHead(left) && !isHead(right);
    const hasStart = isHead(left) && isHead(right);
    const hasEnd = isHead(left) || isHead(right);
    this.links.push({
      from: isReversed ? end : start,
      to: isReversed ? start : end,
      line: linkLine({ isDotted, isThick, hasStart, hasEnd }),
      label: texts.join(' '),
    });
  }

  addNote({ name, text, about }) {
    const target = about ? this.find(about) : about === null && this.last;
    this.noteCount += 1;
    const note = this.add(name ?? `note ${this.noteCount}`, 'note', text);
    if (target) this.links.push({ from: note, to: target, line: '-.-', label: '' });
  }

  toMermaid(settings) {
    const type = `flowchart ${settings.direction ?? 'TB'}`;
    const lines = [...heading(type, settings.title), ...this.root.children.flatMap((thing) => thingLines(thing, 1))];
    for (const { from, to, line, label } of this.links) {
      const text = label ? `|"${label}"|` : '';
      lines.push(`  ${from.id} ${line}${text} ${to.id}`);
    }
    return lines.join('\n');
  }
}

/** `[Shop]`, `(Buy)`, `:User:` and `() Api` say with their brackets what they are. */
function readName(written) {
  if (written.startsWith('()')) return { kind: 'interface', name: unquote(written.slice(2).trim()) };
  if (written.startsWith('[')) return { kind: 'component', name: written.slice(1, -1).trim() };
  if (written.startsWith('(')) return { kind: 'usecase', name: written.slice(1, -1).trim() };
  if (written.startsWith(':')) return { kind: 'actor', name: written.slice(1, -1).trim() };
  return { kind: '', name: unquote(written) };
}

function stereotypeTexts(stereotypes) {
  return [...stereotypes.matchAll(/<<(.*?)>>/g)].map((match) => `«${toMermaidText(match[1])}»`);
}

function thingLines(thing, depth) {
  const indent = '  '.repeat(depth);
  if (thing.isContainer && thing.children.length > 0) {
    const inside = thing.children.flatMap((child) => thingLines(child, depth + 1));
    return [`${indent}subgraph ${thing.id}["${thing.label}"]`, ...inside, `${indent}end`];
  }
  const [start, end] = SHAPES[thing.kind] ?? RECTANGLE;
  return [`${indent}${thing.id}${start}"${thing.label || ' '}"${end}`];
}

function isHead(end) {
  return /[<>*^#+]|^o$|^x$/.test(end);
}

function linkLine({ isDotted, isThick, hasStart, hasEnd }) {
  const start = hasStart ? '<' : '';
  if (isDotted) return hasEnd ? `${start}-.->` : '-.-';
  if (isThick) return hasEnd ? `${start}==>` : '===';
  return hasEnd ? `${start}-->` : '---';
}

export function readFlow(reader) {
  const settings = {};
  const diagram = new FlowDiagram(reader);
  const declare = (groups, line) => diagram.declare(groups, line);
  reader.apply([
    ...commonRules(settings),
    ...noteRules({ name: NAME, addNote: (note) => diagram.addNote(note) }),
    { pattern: /^(?:hide|show|remove|restore)\b/i, read: (_, line) => reader.lose(line, 'nothing is hidden') },
    { pattern: DECLARATION, read: declare },
    { pattern: SHORT_DECLARATION, read: declare },
    { pattern: ALIAS_DECLARATION, read: declare },
    { pattern: /^together\s*\{$/i, read: () => diagram.scopes.push(diagram.scopes.at(-1)) },
    { pattern: NAMELESS_CONTAINER, read: (groups, line) => diagram.openNameless(groups, line) },
    { pattern: /^\}$/, read: (_, line) => diagram.close(line) },
    { pattern: relationPattern(NAME), read: (groups) => diagram.relate(groups) },
  ]);
  return diagram.toMermaid(settings);
}
