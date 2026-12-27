// Converts the files of a repository. Each file gives a plan, so that the user can see it before anything is written.

import { existsSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import { convert } from './convert.js';
import { findFiles, includesOf, isFolder, isMarkdown, readText } from './files.js';
import { convertMarkdown } from './markdown.js';
import { reportDiagram } from './report.js';

const HAS_DIAGRAM = /^[^\S\n]*@start\w+/m;

/**
 * @returns {{ writes: { file: string, text: string }[], done: string[], left: string[], losses: string[] }[]}
 *   for each file, what to write, and what to tell the user about what changes, what does not, and what is lost
 */
export function planFiles(paths, options) {
  const unreadable = [];
  const reportFolder = (folder, error) => unreadable.push(unreadablePlan(folder, error));
  const folders = new Map(paths.flatMap((path) => filesWithFolder(path, reportFolder)));
  const targets = new Set();
  const plans = [...folders].map(([file, folder]) => {
    try {
      const readInclude = includesOf(file, folder);
      return isMarkdown(file)
        ? planMarkdown(file, { ...options, readInclude })
        : planPlantUml(file, { targets, readInclude });
    } catch (error) {
      return unreadablePlan(file, error);
    }
  });
  return [...plans, ...unreadable];
}

/** Each file with the folder that its includes cannot leave. */
function filesWithFolder(path, reportFolder) {
  return isFolder(path) ? findFiles(path, reportFolder).map((file) => [file, path]) : [[path, dirname(path)]];
}

function emptyPlan() {
  return { writes: [], done: [], left: [], losses: [] };
}

function unreadablePlan(path, error) {
  return { ...emptyPlan(), left: [`${path}: ${error.message}`], isUnreadable: true };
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
function planPlantUml(file, { targets, readInclude }) {
  const plan = emptyPlan();
  const source = readText(file);
  // It can be a part of other diagrams, so it is not an error.
  if (!HAS_DIAGRAM.test(source)) return { ...plan, losses: [`${file}: it has no @startuml, so it is not converted`] };
  for (const [index, diagram] of convert(source, { readInclude }).entries()) {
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
  return `${file.slice(0, file.length - extname(file).length)}${number}.mmd`;
}

function planWrite(plan, { file, target, text, isTaken }) {
  if (isTaken) {
    plan.left.push(`${file}: ${target} is already for another of these files, so it is not written`);
    return;
  }
  if (existsSync(target)) {
    if (readText(target) === text) return;
    plan.left.push(`${file}: ${target} is there already and is different, so it is not replaced`);
    return;
  }
  plan.done.push(`${file}: ${target}`);
  plan.writes.push({ file: target, text });
}
