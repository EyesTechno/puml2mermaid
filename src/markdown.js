// Replaces the PlantUML blocks of a Markdown text with Mermaid blocks. The rest of the text does not change.

import { convert } from './convert.js';
import { importantLosses } from './report.js';

// A block can be inside a quote or a list, as in `> ```puml` or `- ```puml`.
const FENCE = /^(?<prefix>(?:[ \t>]|[-*+][ \t]|\d+[.)][ \t])*)(?<fence>`{3,}|~{3,})[ \t]*(?<info>[^`]*)$/;
const COMMENT = /^[ \t]*'|\/'/m;
const PLANTUML = /^(?:plantuml|puml)\b/i;
const DIAGRAM = /^[ \t]*@start\w+[^]*?^[ \t]*@end\w+.*$/gm;

/**
 * @param acceptLosses replaces also the blocks that lose something important
 * @param readInclude as in convert()
 * @returns {{ text: string, blocks: object[] }}
 *   each block has its line, isReplaced, hasComments, and its diagrams or a problem
 */
export function convertMarkdown(text, { acceptLosses = false, readInclude } = {}) {
  const byteOrderMark = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const lines = text.slice(byteOrderMark.length).split('\n');
  const written = [];
  const blocks = [];
  let next = 0;
  for (const found of findBlocks(lines)) {
    const block = convertBlock(found, { acceptLosses, readInclude });
    blocks.push(block);
    if (!block.isReplaced) continue;
    written.push(...lines.slice(next, found.start), ...mermaidBlocks(found, block.diagrams));
    next = found.end + 1;
  }
  return { text: byteOrderMark + [...written, ...lines.slice(next)].join('\n'), blocks };
}

/** All the fences are followed, because an example inside a longer block is not a diagram. */
function findBlocks(lines) {
  const blocks = [];
  let open = null;
  for (const [index, line] of lines.entries()) {
    const match = line.replace(/\r$/, '').match(FENCE)?.groups;
    if (!match) continue;
    if (!open) {
      open = { ...match, start: index };
    } else if (closes(match, open)) {
      if (isPlantUml(open)) blocks.push(readBlock(open, lines, index));
      open = null;
    }
  }
  if (open && isPlantUml(open)) blocks.push({ ...open, problem: 'this block has no end' });
  return blocks;
}

function closes({ fence, info }, open) {
  return info.trim() === '' && fence[0] === open.fence[0] && fence.length >= open.fence.length;
}

function isPlantUml({ info }) {
  return PLANTUML.test(info);
}

function readBlock(open, lines, end) {
  const inside = lines.slice(open.start + 1, end);
  return {
    ...open,
    end,
    body: inside.map((line) => withoutPrefix(line, open.prefix.length)).join('\n'),
    isInOneQuote: inside.every((line) => /^\s*>/.test(line)),
    lineBreak: lines[open.start].endsWith('\r') ? '\r' : '',
  };
}

/** Takes away the indent or the quote marks, and never a letter of the diagram. */
function withoutPrefix(line, length) {
  const prefix = line.match(/^[ \t>]*/)[0];
  return line.slice(Math.min(prefix.length, length));
}

function convertBlock(found, { acceptLosses, readInclude }) {
  const line = found.start + 1;
  const problem = found.problem ?? problemOf(found);
  if (problem) return { line, isReplaced: false, diagrams: [], problem };
  const diagrams = convert(found.body, { readInclude }).map((diagram) => moveLosses(diagram, line));
  const isComplete = diagrams.every(({ mermaid }) => mermaid);
  const isWhole = diagrams.every((diagram) => importantLosses(diagram).length === 0);
  const hasComments = COMMENT.test(found.body);
  return { line, isReplaced: isComplete && (isWhole || acceptLosses), hasComments, diagrams };
}

/** What would disappear from the document without being part of any diagram. */
function problemOf({ prefix, info, body, isInOneQuote }) {
  if (prefix.includes('>') && !isInOneQuote) return 'the quote ends before the block';
  const options = info.trim().replace(PLANTUML, '');
  if (options !== '') return 'the first line of the block has options, which Mermaid does not read';
  const outside = body.replace(DIAGRAM, '');
  if (outside !== body && outside.trim() !== '') return 'the block has text outside of the diagram';
  return undefined;
}

/** The losses say their line in the block, and the user needs the one in the document. */
function moveLosses(diagram, line) {
  if (!diagram.losses) return diagram;
  return { ...diagram, losses: diagram.losses.map((loss) => ({ ...loss, line: loss.line + line })) };
}

function mermaidBlocks({ prefix, fence, lineBreak }, diagrams) {
  // A list has its mark only in the first line.
  const indent = prefix.replace(/[^>\s]/g, ' ');
  const lines = diagrams.flatMap(({ mermaid }, index) => {
    const separator = index > 0 ? [''] : [];
    return [...separator, `${fence}mermaid`, ...mermaid.split('\n'), fence];
  });
  return lines.map((line, index) => `${index === 0 ? prefix : indent}${line}`.trimEnd() + lineBreak);
}
