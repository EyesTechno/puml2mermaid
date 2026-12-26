// Gives every PlantUML name an id that Mermaid accepts: letters, digits and underscores, and no reserved word.

const RESERVED = new Set([
  'accdescr', 'acctitle', 'activate', 'actor', 'alt', 'and', 'as', 'autonumber', 'box', 'break', 'call', 'class',
  'classdef', 'classdiagram', 'click', 'create', 'critical', 'cssclass', 'deactivate', 'default', 'destroy',
  'direction', 'else', 'end', 'flowchart', 'graph', 'href', 'interpolate', 'link', 'linkstyle', 'links', 'loop',
  'namespace', 'note', 'opt', 'option', 'over', 'par', 'participant', 'rect', 'state', 'style', 'subgraph', 'title',
]);

export class Names {
  constructor() {
    this.ids = new Map();
    this.used = new Set();
  }

  /** `readable` is what the id is made from, when it is not the name itself. */
  idFor(name, readable = name) {
    if (!this.ids.has(name)) this.ids.set(name, this.create(readable));
    return this.ids.get(name);
  }

  create(name) {
    const words = name.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    const startsWell = /^[A-Za-z]/.test(words);
    const base = startsWell && !RESERVED.has(words.toLowerCase()) ? words : `n_${words}`;
    let id = base;
    for (let count = 2; this.used.has(id.toLowerCase()); count += 1) id = `${base}_${count}`;
    this.used.add(id.toLowerCase());
    return id;
  }
}
