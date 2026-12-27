// Says which two things each line joins, in a drawing of PlantUML and in what Mermaid understood of our text.

import { activityLinks, throughEmpty } from './activity-links.js';
import { isOldActivity, oldActivityLinks } from './old-activity-links.js';
import { treeLinks } from './tree-links.js';

const OLD_ACTIVITY = 'old activity';
const TREES = ['mindmap', 'wbs'];

/** How to read the drawings of this kind, which for activity diagrams depends on their syntax. */
export function readingKind(kind, svg) {
  return kind === 'activity' && isOldActivity(svg) ? OLD_ACTIVITY : kind;
}

/** @returns {Promise<{ words: string[], links: { from: string, to: string }[] }>} */
export async function readPlantUml(page, svg, kind) {
  const { shapes, things, joined } = await page.evaluate(async (content) => {
    const { readSvg } = await import('/page-svg.js');
    return readSvg(content);
  }, svg);
  const words = shapes.filter(({ tag }) => tag === 'text').map(({ text }) => text);
  if (kind === 'activity') return { words, links: activityLinks(shapes) };
  if (kind === OLD_ACTIVITY) {
    const circles = Object.keys(things).filter((id) => things[id] === '*');
    return { words, links: oldActivityLinks(shapes, joined, circles) };
  }
  if (TREES.includes(kind)) return { words, links: treeLinks(shapes) };
  const links = joined.map(({ from, to }) => ({ from: things[from] ?? '', to: things[to] ?? '' }));
  return { words, links: links.filter(({ from, to }) => !isNote(from) && !isNote(to)) };
}

/** PlantUML gives this name to the notes that have none. */
function isNote(name) {
  return /^(?:.*\.)?GMN\d+(?:\n|$)/.test(name);
}

export async function readMermaid(page, text, kind) {
  const { things, joined } = await page.evaluate(async ([diagram, diagramKind]) => {
    const { readDatabase } = await import('/page-database.js');
    return readDatabase(diagram, diagramKind);
  }, [text, kind]);
  const readable = things.map(({ id, label }) => ({ id, text: decode(label) }));
  if (kind === 'activity') return throughEmpty(...activitySteps(readable, joined, /^(?:bar|note|lane|group)_/));
  // In the old syntax PlantUML writes the question on the line, and not in the diamond.
  if (kind === OLD_ACTIVITY) return throughEmpty(...activitySteps(readable, joined, /^(?:bar|note|lane|decision)_/));
  const names = new Map(readable.map((thing) => [thing.id, thing.text]));
  const nameOf = (id) => names.get(id) || id;
  const links = joined.filter(({ from }) => !/^note_\d+$/.test(from));
  return links.map(({ from, to }) => ({ from: nameOf(from), to: nameOf(to) }));
}

/** @param withoutText the ids of the things that have no text in the drawing of PlantUML, or not in the same place */
function activitySteps(things, joined, withoutText) {
  const textOf = ({ id, text }) => {
    if (/^(?:start|stop|end)_\d+$/.test(id)) return '*';
    return withoutText.test(id) ? '' : text.trim();
  };
  const steps = new Map(things.map((thing) => [thing.id, { id: thing.id, text: textOf(thing) }]));
  const links = joined.map(({ from, to }) => ({ from: steps.get(from), to: steps.get(to) }));
  return [[...steps.values()], links.filter(({ from }) => !from.id.startsWith('note_'))];
}

const ENTITIES = { lt: '<', gt: '>', quot: '"' };
const HTML_AND = /&amp;/g;

/** Undoes the codes of our text, which Mermaid keeps in a form of its own until it draws them. */
function decode(label) {
  return String(label ?? '')
    .replace(/ﬂ°°(\d+)¶ß|#(\d+);/g, (_, one, other) => String.fromCharCode(one ?? other))
    .replace(/ﬂ°(\w+)¶ß|#(\w+);/g, (_, one, other) => ENTITIES[one ?? other] ?? '')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(HTML_AND, '&');
}
