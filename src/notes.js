// The notes of class, component, deployment and use case diagrams, which are all written the same way.

import { COLOURS } from './patterns.js';
import { joinLines, toMermaidText } from './text.js';

const NOTE_END = /^end ?note$/i;

/**
 * @param name the pattern of a name in this kind of diagram
 * @param addNote receives the name of the note, if it has one, its text and the name of what it is about.
 *   That name is null when the note is about the last thing before it.
 */
export function noteRules({ name, addNote }) {
  const place = String.raw`^note\s+(?:left|right|top|bottom)(?:\s+of\s+(?<who>${name}))?${COLOURS}`;
  const alias = String.raw`as\s+(?<alias>[\p{L}\p{N}_.]+)${COLOURS}`;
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
      pattern: new RegExp(String.raw`${place}\s*:\s*(?<text>.*)$`, 'iu'),
      read: ({ who, text }) => addNote({ text: toMermaidText(text), about: who ?? null }),
    },
    {
      pattern: new RegExp(`${place}$`, 'iu'),
      read: ({ who }, line, reader) => addNote({ text: takeText(reader), about: who ?? null }),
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
