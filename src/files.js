// Finds, reads and writes the files of a folder.

import { randomUUID } from 'node:crypto';
import {
  existsSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';

const PLANTUML_FILES = ['.puml', '.plantuml', '.pu', '.iuml', '.wsd'];
const MARKDOWN_FILES = ['.md', '.markdown'];
const OTHER_PEOPLES_FOLDERS = ['node_modules', 'vendor'];

const LONGEST_INCLUDE = 1_000_000;
const OUTSIDE = 'the file is out of the folder that is converted';

const hasExtension = (file, extensions) => extensions.includes(extname(file).toLowerCase());

export const isMarkdown = (file) => hasExtension(file, MARKDOWN_FILES);
export const isFolder = (path) => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

/**
 * The PlantUML and Markdown files of a folder. Links are not followed: they can lead out of it, or in circles.
 * @param reportFolder receives each folder that cannot be read, and its error
 */
export function findFiles(folder, reportFolder) {
  return entriesOf(folder, reportFolder).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return isSkipped(entry.name) ? [] : findFiles(path, reportFolder);
    return entry.isFile() && hasExtension(path, [...PLANTUML_FILES, ...MARKDOWN_FILES]) ? [path] : [];
  });
}

function entriesOf(folder, reportFolder) {
  try {
    return readdirSync(folder, { withFileTypes: true }).sort((one, other) => (one.name < other.name ? -1 : 1));
  } catch (error) {
    reportFolder(folder, error);
    return [];
  }
}

function isSkipped(folder) {
  return folder.startsWith('.') || OTHER_PEOPLES_FOLDERS.includes(folder);
}

/** Text in another encoding would be damaged when it is written again, so it is an error. */
export function readText(file) {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync(file));
  } catch (error) {
    if (error instanceof TypeError) throw new Error('it is not in UTF-8');
    throw error;
  }
}

/**
 * What reads the files that a diagram includes. Only the ones inside of the folder are read, also if a link leads
 * out of it.
 * @param file where the diagram is
 */
export function includesOf(file, folder) {
  const root = realpathSync(folder);
  return (path, from = file) => {
    const targets = [from, file].map((one) => resolve(realpathSync(dirname(one)), path));
    const allowed = targets.filter((target) => isInside(root, target));
    if (allowed.length === 0) throw new Error(OUTSIDE);
    const found = allowed.find((target) => existsSync(target));
    if (!found) throw new Error('the file is not there');
    const real = realpathSync(found);
    if (!isInside(root, real)) throw new Error(OUTSIDE);
    const { size, isFile } = describeFile(real);
    if (!isFile || size > LONGEST_INCLUDE) throw new Error('it is not a file, or it is too big');
    return { text: readText(real), file: real };
  };
}

function isInside(folder, path) {
  const way = relative(folder, path);
  return !isAbsolute(way) && way.split(/[\\/]/)[0] !== '..';
}

function describeFile(path) {
  const about = statSync(path);
  return { size: about.size, isFile: about.isFile() };
}

/** Writes a new file next to the old one and then changes one for the other, so it is never half written. */
export function writeWhole(file, text) {
  const target = existsSync(file) ? realpathSync(file) : file;
  const temporary = join(dirname(target), `.${basename(target)}.${randomUUID()}`);
  const mode = statSync(target, { throwIfNoEntry: false })?.mode;
  try {
    writeFileSync(temporary, text, { mode, flag: 'wx' });
    renameSync(temporary, target);
  } finally {
    rmSync(temporary, { force: true });
  }
}
