// Chooses the kind of each diagram and converts it.

import { readClass } from './class.js';
import { readFlow } from './flow.js';
import { NOT_UNDERSTOOD, Reader } from './reader.js';
import { readSequence } from './sequence.js';
import { findDiagrams } from './source.js';
import { readState } from './state.js';

// PlantUML does not ask for the kind either: it takes the first one that understands every line, in this order.
const KINDS = [
  { kind: 'sequence', read: readSequence },
  { kind: 'class', read: readClass },
  { kind: 'component', read: readFlow },
  { kind: 'state', read: readState },
];

const ACTIVITY = /^(?:start|stop|:.*[;|<>/\]}]|if\s*\(.*|\(\*\).*|.*(?:-|=)>\s*\(\*\).*|partition\b.*\{|\|[^|]+\|)$/i;
const C4 = /^!include.*C4/i;
const WORTH_IT = 0.5;

/** @returns {{ kind: string, mermaid?: string, losses?: object[], problem?: string }[]} */
export function convert(text) {
  return findDiagrams(text).map(convertDiagram);
}

function convertDiagram({ tag, lines }) {
  if (tag !== 'uml') return { kind: tag, problem: `@start${tag} diagrams are not supported yet` };
  if (lines.some((line) => C4.test(line.text))) return { kind: 'C4', problem: 'C4 diagrams are not supported yet' };
  const results = KINDS.map(({ kind, read }) => attempt(kind, read, lines));
  const best = results.reduce((chosen, result) => (result.unknown < chosen.unknown ? result : chosen));
  if (best.unknown > 0 && lines.some((line) => ACTIVITY.test(line.text))) {
    return { kind: 'activity', problem: 'activity diagrams are not supported yet' };
  }
  if (lines.length === 0 || best.unknown > lines.length * WORTH_IT) {
    return { kind: 'unknown', problem: 'this kind of diagram is not supported yet' };
  }
  return { kind: best.kind, mermaid: best.mermaid, losses: best.losses };
}

function attempt(kind, read, lines) {
  const reader = new Reader(lines);
  const mermaid = read(reader);
  const unknown = reader.losses.filter((loss) => loss.reason === NOT_UNDERSTOOD).length;
  return { kind, mermaid, losses: reader.losses, unknown };
}
