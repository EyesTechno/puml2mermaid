// Finds out what is under what in the drawing of a mind map or a work breakdown. PlantUML does not write it in its
// SVG, so it is worked out from the lines: in a mind map each curve goes from a box to one of those under it, and in
// a work breakdown the lines that touch start under a box, and end over or beside those under it.

import { joinLines } from './activity-links.js';

const NEAR = 8;

/** @param shapes the elements of the SVG, from `readSvg` @returns {{ from: string, to: string }[]} */
export function treeLinks(shapes) {
  const nodes = findNodes(shapes.filter((shape) => !isBackground(shape, shapes)));
  const curves = shapes.filter(({ tag }) => tag === 'path');
  const links = curves.map(({ points }) => points.map((point) => nearest(nodes, point)));
  const lines = shapes.filter(({ tag }) => tag === 'line');
  for (const path of joinLines(lines)) {
    const points = path.flatMap((line) => line.points);
    const parent = nodes.find((node) => points.some((point) => isUnder(point, node)));
    const children = new Set(points.map((point) => nearest(nodes, point)));
    children.delete(parent);
    links.push(...[...children].map((child) => [parent, child]));
  }
  return links.filter(([from, to]) => from && to).map(([from, to]) => ({ from: textOf(from), to: textOf(to) }));
}

const textOf = ({ texts }) => texts.join('\n');

/** A coloured background is a box with all the others inside. */
function isBackground(shape, shapes) {
  const boxes = shapes.filter(({ tag }) => tag === 'rect');
  return boxes.length > 1 && boxes.every(({ box }) => distance(centre(box), shape.box) === 0);
}

/** A box with its texts, or a text without a box, which can have several pieces and several lines. */
function findNodes(shapes) {
  const nodes = [];
  for (const { tag, box, text } of shapes) {
    const last = nodes.at(-1);
    if (tag === 'rect') {
      nodes.push({ box, texts: [] });
    } else if (tag === 'text' && last && distance(centre(box), last.box) === 0) {
      last.texts.push(text);
    } else if (tag === 'text' && last?.isPlain && isNextTo(last.box, box)) {
      last.texts.push(text);
      last.box = around(last.box, box);
    } else if (tag === 'text') {
      nodes.push({ box, texts: [text], isPlain: true });
    }
  }
  return nodes;
}

/** If the second text goes on in the same line as the first, or in the line under it. */
function isNextTo(one, other) {
  const down = other.y - one.y - one.height;
  const across = other.x - one.x - one.width;
  const isSameLine = Math.abs(across) < 5 && down < 0;
  return isSameLine || (Math.abs(other.x - one.x) < 1 && Math.abs(down) < 5);
}

function around(one, other) {
  const x = Math.min(one.x, other.x);
  const y = Math.min(one.y, other.y);
  const right = Math.max(one.x + one.width, other.x + other.width);
  const bottom = Math.max(one.y + one.height, other.y + other.height);
  return { x, y, width: right - x, height: bottom - y };
}

const centre = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });

function distance({ x, y }, box) {
  const across = Math.max(box.x - x, 0, x - box.x - box.width);
  const down = Math.max(box.y - y, 0, y - box.y - box.height);
  return Math.hypot(across, down);
}

function nearest(nodes, point) {
  const byDistance = nodes.map((node) => ({ node, away: distance(point, node.box) }));
  const [first] = byDistance.sort((one, other) => one.away - other.away);
  return first?.away < NEAR ? first.node : undefined;
}

function isUnder({ x, y }, { box }) {
  const bottom = box.y + box.height;
  return x > box.x + 1 && x < box.x + box.width - 1 && Math.abs(y - bottom) < 1;
}
