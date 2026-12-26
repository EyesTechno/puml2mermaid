// Sequence diagrams.

import { commonRules, heading, STYLING } from './common.js';
import { Names } from './names.js';
import { STEREOTYPE, STEREOTYPE_TEXT } from './patterns.js';
import { joinLines, toBlockText, toMermaidText, unquote } from './text.js';

const NAME = String.raw`"[^"]+"|[\p{L}\p{N}_.@$/]+(?:-[\p{L}\p{N}_]+)*`;
const LEFT_HEAD = String.raw`(?:[ox](?=[-<\\/]))?(?:<<|<|\\\\|\\|//|/)?`;
const RIGHT_HEAD = String.raw`(?:>>|>|\\\\|\\|//|/)?(?:[ox](?=[\s"\]]))?`;
const LINE = String.raw`(?:\[#[^\]]*\])?-+(?:\[[^\]]*\]-*)?`;
const MARK = String.raw`\+\+|--|\*\*|!!`;
const COLOUR = String.raw`#[\w#\\/|-]+`;

const MESSAGE = new RegExp(
  String.raw`^(?:&\s*)?(?:\{\w+\}\s*)?(?<from>${NAME}|\[|\?)?`
  + String.raw`\s*(?<left>${LEFT_HEAD})(?<line>${LINE})(?<right>${RIGHT_HEAD})`
  + String.raw`\s*(?<to>${NAME}|\]|\?)?(?:\s+as\s+(?<alias>${NAME}))?`
  + String.raw`\s*(?<marks>(?:(?:${MARK})\s*)*)(?:${COLOUR})?\s*(?::\s*(?<text>.*))?$`,
  'u',
);

const KINDS = 'participant|actor|boundary|control|entity|database|collections|queue';
const PARTICIPANT = new RegExp(
  String.raw`^(?<create>create\s+)?(?:(?<kind>${KINDS})\s+)?(?<first>${NAME})(?:\s+as\s+(?<second>${NAME}))?`
  + String.raw`(?:\s*<<(?<stereotype>${STEREOTYPE_TEXT})>>)?(?:\s+order\s+(?<order>-?\d+))?(?:\s*${COLOUR})?$`,
  'iu',
);

// The name of the participant for arrows such as `[-> A`. No real name can have a line break.
const OUTSIDE = 'outside\n';
const NO_TEXT = '#32;';
const GREY = 'rgba(128, 128, 128, 0.1)';

// How the parts of a block are separated. The other blocks have only one part.
const SEPARATORS = { alt: 'else', par: 'and', critical: 'option' };

class SequenceDiagram {
  constructor(reader) {
    this.reader = reader;
    this.names = new Names();
    this.participants = new Map();
    this.boxes = [];
    this.openBox = null;
    this.body = [];
    this.blocks = [];
    this.active = [];
    this.lastMessage = null;
    this.activatesAlone = false;
  }

  participant(name) {
    const key = unquote(name);
    if (!this.participants.has(key)) {
      const participant = { id: this.names.idFor(key), label: toMermaidText(key), kind: 'participant', order: 0 };
      this.participants.set(key, participant);
      if (this.openBox) this.openBox.members.push(participant);
    }
    return this.participants.get(key);
  }

  declare({ create, kind, first, second, stereotype, order }, line) {
    // Both `"Long name" as X` and `X as "Long name"` are valid.
    const isLabelFirst = second !== undefined && !second.startsWith('"');
    const participant = this.participant(isLabelFirst ? second : first);
    if (second !== undefined) participant.label = toMermaidText(unquote(isLabelFirst ? first : second));
    if (stereotype) participant.label = `«${toMermaidText(stereotype)}»<br/>${participant.label}`;
    if (kind?.toLowerCase() === 'actor') participant.kind = 'actor';
    if (order !== undefined) participant.order = Number(order);
    if (create) this.reader.lose(line, 'it is drawn at the top, not where it is created');
    return participant;
  }

  write(text) {
    this.body.push({ text, depth: this.blocks.length });
  }

  /** A note that covers the whole diagram. Its ends are known when all the participants are. */
  writeAcross(text) {
    this.body.push({ across: text, depth: this.blocks.length });
  }

  end(name, side) {
    if (name !== undefined && !/^[[\]?]$/.test(name)) return this.participant(name);
    if (!this.participants.has(OUTSIDE)) {
      const outside = this.participant(OUTSIDE);
      outside.label = 'outside';
      outside.order = side === 'left' ? -Infinity : Infinity;
    }
    return this.participant(OUTSIDE);
  }

  message(groups, line) {
    const isReversed = /[<\\/]/.test(groups.left) && !/[>\\/]/.test(groups.right);
    const left = this.end(groups.from, 'left');
    const right = groups.alias
      ? this.declare({ first: groups.to, second: groups.alias }, line)
      : this.end(groups.to, 'right');
    const [from, to] = isReversed ? [right, left] : [left, right];
    const text = groups.text ? toMermaidText(groups.text) : '';
    this.write(`${from.id}${mermaidArrow(groups)}${to.id}: ${text || NO_TEXT}`);
    this.lastMessage = { from, to };
    this.applyMarks(groups.marks, from, to, line);
  }

  applyMarks(marks, from, to, line) {
    for (const mark of marks.match(/\+\+|--|\*\*|!!/g) ?? []) {
      if (mark === '++') this.activate(to, from);
      if (mark === '--') this.deactivate(from, line);
      if (mark === '**') this.reader.lose(line, 'it is drawn at the top, not where it is created');
      if (mark === '!!') this.reader.lose(line, 'the end of a participant is not drawn');
    }
    if (this.activatesAlone && !marks.includes('++')) this.activate(to, from);
  }

  activate(participant, caller) {
    this.active.push({ participant, caller });
    this.write(`activate ${participant.id}`);
  }

  // Mermaid refuses to deactivate what is not active; PlantUML does not mind.
  deactivate(participant, line) {
    const index = this.active.findLastIndex((entry) => entry.participant === participant);
    if (index === -1) {
      this.reader.lose(line, 'it was not active');
      return;
    }
    this.active.splice(index, 1);
    this.write(`deactivate ${participant.id}`);
  }

  returnToCaller(text, line) {
    const last = this.active.at(-1);
    const wasCalled = Boolean(last?.caller);
    if (!wasCalled && !this.lastMessage) {
      this.reader.lose(line, 'there is no message to return from');
      return;
    }
    const from = wasCalled ? last.participant : this.lastMessage.to;
    const to = wasCalled ? last.caller : this.lastMessage.from;
    this.write(`${from.id}-->>${to.id}: ${toMermaidText(text) || NO_TEXT}`);
    this.lastMessage = { from, to };
    if (wasCalled) this.deactivate(from, line);
  }

  openBlock(kind, written) {
    const text = toBlockText(written);
    const type = kind.toLowerCase();
    const isGroup = type === 'group' || type === 'partition';
    const opening = { text: isGroup ? `rect ${GREY}` : `${type} ${text}`.trimEnd(), depth: this.blocks.length };
    this.body.push(opening);
    this.blocks.push({ type, opening, text });
    if (isGroup) this.writeAcross(toMermaidText(written) || 'group');
  }

  nextPart(text, line) {
    const block = this.blocks.at(-1);
    if (!block) {
      this.reader.lose(line, 'it is outside a block');
      return;
    }
    if (!SEPARATORS[block.type]) this.turnIntoAlt(block, line);
    this.body.push({ text: `${SEPARATORS[block.type]} ${text}`.trimEnd(), depth: this.blocks.length - 1 });
  }

  turnIntoAlt(block, line) {
    this.reader.lose(line, `Mermaid has no "else" in "${block.type}", so the block became "alt"`);
    block.opening.text = `alt ${block.type} ${block.text}`.trimEnd();
    block.type = 'alt';
  }

  closeBlock(line) {
    if (!this.blocks.pop()) this.reader.lose(line, 'there is no block to end');
    else this.write('end');
  }

  note({ side, who }, text) {
    const participants = who ? who.split(',').map((name) => this.participant(name.trim())) : [];
    const place = side.toLowerCase();
    if (place === 'across') {
      this.writeAcross(text);
      return;
    }
    if (place === 'over' && participants.length > 0) {
      this.write(`Note over ${ends(participants)}: ${text}`);
      return;
    }
    const target = participants[0] ?? this.endOfLastMessage(place);
    if (target) this.write(`Note ${place} of ${target.id}: ${text}`);
    else this.writeAcross(text);
  }

  endOfLastMessage(place) {
    if (!this.lastMessage) return undefined;
    const { from, to } = this.lastMessage;
    const known = this.sorted();
    const isFromFirst = known.indexOf(from) <= known.indexOf(to);
    return isFromFirst === (place === 'left') ? from : to;
  }

  sorted() {
    return [...this.participants.values()].sort((one, other) => compareOrder(one.order, other.order));
  }

  toMermaid(settings) {
    while (this.blocks.length > 0) this.closeBlock();
    const participants = this.sorted();
    const lines = [...heading('sequenceDiagram', settings.title), ...this.declarations(participants)];
    for (const { text, across, depth } of this.body) {
      if (across !== undefined && participants.length === 0) continue;
      const content = across === undefined ? text : `Note over ${ends(participants)}: ${across}`;
      lines.push(`${'  '.repeat(depth + 1)}${content}`);
    }
    return lines.join('\n');
  }

  declarations(participants) {
    const lines = [];
    const written = new Set();
    for (const participant of participants) {
      if (written.has(participant)) continue;
      const box = this.boxes.find(({ members }) => members.includes(participant));
      if (!box) {
        lines.push(`  ${declaration(participant)}`);
        continue;
      }
      const members = participants.filter((candidate) => box.members.includes(candidate));
      lines.push(`  box transparent ${box.title}`.trimEnd());
      for (const member of members) {
        lines.push(`    ${declaration(member)}`);
        written.add(member);
      }
      lines.push('  end');
    }
    return lines;
  }
}

// Subtracting would give NaN for two equal infinities.
function compareOrder(one, other) {
  if (one === other) return 0;
  return one < other ? -1 : 1;
}

function declaration({ id, label, kind }) {
  return label === id ? `${kind} ${id}` : `${kind} ${id} as ${label}`;
}

function ends(participants) {
  const first = participants[0].id;
  const last = participants.at(-1).id;
  return first === last ? first : `${first},${last}`;
}

function mermaidArrow({ left, line, right }) {
  const isDotted = line.replace(/\[.*?\]/g, '').length > 1;
  const dashes = isDotted ? '--' : '-';
  const heads = left + right;
  if (/x/.test(heads)) return `${dashes}x`;
  if (/[<\\/]/.test(left) && /[>\\/]/.test(right)) return `<<${dashes}>>`;
  if (/>>|<<|\\\\|\/\//.test(heads)) return `${dashes})`;
  return /[<>\\/]/.test(heads) ? `${dashes}>>` : `${dashes}>`;
}

const NOTE_PLACE = String.raw`(?<side>left|right|over|across)(?:\s+of)?`;
const NOTE_WHO = String.raw`(?:\s+(?<who>(?:${NAME})(?:\s*,\s*(?:${NAME}))*))?`;
const NOTE_START = String.raw`^(?:/\s*)?[hr]?note\s+${NOTE_PLACE}${NOTE_WHO}(?:\s*${STEREOTYPE})?(?:\s*${COLOUR})?`;
const NOTE_LINE = new RegExp(String.raw`${NOTE_START}\s*:\s*(?<text>.*)$`, 'iu');
const NOTE_BLOCK = new RegExp(`${NOTE_START}$`, 'iu');

function noteRules(diagram) {
  return [
    { pattern: NOTE_LINE, read: (groups) => diagram.note(groups, toMermaidText(groups.text)) },
    {
      pattern: NOTE_BLOCK,
      read: (groups, line, reader) => diagram.note(groups, joinLines(reader.takeUntil(/^end ?[hr]?note$/i))),
    },
    { pattern: /^==+\s*(?<text>.*?)\s*=*$/, read: ({ text }) => diagram.writeAcross(toMermaidText(text)) },
    { pattern: /^\.\.\.+(?:(?<text>.*?)\.\.\.+)?$/, read: ({ text }) => diagram.writeAcross(delayText(text)) },
    { pattern: /^\|\|+\d*\|+$/, read: () => {} },
    {
      pattern: /^ref\s+over\s+(?<who>[^:]+?)\s*:\s*(?<text>.*)$/i,
      read: ({ who, text }) => diagram.note({ side: 'over', who }, `ref#58; ${toMermaidText(text)}`),
    },
    {
      pattern: /^ref\s+over\s+(?<who>[^:]+)$/i,
      read: ({ who }, line, reader) => {
        const text = joinLines(reader.takeUntil(/^end ?ref$/i));
        diagram.note({ side: 'over', who }, `ref#58; ${text}`);
      },
    },
  ];
}

function delayText(text) {
  return toMermaidText(text ?? '') || '...';
}

function blockRules(diagram) {
  return [
    {
      pattern: /^(?<kind>alt|opt|loop|par|break|critical|group|partition)(?:\s*#\w+)*(?:\s+(?<text>.*))?$/i,
      read: ({ kind, text }) => diagram.openBlock(kind, text ?? ''),
    },
    {
      pattern: /^(?:else|also)(?:\s*#\w+)?(?:\s+(?<text>.*))?$/i,
      read: ({ text }, line) => diagram.nextPart(toBlockText(text ?? ''), line),
    },
    {
      pattern: /^box(?:\s+(?<title>"[^"]*"|[^#]*?))?(?:\s*#\w+)?$/i,
      read: ({ title }) => {
        diagram.openBox = { title: toMermaidText(unquote(title ?? '')), members: [] };
        diagram.boxes.push(diagram.openBox);
      },
    },
    { pattern: /^end ?box$/i, read: () => { diagram.openBox = null; } },
    { pattern: /^end(?:\s+(?:alt|opt|loop|par|break|critical|group))?$/i, read: (_, line) => diagram.closeBlock(line) },
  ];
}

function activationRules(diagram) {
  const target = `(?<name>${NAME})`;
  return [
    {
      pattern: new RegExp(String.raw`^activate\s+${target}(?:\s*${COLOUR})*$`, 'iu'),
      read: ({ name }) => diagram.activate(diagram.participant(name), diagram.lastMessage?.from),
    },
    {
      pattern: new RegExp(String.raw`^deactivate\s+${target}$`, 'iu'),
      read: ({ name }, line) => diagram.deactivate(diagram.participant(name), line),
    },
    { pattern: /^deactivate$/i, read: (_, line) => diagram.deactivate(diagram.active.at(-1)?.participant, line) },
    {
      pattern: new RegExp(String.raw`^destroy\s+${target}$`, 'iu'),
      read: (_, line, reader) => reader.lose(line, 'the end of a participant is not drawn'),
    },
    { pattern: /^return(?:\s+(?<text>.*))?$/i, read: ({ text }, line) => diagram.returnToCaller(text ?? '', line) },
    { pattern: /^autoactivate\s+(?<value>on|off)$/i,
      read: ({ value }) => { diagram.activatesAlone = value.toLowerCase() === 'on'; } },
  ];
}

function numberRules(diagram) {
  return [
    { pattern: /^autonumber(?<numbers>(?:\s+\d+){0,2})$/i,
      read: ({ numbers }) => diagram.write(`autonumber${numbers}`) },
    { pattern: /^autonumber\s+stop$/i, read: () => diagram.write('autonumber off') },
    { pattern: /^autonumber\s+resume\b.*$/i, read: () => diagram.write('autonumber') },
    {
      pattern: /^autonumber\b/i,
      read: (_, line, reader) => {
        diagram.write('autonumber');
        reader.lose(line, 'Mermaid cannot format the numbers');
      },
    },
  ];
}

export function readSequence(reader) {
  const settings = {};
  const diagram = new SequenceDiagram(reader);
  reader.apply([
    ...commonRules(settings),
    ...noteRules(diagram),
    ...blockRules(diagram),
    ...activationRules(diagram),
    ...numberRules(diagram),
    { pattern: /^(newpage|hide|show)\b/i, read: (_, line) => reader.lose(line, STYLING) },
    { pattern: MESSAGE, read: (groups, line) => diagram.message(groups, line) },
    // Without a keyword a lone name is not a participant, but a statement that we do not know.
    {
      pattern: new RegExp(String.raw`^(?:create|${KINDS})\s`, 'i'),
      read: (_, line) => declareParticipant(diagram, line),
    },
  ]);
  return diagram.toMermaid(settings);
}

function declareParticipant(diagram, line) {
  const match = line.text.match(PARTICIPANT);
  if (match) diagram.declare(match.groups, line);
  else diagram.reader.lose(line, 'not understood');
}
