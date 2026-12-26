// Tells the user what is not in the Mermaid text.

import { STYLING } from './common.js';

/** @returns {string[]} one line for each thing that was lost, and one for all the styling together */
export function reportDiagram({ name, problem, losses = [] }) {
  if (problem) return [`${name}: ${problem}`];
  const styling = losses.filter(({ reason }) => reason === STYLING);
  const others = losses.filter(({ reason }) => reason !== STYLING);
  const lines = others.map(({ line, text, reason }) => `${name}:${line}: ${text}\n  ${reason}`);
  if (styling.length > 0) {
    const numbers = styling.map(({ line }) => line).join(', ');
    lines.push(`${name}: colours, fonts and other styling were left out (lines ${numbers})`);
  }
  return lines;
}
