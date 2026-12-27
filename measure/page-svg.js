// Reads a drawing of PlantUML. It runs in the page of browser.js, because only a browser knows where each shape is.

/** @returns the shapes with their places, the text of each thing by its id, and the ids that each line joins */
export function readSvg(svg) {
  document.body.innerHTML = svg;
  const drawing = { shapes: readShapes(), things: readThings(), joined: readJoined() };
  document.body.innerHTML = '';
  return drawing;
}

function readShapes() {
  return [...document.querySelectorAll('rect,circle,ellipse,polygon,path,line,text')].map((element) => {
    const { x, y, width, height } = element.getBBox();
    const strokeWidth = Number.parseFloat(getComputedStyle(element).strokeWidth);
    const text = element.textContent;
    return { tag: element.tagName, box: { x, y, width, height }, points: readPoints(element), strokeWidth, text };
  });
}

function readPoints(element) {
  const number = (name) => Number(element.getAttribute(name));
  if (element.tagName === 'line') return [1, 2].map((end) => ({ x: number(`x${end}`), y: number(`y${end}`) }));
  if (element.tagName === 'path') {
    const ends = [0, element.getTotalLength()].map((length) => element.getPointAtLength(length));
    return ends.map(({ x, y }) => ({ x, y }));
  }
  const pairs = (element.getAttribute('points') ?? '').trim().split(/\s+/).filter(Boolean);
  return pairs.map((pair) => pair.split(',').map(Number)).map(([x, y]) => ({ x, y }));
}

function readThings() {
  const things = {};
  for (const element of document.querySelectorAll('[data-qualified-name]')) {
    const texts = [...element.querySelectorAll(':scope > text, :scope > a > text')].map((text) => text.textContent);
    const isEnd = /start_entity|end_entity/.test(element.getAttribute('class'));
    const { entityUid, qualifiedName } = element.dataset;
    things[entityUid ?? element.id] = isEnd ? '*' : [qualifiedName, ...texts].join('\n');
  }
  return things;
}

function readJoined() {
  return [...document.querySelectorAll('g.link,g.message')]
    .filter((element) => element.querySelector('polygon,line,path'))
    .map((element) => ({
      from: element.getAttribute('data-entity-1'), to: element.getAttribute('data-entity-2'), ...readEnds(element),
    }));
}

/**
 * The arrow head goes further than its line, and the first corner is its point. It is at the start of the lines that
 * go up or to the left, because PlantUML draws them from their end.
 */
function readEnds(element) {
  const path = element.querySelector('path');
  const head = element.querySelector('polygon');
  if (!path) return {};
  const [start, end] = readPoints(path);
  if (!head) return { start, end };
  const [point] = readPoints(head);
  const isBackwards = distance(start, point) < distance(end, point);
  return { start, end, [isBackwards ? 'start' : 'end']: point, isBackwards };
}

function distance(one, other) {
  return Math.hypot(one.x - other.x, one.y - other.y);
}
