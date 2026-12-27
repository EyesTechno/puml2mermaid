// State diagrams.

import { describeBody, hasOtherEnds, hasStyle, NO_END, relationPattern } from './arrow.js';
import { boxStyle } from './colours.js';
import { COMMAND_END, commonRules, heading, HIDE } from './common.js';
import { Loops } from './loops.js';
import { Names } from './names.js';
import { lineNoteRule } from './notes.js';
import { ADDRESS, COLOURS, NO_ADDRESS, NO_MORE_DOTS, STEREOTYPE_TEXT } from './patterns.js';
import { STYLING } from './reader.js';
import { joinLines, NO_TEXT, stackTexts, toMermaidText, toUnderscoredText, unquote } from './text.js';

const PLAIN_NAME = String.raw`[\p{L}\p{N}_.]+${NO_MORE_DOTS}`;
const HISTORY = String.raw`(?:${PLAIN_NAME})?\[H\*?\]`;
const NAME = String.raw`\[\*\]|${HISTORY}|"[^"]+"|${PLAIN_NAME}`;
const DECLARATION = new RegExp(
  String.raw`^state\s+(?<first>"[^"]*"|${PLAIN_NAME})(?:\s+as\s+(?<second>"[^"]*"|${PLAIN_NAME}))?`
  + String.raw`(?:\s*<<(?<stereotype>${STEREOTYPE_TEXT})>>)?${ADDRESS}(?<colours>${COLOURS})`
  + String.raw`\s*(?:(?<open>\{)|:\s*(?<description>.*))?$`,
  'iu',
);
const START_OR_END = '[*]';
const MERMAID_STEREOTYPES = ['choice', 'fork', 'join'];

class StateDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.states = new Map();
    this.loops = new Loops(reader);
    this.open = [];
    // What is outside all the states. Each line is a text, or a state in the place where it was first declared.
    this.lines = [];
    this.lastState = null;
    this.lastArrow = null;
  }

  write(content) {
    const inside = this.open.at(-1)?.lines ?? this.lines;
    inside.push(content);
  }

  /** The state with this name, which is created on its first use. */
  find(name) {
    const known = this.states.get(name);
    if (known) return known;
    const state = {
      id: this.names.idFor(name), label: name, special: '', wasOpened: false, isPlaced: false,
      descriptions: [], lines: [], arrows: [],
    };
    this.states.set(name, state);
    if (state.id !== name) this.place(state);
    return state;
  }

  // Mermaid refuses a state with others inside that is declared twice, so each one is written only once.
  place(state) {
    if (!state.isPlaced) this.write(state);
    state.isPlaced = true;
  }

  declare(groups, line) {
    const { first, second, stereotype, open, description } = groups;
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const name = unquote(isLabelFirst ? second : first);
    const label = second === undefined ? name : unquote(isLabelFirst ? first : second);
    const state = this.find(name);
    this.lastState = state;

    this.place(state);
    // As in PlantUML, the last label is the good one, but only `state "Other" as A {` changes that of `state A {`.
    if (open ? second !== undefined : !state.wasOpened) state.label = label;
    if (open) this.openState(state);
    if (stereotype) this.setKind(state, stereotype.trim().toLowerCase(), line);
    this.decorate(state, groups, line);
    if (description) this.describe(state, description, line);
  }

  // Mermaid 11 would paint only the inside of a state with others, and not what is behind its name.
  decorate(state, { colours, address, open }, line) {
    if (address) this.reader.lose(line, NO_ADDRESS);
    if (open && colours) this.reader.lose(line, STYLING);
    else state.style = boxStyle(colours, line, this.reader) || state.style;
  }

  openState(state) {
    state.wasOpened = true;
    this.open.push(state);
    this.reader.checkDepth(this.open);
  }

  setKind(state, stereotype, line) {
    if (MERMAID_STEREOTYPES.includes(stereotype)) state.special = stereotype;
    else this.reader.lose(line, `Mermaid has no <<${stereotype}>>, so it is a normal state`);
  }

  // Without a label of its own, Mermaid would draw the description in the place of the name.
  describe(state, description, line) {
    this.place(state);
    state.descriptions.push({ text: toMermaidText(description), line });
  }

  end(name, line) {
    if (name === START_OR_END) return START_OR_END;
    if (/\[H\*?\]$/.test(name)) this.reader.lose(line, 'Mermaid has no history, so it is a normal state');
    this.lastState = this.find(unquote(name));
    return this.lastState.id;
  }

  relate(groups, line) {
    const { from, left, body, right, to, label } = groups;
    const isReversed = Boolean(left) && !right;
    const start = this.end(isReversed ? to : from, line);
    const end = this.end(isReversed ? from : to, line);
    this.lastArrow = null;
    const { isDotted, isHidden } = describeBody(body);
    if (isHidden) return;
    this.loops.add(start, end, line);
    if (isDotted || hasStyle(groups)) this.reader.lose(line, STYLING);
    if (hasOtherEnds(groups)) this.reader.lose(line, NO_END);
    const text = label ? toUnderscoredText(label) : '';
    const arrow = text ? `${start} --> ${end} : ${text}` : `${start} --> ${end}`;
    // Mermaid 11 fails if a state has an arrow of its own inside, so it goes after the state.
    const around = this.open.find((state) => state.id === start || state.id === end);
    const place = around?.arrows ?? this.open.at(-1)?.lines ?? this.lines;
    place.push(arrow);
    this.lastArrow = { place, index: place.length - 1, text };
  }

  /** The note goes in the text of the last arrow. */
  addToLine(note) {
    if (!this.lastArrow) return false;
    const { place, index, text } = this.lastArrow;
    const arrow = place[index];
    const start = text ? arrow.slice(0, -text.length) : `${arrow} : `;
    this.lastArrow.text = stackTexts(text, note);
    place[index] = start + this.lastArrow.text;
    return true;
  }

  note(side, name, text) {
    const state = name ? this.find(unquote(name)) : this.lastState;
    // Mermaid only places notes at the sides.
    const place = side.toLowerCase() === 'left' ? 'left' : 'right';
    if (state) this.write(`note ${place} of ${state.id} : ${text}`);
  }

  close(line) {
    if (!this.open.pop()) this.reader.lose(line, 'there is nothing to close');
  }

  separateRegions(line) {
    if (this.open.length > 0) this.write('--');
    else this.reader.lose(line, 'Mermaid only separates regions inside a state');
  }

  toMermaid(settings) {
    const direction = settings.direction ? [`  direction ${settings.direction}`] : [];
    const content = this.render(this.lines, '  ');
    return [...heading('stateDiagram-v2', settings.title), ...direction, ...content, ...this.styles()].join('\n');
  }

  render(lines, indent) {
    return lines.flatMap((line) => {
      return typeof line === 'string' ? [`${indent}${line}`] : this.renderState(line, indent);
    });
  }

  // Mermaid 11 cannot draw a state that says it has others inside and has none.
  renderState(state, indent) {
    const { lines, arrows } = state;
    const content = lines.length > 0 ? this.renderGroup(state, indent) : this.render(stateLines(state), indent);
    return [...content, ...this.render(arrows, indent)];
  }

  renderGroup(state, indent) {
    for (const { line } of state.descriptions) {
      this.reader.lose(line, 'Mermaid has no description for a state with others inside');
    }
    return [`${indent}${declaration(state)} {`, ...this.render(state.lines, `${indent}  `), `${indent}}`];
  }

  styles() {
    const painted = [...this.states.values()].filter(({ style, lines }) => style && lines.length === 0);
    return painted.flatMap(({ id, style }, index) => [
      `  classDef colour${index + 1} ${style}`, `  class ${id} colour${index + 1}`,
    ]);
  }
}

/** A state with nothing inside. PlantUML does not draw the texts of a fork, a join or a choice either. */
function stateLines(state) {
  const { id, special, descriptions } = state;
  if (special) return [`state ${id} <<${special}>>`];
  return [declaration(state), ...descriptions.map(({ text }) => `${id} : ${text}`)];
}

// The label is always there, because Mermaid 13 reads `state A` and the next line as one long name.
function declaration({ id, label }) {
  return `state "${toMermaidText(label) || NO_TEXT}" as ${id}`;
}

const NOTE_PLACE = String.raw`^note\s+(?<side>left|right|top|bottom)(?:\s+of\s+(?<who>${NAME}))?(?<colours>${COLOURS})`;

function noteRules(diagram) {
  const skipNote = (_, line, reader) => {
    reader.lose(line, 'Mermaid needs a state for each note');
    if (!/[:"]/.test(line.text)) reader.takeUntil(/^end ?note$/i);
  };
  return [
    lineNoteRule((text) => diagram.addToLine(text)),
    {
      pattern: new RegExp(String.raw`${NOTE_PLACE}(?:\s*:\s*(?<text>.*))?$`, 'iu'),
      read: ({ side, who, colours, text }, line, reader) => {
        if (colours) reader.lose(line, STYLING);
        const note = text === undefined ? joinLines(reader.takeUntil(/^end ?note$/i)) : toMermaidText(text);
        diagram.note(side, who, note);
      },
    },
    { pattern: new RegExp(`^note${COMMAND_END}`, 'i'), read: skipNote },
  ];
}

export function readState(reader) {
  const settings = {};
  const diagram = new StateDiagram(reader);
  reader.apply([
    ...commonRules(settings),
    ...noteRules(diagram),
    { pattern: HIDE, read: (_, line) => reader.lose(line, STYLING) },
    { pattern: DECLARATION, read: (groups, line) => diagram.declare(groups, line) },
    { pattern: /^\}$/, read: (_, line) => diagram.close(line) },
    { pattern: /^(?:--+|\|\|+)$/, read: (_, line) => diagram.separateRegions(line) },
    { pattern: relationPattern(NAME), read: (groups, line) => diagram.relate(groups, line) },
    {
      pattern: new RegExp(String.raw`^(?<name>"[^"]+"|${PLAIN_NAME})\s*:\s*(?<text>.+)$`, 'u'),
      read: ({ name, text }, line) => diagram.describe(diagram.find(unquote(name)), text, line),
    },
  ]);
  return diagram.toMermaid(settings);
}
