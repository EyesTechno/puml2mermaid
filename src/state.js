// State diagrams.

import { describeBody, relationPattern } from './arrow.js';
import { commonRules, heading, STYLING } from './common.js';
import { Names } from './names.js';
import { COLOURS, STEREOTYPE_TEXT } from './patterns.js';
import { joinLines, toMermaidText, unquote } from './text.js';

const PLAIN_NAME = String.raw`[\p{L}\p{N}_.]+`;
const HISTORY = String.raw`(?:${PLAIN_NAME})?\[H\*?\]`;
const NAME = String.raw`\[\*\]|${HISTORY}|"[^"]+"|${PLAIN_NAME}`;
const DECLARATION = new RegExp(
  String.raw`^state\s+(?<first>"[^"]*"|${PLAIN_NAME})(?:\s+as\s+(?<second>"[^"]*"|${PLAIN_NAME}))?`
  + String.raw`(?:\s*<<(?<stereotype>${STEREOTYPE_TEXT})>>)?(?:\s*\[\[.*\]\])?${COLOURS}`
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
    this.open = [];
    this.lines = [];
    this.lastState = null;
  }

  write(text) {
    this.lines.push(`${'  '.repeat(this.open.length + 1)}${text}`);
  }

  create(name) {
    return { id: this.names.idFor(name), hasContent: false, hasLabel: false, arrows: [] };
  }

  /** The state with this name, which is declared on its first use. */
  find(name) {
    const known = this.states.get(name);
    if (known) return known;
    const state = this.create(name);
    this.states.set(name, state);
    if (state.id !== name) {
      state.hasLabel = true;
      this.write(declaration(name, state));
    }
    return state;
  }

  declare({ first, second, stereotype, open, description }, line) {
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const name = unquote(isLabelFirst ? second : first);
    const label = second === undefined ? name : unquote(isLabelFirst ? first : second);
    const isNew = !this.states.has(name);
    const state = this.states.get(name) ?? this.create(name);
    this.states.set(name, state);
    this.lastState = state;

    const start = declaration(label, state);
    if (open) this.openState(state, start);
    else if (stereotype) this.writeSpecial(state, stereotype.trim().toLowerCase(), line);
    else if (isNew || second !== undefined) this.write(start);
    state.hasLabel ||= !stereotype;
    if (description) this.describe(name, state, description, line);
  }

  openState(state, start) {
    state.hasContent = true;
    this.write(`${start} {`);
    this.open.push(state);
  }

  writeSpecial(state, stereotype, line) {
    if (MERMAID_STEREOTYPES.includes(stereotype)) {
      this.write(`state ${state.id} <<${stereotype}>>`);
      return;
    }
    this.write(declaration(state.id, state));
    this.reader.lose(line, `Mermaid has no <<${stereotype}>>, so it is a normal state`);
  }

  describe(name, state, description, line) {
    if (state.hasContent) this.reader.lose(line, 'Mermaid has no description for a state with others inside');
    else this.writeDescription(name, state, description);
  }

  // Without a label of its own, Mermaid would draw the description in the place of the name.
  writeDescription(name, state, description) {
    if (!state.hasLabel) this.write(declaration(name, state));
    state.hasLabel = true;
    this.write(`${state.id} : ${toMermaidText(description)}`);
  }

  end(name, line) {
    if (name === START_OR_END) return START_OR_END;
    if (/\[H\*?\]$/.test(name)) this.reader.lose(line, 'Mermaid has no history, so it is a normal state');
    this.lastState = this.find(unquote(name));
    return this.lastState.id;
  }

  relate({ from, left, body, right, to, label }, line) {
    const isReversed = Boolean(left) && !right;
    const start = this.end(isReversed ? to : from, line);
    const end = this.end(isReversed ? from : to, line);
    if (describeBody(body).isHidden) return;
    const text = label ? toMermaidText(label) : '';
    const arrow = text ? `${start} --> ${end} : ${text}` : `${start} --> ${end}`;
    // Mermaid 11 fails if a state has an arrow of its own inside, so it waits until the state is closed.
    const around = this.open.find((state) => state.id === start || state.id === end);
    if (around) around.arrows.push(arrow);
    else this.write(arrow);
  }

  note(side, name, text) {
    const state = name ? this.find(unquote(name)) : this.lastState;
    // Mermaid only places notes at the sides.
    const place = side.toLowerCase() === 'left' ? 'left' : 'right';
    if (state) this.write(`note ${place} of ${state.id} : ${text}`);
  }

  close(line) {
    const closed = this.open.pop();
    if (!closed) {
      this.reader.lose(line, 'there is nothing to close');
      return;
    }
    if (this.lines.at(-1).endsWith('{')) {
      // Mermaid 11 cannot draw a state that says it has others inside and has none.
      this.lines.push(this.lines.pop().replace(/ \{$/, ''));
    } else {
      this.write('}');
    }
    for (const arrow of closed.arrows) this.write(arrow);
    closed.arrows = [];
  }

  separateRegions(line) {
    if (this.open.length > 0) this.write('--');
    else this.reader.lose(line, 'Mermaid only separates regions inside a state');
  }

  toMermaid(settings) {
    while (this.open.length > 0) this.close();
    const direction = settings.direction ? [`  direction ${settings.direction}`] : [];
    return [...heading('stateDiagram-v2', settings.title), ...direction, ...this.lines].join('\n');
  }
}

// The label is always there, because Mermaid 13 reads `state A` and the next line as one long name.
function declaration(label, { id }) {
  return `state "${toMermaidText(label)}" as ${id}`;
}

const NOTE_PLACE = String.raw`^note\s+(?<side>left|right|top|bottom)(?:\s+of\s+(?<who>${NAME}))?${COLOURS}`;

function noteRules(diagram) {
  const skipNote = (_, line, reader) => {
    reader.lose(line, 'Mermaid needs a state for each note');
    if (!/[:"]/.test(line.text)) reader.takeUntil(/^end ?note$/i);
  };
  return [
    { pattern: new RegExp(String.raw`${NOTE_PLACE}\s*:\s*(?<text>.*)$`, 'iu'),
      read: ({ side, who, text }) => diagram.note(side, who, toMermaidText(text)) },
    { pattern: new RegExp(String.raw`${NOTE_PLACE}$`, 'iu'),
      read: ({ side, who }, line, reader) => diagram.note(side, who, joinLines(reader.takeUntil(/^end ?note$/i))) },
    { pattern: /^note\b/i, read: skipNote },
  ];
}

export function readState(reader) {
  const settings = {};
  const diagram = new StateDiagram(reader);
  reader.apply([
    ...commonRules(settings),
    ...noteRules(diagram),
    { pattern: /^hide\b/i, read: (_, line) => reader.lose(line, STYLING) },
    { pattern: DECLARATION, read: (groups, line) => diagram.declare(groups, line) },
    { pattern: /^\}$/, read: (_, line) => diagram.close(line) },
    { pattern: /^(?:--+|\|\|+)$/, read: (_, line) => diagram.separateRegions(line) },
    { pattern: relationPattern(NAME), read: (groups, line) => diagram.relate(groups, line) },
    {
      pattern: new RegExp(String.raw`^(?<name>"[^"]+"|${PLAIN_NAME})\s*:\s*(?<text>.+)$`, 'u'),
      read: ({ name, text }, line) => diagram.describe(unquote(name), diagram.find(unquote(name)), text, line),
    },
  ]);
  return diagram.toMermaid(settings);
}
