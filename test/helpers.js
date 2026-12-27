import { convert } from '../src/convert.js';

/** Converts the body of one diagram. */
export function convertBody(...lines) {
  return convert(['@startuml', ...lines, '@enduml'].join('\n'))[0];
}

/** The lines of the Mermaid text without the indent. */
export function mermaidLines(...lines) {
  return convertBody(...lines).mermaid.split('\n').map((line) => line.trim());
}

/** The links of a flowchart as `from label to`, with the text of the steps in the place of their ids. */
export function paths(...lines) {
  const written = mermaidLines(...lines);
  const texts = new Map();
  for (const line of written) {
    const box = line.match(/^(?<id>\w+)[([{]+\/?"(?<text>.*?)"/);
    if (box) texts.set(box.groups.id, box.groups.text.trim() || box.groups.id);
  }
  const links = written.map((line) => line.match(/^(?<from>\w+) (?:-->|-\.->)(?:\|"(?<label>.*)"\|)? (?<to>\w+)$/));
  return links.filter(Boolean).map(({ groups: { from, label, to } }) => {
    return [texts.get(from) ?? from, label, texts.get(to) ?? to].filter(Boolean).join(' > ');
  });
}

export function reasons(...lines) {
  return convertBody(...lines).losses.map(({ reason }) => reason);
}
