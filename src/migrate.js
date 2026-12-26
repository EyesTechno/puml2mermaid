// Converts the files of a repository. Each file gives a plan, so that the user can see it before anything is written.

import { existsSync } from 'node:fs';
import { convert } from './convert.js';
import { findFiles, isFolder, isMarkdown, readText } from './files.js';
import { convertMarkdown } from './markdown.js';
import { reportDiagram } from './report.js';

const HAS_DIAGRAM = /^\s*@start\w+/m;

/**
 * @returns {{ writes: { file: string, text: string }[], done: string[], left: string[], losses: string[] }[]}
 *   for each file, what to write, and what to tell the user about what changes, what does not, and what is lost
 */
export function planFiles(paths, options) {
  const files = paths.flatMap((path) => (isFolder(path) ? findFiles(path) : [path]));
  const targets = new Set();
  return [...new Set(files)].map((file) => {
    try {
      return isMarkdown(file) ? planMarkdown(file, options) : planPlantUml(file, targets);
    } catch (error) {
      return { ...emptyPlan(), left: [`${file}: ${error.message}`], isUnreadable: true };
    }
  });
}

function emptyPlan() {
  return { writes: [], done: [], left: [], losses: [] };
}

function planMarkdown(file, options) {
  const plan = emptyPlan();
  const before = readText(file);
  const { text, blocks } = convertMarkdown(before, options);
  for (const { line, isReplaced, hasComments, diagrams, problem } of blocks) {
    const place = `${file}:${line}`;
    const kinds = diagrams.map(({ kind }) => kind).join(', ');
    if (isReplaced) plan.done.push(`${place}: ${kinds}${hasComments ? ', without its comments' : ''}`);
    else plan.left.push(`${place}: ${problem ?? reasonToKeep(diagrams)}`);
    plan.losses.push(...diagrams.filter(({ losses }) => losses).flatMap((diagram) => report(diagram, file)));
  }
  if (text !== before) plan.writes.push({ file, text });
  return plan;
}

function reasonToKeep(diagrams) {
  return diagrams.find(({ problem }) => problem)?.problem ?? 'it would lose what is listed below';
}

function report(diagram, name) {
  return reportDiagram({ ...diagram, name });
}

/** The PlantUML file stays, and each of its diagrams goes to a file of its own next to it. */
function planPlantUml(file, targets) {
  const plan = emptyPlan();
  const source = readText(file);
  // A file without diagrams is there for others to include it.
  if (!HAS_DIAGRAM.test(source)) return plan;
  for (const [index, diagram] of convert(source).entries()) {
    const target = targetFor(file, index);
    if (diagram.problem) plan.left.push(...report(diagram, file));
    else planWrite(plan, { file, target, text: `${diagram.mermaid}\n`, isTaken: targets.has(target) });
    if (diagram.losses) plan.losses.push(...report(diagram, file));
    targets.add(target);
  }
  return plan;
}

function targetFor(file, index) {
  const number = index === 0 ? '' : `-${index + 1}`;
  return file.replace(/\.\w+$/, `${number}.mmd`);
}

function planWrite(plan, { file, target, text, isTaken }) {
  const exists = existsSync(target);
  if (exists && !isTaken && readText(target) === text) return;
  if (exists || isTaken) {
    plan.left.push(`${file}: ${target} is there already and is different, so it is not replaced`);
    return;
  }
  plan.done.push(`${file}: ${target}`);
  plan.writes.push({ file: target, text });
}
