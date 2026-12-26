// PlantUML in a browser has no library, so the C4 one goes inside the diagram.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const INCLUDE = /^[ \t]*!include\w*[ \t]+\S*?(C4(?:_[A-Z]\w+)?)(?:\.puml)?>?[ \t]*\r?$/gim;
// Also the includes that the library only uses when all its files are in the same folder.
const NOT_NEEDED = /^[ \t]*\/'[^]*?'\/|^[ \t]*(?:['@]|!include[ \t]+\.\/).*$/gm;

/** @param folder the .puml files of https://github.com/plantuml-stdlib/C4-PlantUML, or nothing to change nothing */
export function withC4Library(source, folder) {
  if (!folder) return source;
  const done = new Set();
  const read = (name) => {
    const file = join(folder, `${name}.puml`);
    if (done.has(name) || !existsSync(file)) return '';
    done.add(name);
    return expand(readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(NOT_NEEDED, ''));
  };
  const expand = (text) => text.replace(INCLUDE, (_, name) => read(name));
  return expand(source);
}
