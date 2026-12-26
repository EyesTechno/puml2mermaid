import { convert } from '../src/convert.js';

/** Converts the body of one diagram. */
export function convertBody(...lines) {
  return convert(['@startuml', ...lines, '@enduml'].join('\n'))[0];
}

/** The lines of the Mermaid text without the indent. */
export function mermaidLines(...lines) {
  return convertBody(...lines).mermaid.split('\n').map((line) => line.trim());
}

export function reasons(...lines) {
  return convertBody(...lines).losses.map(({ reason }) => reason);
}
