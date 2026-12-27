// Finds out which step comes after which one in the drawing of an activity diagram. PlantUML does not write it in
// its SVG, so it is worked out from the lines: those that touch are one path, and an arrow says where it ends.

const NEAR = 0.6;
const LANE_BORDER = 1.5;

/** @param shapes the elements of the SVG, from `readShapes` @returns {{ from: string, to: string }[]} */
export function activityLinks(shapes) {
  const steps = findSteps(shapes);
  const heads = shapes.filter(isHead).map(({ points }) => points[1]);
  const lines = shapes.filter((shape) => shape.tag === 'line' && !isLaneBorder(shape));
  const links = [];
  for (const path of joinLines(lines)) {
    const starts = new Set();
    const ends = new Set();
    for (const point of path.flatMap(({ points }) => points)) {
      const step = steps.find(({ box }) => isOnBorder(point, box));
      if (step) (heads.some((head) => isSame(head, point)) ? ends : starts).add(step);
    }
    for (const from of starts) for (const to of ends) links.push({ from, to });
  }
  return throughEmpty(steps, links);
}

export function findSteps(shapes) {
  const boxes = shapes.filter((shape) => isStep(shape));
  const steps = boxes.map(({ tag, box }) => ({ tag, box, texts: [] }));
  for (const { box, text } of shapes.filter(({ tag }) => tag === 'text')) {
    const around = steps.filter((step) => contains(step.box, box));
    around.sort((one, other) => area(one.box) - area(other.box));
    around[0]?.texts.push(text);
  }
  return steps.map(({ tag, box, texts }) => {
    const isRound = tag === 'circle' || tag === 'ellipse';
    return { box, text: texts.join(' ') || (isRound ? '*' : '') };
  });
}

function isStep({ tag, strokeWidth, points, box }) {
  if (tag === 'circle' || tag === 'ellipse') return box.width > 12;
  if (tag === 'polygon') return !isHead({ tag, points });
  return (tag === 'rect' || tag === 'path') && strokeWidth <= 1;
}

function isLaneBorder({ strokeWidth, points: [start, end] }) {
  return strokeWidth === LANE_BORDER && start.x === end.x;
}

/** An arrow head is a small polygon of four corners with its point in the second one. */
function isHead({ tag, points }) {
  if (tag !== 'polygon' || points.length > 5) return false;
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  const [short, long] = width < height ? [width, height] : [height, width];
  return Math.abs(short - 8) < 0.1 && Math.abs(long - 10) < 0.1;
}

export function joinLines(lines) {
  const left = new Set(lines);
  const paths = [];
  for (const line of lines) {
    if (!left.delete(line)) continue;
    const path = [line];
    for (const current of path) {
      for (const other of left) {
        if (!touches(current, other)) continue;
        left.delete(other);
        path.push(other);
      }
    }
    paths.push(path);
  }
  return paths;
}

function touches(one, other) {
  return one.points.some((point) => isOnLine(point, other)) || other.points.some((point) => isOnLine(point, one));
}

// The line of a split is thicker, and the others start at its side and not in its middle.
function isOnLine(point, { strokeWidth, points: [start, end] }) {
  const slack = strokeWidth > 1 ? strokeWidth + 0.05 : 0.05;
  return isBetween(point.x, start.x, end.x, slack) && isBetween(point.y, start.y, end.y, slack);
}

function isBetween(value, one, other, slack) {
  return value > Math.min(one, other) - slack && value < Math.max(one, other) + slack;
}

const isSame = (one, other) => Math.abs(one.x - other.x) < NEAR && Math.abs(one.y - other.y) < NEAR;
const area = ({ width, height }) => width * height;

function contains(outer, inner) {
  const x = inner.x + inner.width / 2;
  const y = inner.y + inner.height / 2;
  return x > outer.x && x < outer.x + outer.width && y > outer.y && y < outer.y + outer.height;
}

function isOnBorder({ x, y }, box) {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const isInWidth = x > box.x - NEAR && x < right + NEAR;
  const isInHeight = y > box.y - NEAR && y < bottom + NEAR;
  const isAtSide = Math.abs(x - box.x) < NEAR || Math.abs(x - right) < NEAR;
  const isAtTopOrBottom = Math.abs(y - box.y) < NEAR || Math.abs(y - bottom) < NEAR;
  return isInWidth && isInHeight && (isAtSide || isAtTopOrBottom);
}

/** PlantUML and Mermaid put diamonds and bars without text in other places, so the links go through them. */
export function throughEmpty(steps, links) {
  const next = new Map(steps.map((step) => [step, []]));
  for (const { from, to } of links) next.get(from)?.push(to);
  const reach = (step, seen) => next.get(step).flatMap((to) => {
    if (to.text || seen.has(to)) return seen.has(to) ? [] : [to];
    return reach(to, new Set([...seen, to]));
  });
  return steps.filter(({ text }) => text).flatMap((from) => {
    return [...new Set(reach(from, new Set()))].map((to) => ({ from: from.text, to: to.text }));
  });
}
