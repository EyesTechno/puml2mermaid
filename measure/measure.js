#!/usr/bin/env node
// Compares what this program writes with what PlantUML draws, for all the files of a folder.
//
//   node measure/measure.js FOLDER [--show 20] [--json result.json] [--c4 FOLDER_OF_THE_C4_LIBRARY]

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { convert } from '../src/convert.js';
import { drawMermaid, drawPlantUml, openBrowser, VERSIONS } from './browser.js';
import { withC4Library } from './c4-library.js';
import { compareLinks, missingWords } from './compare.js';
import { readingKind, readMermaid, readPlantUml } from './read.js';

const FIRST_DIAGRAM = /@start[^]*?@end\w+/;
const TOO_LONG = 40_000;
const WORKERS = 3;

const { values, positionals: [folder] } = parseArgs({
  allowPositionals: true,
  options: { show: { type: 'string', default: '0' }, json: { type: 'string' }, c4: { type: 'string' } },
});

async function measureFile(page, file) {
  const source = readFileSync(file, 'utf8').match(FIRST_DIAGRAM)?.[0];
  if (!source) return { status: 'no diagram' };
  const [{ kind, mermaid, problem, losses }] = convert(source);
  if (problem) return { status: 'not converted', kind, problem };
  const svg = await drawPlantUml(page, withC4Library(source, values.c4));
  if (!svg) return { status: 'PlantUML cannot draw it', kind };
  const drawings = [];
  for (const [version, folder] of Object.entries(VERSIONS)) {
    drawings.push({ version, ...await drawMermaid(page, mermaid, folder) });
  }
  const refused = drawings.filter((drawing) => drawing.problem).map((drawing) => [drawing.version, drawing.problem]);
  if (refused.length > 0) return { status: 'compared', kind, losses, refused };
  const reading = readingKind(kind, svg);
  const expected = await readPlantUml(page, svg, reading);
  const links = compareLinks(expected.links, await readMermaid(page, mermaid, reading));
  return { status: 'compared', kind, losses, refused, links, words: missingWords(expected.words, drawings) };
}

/** A drawing that never ends takes its page with it, so the next file starts with a new one. */
async function measureAll(files) {
  const results = {};
  const waiting = [...files];
  const work = async () => {
    let browser = await openBrowser();
    while (waiting.length > 0) {
      const file = waiting.shift();
      try {
        results[file] = await withLimit(measureFile(browser.page, file));
      } catch (error) {
        results[file] = { status: 'failed', problem: error.message };
        await browser.close();
        browser = await openBrowser();
      }
    }
    await browser.close();
  };
  await Promise.all(Array.from({ length: WORKERS }, work));
  return Object.fromEntries(files.map((file) => [file, results[file]]));
}

function withLimit(promise) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('it took too long')), TOO_LONG);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

function summary(results) {
  const all = Object.values(results);
  const count = (...statuses) => all.filter(({ status }) => statuses.includes(status)).length;
  const compared = all.filter(({ status }) => status === 'compared');
  const accepted = Object.keys(VERSIONS).map((version) => {
    const isAccepted = ({ refused }) => !refused.some(([name]) => name === version);
    return [`accepted by ${version}`, compared.filter(isAccepted).length];
  });
  const measured = compared.filter(({ links }) => links);
  const sum = (amount) => measured.reduce((total, result) => total + amount(result), 0);
  return {
    files: all.length,
    'not converted': count('not converted'),
    'PlantUML cannot draw it': count('PlantUML cannot draw it'),
    'no diagram, or failed': count('no diagram', 'failed'),
    compared: compared.length,
    ...Object.fromEntries(accepted),
    'lines of PlantUML': sum(({ links }) => links.same + links.missing.length),
    'lines that join the same things': sum(({ links }) => links.same),
    'lines that PlantUML does not have': sum(({ links }) => links.extra.length),
    'words of PlantUML': sum(({ words }) => words.count),
    'words that are in both drawings': sum(({ words }) => words.count - words.missing.length),
  };
}

/** What a person should look at: a line that is not the same, or a word that is missing and was not reported. */
function toLookAt([file, { status, problem, refused = [], links, words, losses = [] }]) {
  const reported = losses.map(({ text }) => text.toLowerCase()).join(' ');
  const silent = words?.missing.filter((word) => !reported.includes(word)) ?? [];
  const show = (list) => list.slice(0, 3).map(({ from, to }) => JSON.stringify([from, to])).join(' ');
  return [
    status === 'failed' && problem,
    ...refused.map(([version, reason]) => `${version}: ${reason.slice(0, 200)}`),
    links?.missing.length > 0 && `missing lines: ${show(links.missing)}`,
    links?.extra.length > 0 && `other lines: ${show(links.extra)}`,
    silent.length > 0 && `silent words: ${silent.slice(0, 10).join(', ')}`,
  ].filter(Boolean).map((text) => `${file} ${text}`);
}

const results = await measureAll(readdirSync(folder).sort().map((name) => join(folder, name)));
console.table(summary(results));
console.log(Object.entries(results).flatMap(toLookAt).slice(0, Number(values.show)).join('\n'));
if (values.json) writeFileSync(values.json, JSON.stringify(results, null, 1));
