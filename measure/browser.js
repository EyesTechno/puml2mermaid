// A browser page that can draw with PlantUML and with both versions of Mermaid. Nothing goes to the network.

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname } from 'node:path';

const HERE = new URL('./', import.meta.url);
const { chromium } = createRequire(new URL('new/', HERE))('playwright-core');
const PAGE = '<!doctype html><meta charset="utf-8">'
  + '<script src="/new/node_modules/@plantuml/core/viz-global.js"></script><body></body>';
// PlantUML draws its errors too, as green text.
const COLOUR_OF_ERRORS = '#33FF02';
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript' };

/** The folder of each version of Mermaid. */
export const VERSIONS = { 'Mermaid 13': 'new', 'Mermaid 11': 'old' };

export async function openBrowser() {
  const server = createServer(answer).listen(0, '127.0.0.1');
  // In GitHub Actions there is a Chrome already. In other places Playwright has its own.
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const close = async () => {
    await browser.close();
    server.close();
  };
  return { page, close };
}

function answer(request, response) {
  if (request.url === '/') {
    response.setHeader('content-type', 'text/html');
    response.end(PAGE);
    return;
  }
  try {
    const path = decodeURI(request.url.slice(1));
    const content = readFileSync(new URL(path, HERE));
    response.setHeader('content-type', TYPES[extname(path)] ?? 'text/plain');
    response.end(content);
  } catch {
    response.statusCode = 404;
    response.end();
  }
}

/** @returns the SVG text of a PlantUML diagram, or null if PlantUML cannot draw it */
export async function drawPlantUml(page, text) {
  const svg = await page.evaluate(async (lines) => {
    const { renderToString } = await import('/new/node_modules/@plantuml/core/plantuml.js');
    return new Promise((resolve) => renderToString(lines, resolve, () => resolve(''), { maxSvgSize: 0 }));
  }, text.split(/\r?\n/));
  return svg.startsWith('<') && !svg.includes(COLOUR_OF_ERRORS) ? svg : null;
}

/** @returns {{ svg: string } | { problem: string }} */
export function drawMermaid(page, text, folder) {
  return page.evaluate(async ([diagram, from]) => {
    const { default: mermaid } = await import(`/${from}/node_modules/mermaid/dist/mermaid.esm.min.mjs`);
    mermaid.initialize({ startOnLoad: false, maxTextSize: 1e6, maxEdges: 5000 });
    try {
      window.drawings = (window.drawings ?? 0) + 1;
      return await mermaid.render(`drawing${window.drawings}`, diagram);
    } catch (error) {
      return { problem: String(error.message ?? error) };
    }
  }, [text, folder]);
}
