// Says which two things each line joins, in a drawing of PlantUML and in what Mermaid understood of our text.

import { activityLinks, throughEmpty } from './activity-links.js';

/** @returns {Promise<{ words: string[], links: { from: string, to: string }[] }>} */
export async function readPlantUml(page, svg, kind) {
  const { shapes, things, joined } = await page.evaluate(readSvg, svg);
  const words = shapes.filter(({ tag }) => tag === 'text').map(({ text }) => text);
  if (kind === 'activity') return { words, links: activityLinks(shapes) };
  const links = joined.map(({ from, to }) => ({ from: things[from] ?? '', to: things[to] ?? '' }));
  return { words, links: links.filter(({ from, to }) => !isNote(from) && !isNote(to)) };
}

/** PlantUML gives this name to the notes that have none. */
function isNote(name) {
  return /^(?:.*\.)?GMN\d+(?:\n|$)/.test(name);
}

/** Runs in the page. */
function readSvg(svg) {
  document.body.innerHTML = svg;
  const number = (element, name) => Number(element.getAttribute(name));
  const readPoints = (element) => {
    if (element.tagName === 'line') {
      return [1, 2].map((end) => ({ x: number(element, `x${end}`), y: number(element, `y${end}`) }));
    }
    const pairs = (element.getAttribute('points') ?? '').trim().split(/\s+/).filter(Boolean);
    return pairs.map((pair) => pair.split(',').map(Number)).map(([x, y]) => ({ x, y }));
  };
  const elements = [...document.querySelectorAll('rect,circle,ellipse,polygon,path,line,text')];
  const shapes = elements.map((element) => {
    const { x, y, width, height } = element.getBBox();
    const strokeWidth = Number.parseFloat(getComputedStyle(element).strokeWidth);
    const text = element.textContent;
    return { tag: element.tagName, box: { x, y, width, height }, points: readPoints(element), strokeWidth, text };
  });
  const things = {};
  for (const element of document.querySelectorAll('[data-qualified-name]')) {
    const texts = [...element.querySelectorAll(':scope > text, :scope > a > text')].map((text) => text.textContent);
    const isEnd = /start_entity|end_entity/.test(element.getAttribute('class'));
    const { entityUid, qualifiedName } = element.dataset;
    things[entityUid ?? element.id] = isEnd ? '*' : [qualifiedName, ...texts].join('\n');
  }
  const joined = [...document.querySelectorAll('g.link,g.message')]
    .filter((element) => element.querySelector('polygon,line,path'))
    .map((element) => ({ from: element.getAttribute('data-entity-1'), to: element.getAttribute('data-entity-2') }));
  document.body.innerHTML = '';
  return { shapes, things, joined };
}

export async function readMermaid(page, text, kind) {
  const { things, joined } = await page.evaluate(readDatabase, [text, kind]);
  const readable = things.map(({ id, label }) => ({ id, text: decode(label) }));
  if (kind === 'activity') return throughEmpty(...activitySteps(readable, joined));
  const names = new Map(readable.map((thing) => [thing.id, thing.text]));
  const nameOf = (id) => (/_start\d*$|_end\d*$|^\[\*\]$/.test(id) ? '*' : names.get(id) || id);
  const links = joined.filter(({ from }) => !/^note_\d+$/.test(from));
  return links.map(({ from, to }) => ({ from: nameOf(from), to: nameOf(to) }));
}

function activitySteps(things, joined) {
  const textOf = ({ id, text }) => {
    if (/^(?:start|stop|end)_\d+$/.test(id)) return '*';
    return /^(?:bar|note|lane|group)_\d+$/.test(id) ? '' : text.trim();
  };
  const steps = new Map(things.map((thing) => [thing.id, { id: thing.id, text: textOf(thing) }]));
  const links = joined.map(({ from, to }) => ({ from: steps.get(from), to: steps.get(to) }));
  return [[...steps.values()], links.filter(({ from }) => !from.id.startsWith('note_'))];
}

/** Runs in the page. Mermaid 11 gives the lists that Mermaid 13 keeps for itself. */
async function readDatabase([text, kind]) {
  const { default: mermaid } = await import('/old/node_modules/mermaid/dist/mermaid.esm.min.mjs');
  const { db } = await mermaid.mermaidAPI.getDiagramFromText(text);
  const list = (items) => (items instanceof Map ? [...items.values()] : Object.values(items));
  if (kind === 'sequence') {
    const messages = db.getMessages().filter(({ from, to, message, type }) => from && to && message && type !== 2);
    return {
      things: list(db.getActors()).map(({ name, description }) => ({ id: name, label: description })),
      joined: messages.map(({ from, to }) => ({ from, to })),
    };
  }
  if (kind === 'class') {
    return {
      things: list(db.getClasses()).map(({ id, label }) => ({ id, label })),
      joined: db.getRelations().map(({ id1, id2 }) => ({ from: id1, to: id2 })),
    };
  }
  if (kind === 'state') {
    db.extract(db.getRootDocV2());
    const { nodes, edges } = db.getData();
    const isNote = ({ id, classes }) => /note/i.test(`${id}${classes}`);
    return {
      things: nodes.map(({ id, label }) => ({ id, label: [label].flat().join(' ') })),
      joined: edges.filter((edge) => !isNote(edge)).map(({ start, end }) => ({ from: start, to: end })),
    };
  }
  return {
    things: [
      ...list(db.getVertices()).map(({ id, text: label }) => ({ id, label })),
      ...db.getSubGraphs().map(({ id, title }) => ({ id, label: title })),
    ],
    joined: db.getEdges().map(({ start, end }) => ({ from: start, to: end })),
  };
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
