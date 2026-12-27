// Finds out which step comes after which one in the drawing of an activity diagram with the old syntax. PlantUML says
// there which two things each line joins, but not the texts of the steps. They are those of the box where it ends.

import { findSteps, throughEmpty } from './activity-links.js';

const NEAR = 2;

/** If PlantUML drew an activity diagram with the lines of the old syntax. The others have no names for them. */
export function isOldActivity(svg) {
  return svg.includes('class="link"');
}

/**
 * @param shapes the elements of the SVG @param joined the lines, with the id and the point of each of their ends
 * @param circles the ids of the start and the end
 */
export function oldActivityLinks(shapes, joined, circles) {
  // The curves are paths, and the text of a line can be inside the box around its curve.
  const boxes = findSteps(shapes.filter(({ tag }) => tag !== 'path')).filter(({ text }) => text && text !== '*');
  const steps = new Map(circles.map((id) => [id, { text: '*' }]));
  for (const { from, to, start, end } of joined) {
    for (const [id, point] of [[from, start], [to, end]]) {
      if (!steps.get(id)?.text) steps.set(id, { text: boxes.find(({ box }) => isNear(point, box))?.text ?? '' });
    }
  }
  const links = joined.map(({ from, to, isBackwards }) => {
    const [first, second] = isBackwards ? [to, from] : [from, to];
    return { from: steps.get(first), to: steps.get(second) };
  });
  return throughEmpty([...steps.values()], links);
}

function isNear({ x, y }, box) {
  const outside = Math.max(box.x - x, x - box.x - box.width, box.y - y, y - box.y - box.height);
  return Math.abs(outside) < NEAR;
}
