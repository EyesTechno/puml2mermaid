#!/usr/bin/env node
// Puts the drawings of PlantUML, Mermaid 13 and Mermaid 11 next to each other in a picture, to look at them.
//
//   node measure/draw.js diagram.puml picture.png [FOLDER_OF_THE_C4_LIBRARY]

import { readFileSync } from 'node:fs';
import { convert } from '../src/convert.js';
import { drawMermaid, drawPlantUml, openBrowser, VERSIONS } from './browser.js';
import { withC4Library } from './c4-library.js';

const FIRST_DIAGRAM = /@start[^]*?@end\w+/;

const [file, picture, c4Folder] = process.argv.slice(2);
const source = readFileSync(file, 'utf8').match(FIRST_DIAGRAM)[0];
const [{ mermaid, problem }] = convert(source);
if (problem) throw new Error(problem);

const { page, close } = await openBrowser();
const drawings = [await drawPlantUml(page, withC4Library(source, c4Folder)) ?? 'PlantUML cannot draw it'];
for (const folder of Object.values(VERSIONS)) {
  const drawing = await drawMermaid(page, mermaid, folder);
  drawings.push(drawing.svg ?? drawing.problem);
}
await page.evaluate((contents) => {
  const cells = contents.map((content) => `<div style="flex: 1; min-width: 0">${content}</div>`);
  document.body.innerHTML = `<div style="display: flex; gap: 20px; align-items: start">${cells.join('')}</div>`;
  for (const svg of document.querySelectorAll('svg')) svg.style.maxWidth = '100%';
}, drawings);
await page.screenshot({ path: picture, fullPage: true });
await close();
