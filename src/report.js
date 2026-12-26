// Tells the user what is not in the Mermaid text.

import { STYLING } from './reader.js';

/** Without these the diagram says less than before. Colours and fonts do not change what it says. */
export function importantLosses({ losses = [] }) {
  return losses.filter(({ reason }) => reason !== STYLING);
}

/** @returns {string[]} one line for each thing that was lost, and one for all the styling together */
export function reportDiagram({ name, problem, losses = [] }) {
  if (problem) return [`${name}: ${problem}`];
  const styling = losses.filter(({ reason }) => reason === STYLING);
  const lines = importantLosses({ losses }).map(({ line, text, reason }) => `${name}:${line}: ${text}\n  ${reason}`);
  if (styling.length > 0) {
    const numbers = [...new Set(styling.map(({ line }) => line))].join(', ');
    lines.push(`${name}: colours, fonts and other styling were left out (lines ${numbers})`);
  }
  return lines;
}
