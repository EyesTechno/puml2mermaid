// The notes of class, component, deployment and use case diagrams, which are all written the same way.

import { COLOURS, STEREOTYPE } from './patterns.js';
import { joinLines, toMermaidText } from './text.js';

const NOTE_END = /^end ?note$/i;

/**
 * @param name the pattern of a name in this kind of diagram
 * @param addNote receives the name of the note, if it has one, its text and the name of what it is about.
 *   That name is null when the note is about the last thing before it, and undefined when it is about nothing.
 */
export function noteRules({ name, addNote }) {
  const side = '(?:left|right|top|bottom)';
  const start = String.raw`^(?:(?<floating>floating)\s+note(?:\s+${side})?|note\s+${side})`;
  const place = String.raw`${start}(?:\s+of\s+(?<who>${name}))?${COLOURS}(?:\s*${STEREOTYPE})?`;
  const alias = String.raw`as\s+(?<alias>[\p{L}\p{N}_.]+)${COLOURS}`;
  const subject = ({ floating, who }) => (floating ? undefined : who ?? null);
  const takeText = (reader) => joinLines(reader.takeUntil(NOTE_END));
  return [
    {
      pattern: /^note\s+(?:\w+\s+)?on\s+link\b(?<rest>.*)$/i,
      read: ({ rest }, line, reader) => {
        reader.lose(line, 'Mermaid has no notes on lines');
        if (!rest.includes(':')) reader.takeUntil(NOTE_END);
      },
    },
    {
      pattern: new RegExp(String.raw`${place}\s*:(?!:)\s*(?<text>.*)$`, 'iu'),
      read: (groups) => addNote({ text: toMermaidText(groups.text), about: subject(groups) }),
    },
    {
      pattern: new RegExp(`${place}$`, 'iu'),
      read: (groups, line, reader) => addNote({ text: takeText(reader), about: subject(groups) }),
    },
    {
      pattern: new RegExp(String.raw`^note\s+"(?<text>.*)"\s+${alias}$`, 'iu'),
      read: ({ text, alias: noteName }) => addNote({ name: noteName, text: toMermaidText(text) }),
    },
    {
      pattern: new RegExp(String.raw`^note\s+${alias}$`, 'iu'),
      read: ({ alias: noteName }, line, reader) => addNote({ name: noteName, text: takeText(reader) }),
    },
  ];
}
