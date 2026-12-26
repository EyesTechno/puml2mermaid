// Finds, reads and writes the files of a folder.

import { randomUUID } from 'node:crypto';
import {
  existsSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';

const PLANTUML_FILES = ['.puml', '.plantuml', '.pu', '.iuml', '.wsd'];
const MARKDOWN_FILES = ['.md', '.markdown'];
const OTHER_PEOPLES_FOLDERS = ['node_modules', 'vendor'];

const hasExtension = (file, extensions) => extensions.includes(extname(file).toLowerCase());

export const isMarkdown = (file) => hasExtension(file, MARKDOWN_FILES);
export const isFolder = (path) => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** The PlantUML and Markdown files of a folder. Links are not followed: they can lead out of it, or in circles. */
export function findFiles(folder) {
  const entries = readdirSync(folder, { withFileTypes: true }).sort((one, other) => (one.name < other.name ? -1 : 1));
  return entries.flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return isSkipped(entry.name) ? [] : findFiles(path);
    return entry.isFile() && hasExtension(path, [...PLANTUML_FILES, ...MARKDOWN_FILES]) ? [path] : [];
  });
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
