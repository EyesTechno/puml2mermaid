// Reads what Mermaid understood of a text. It runs in the page of browser.js, with Mermaid 11, which gives the lists
// that Mermaid 13 keeps for itself.

import mermaid from '/old/node_modules/mermaid/dist/mermaid.esm.min.mjs';

const READERS = { sequence: readSequence, class: readClass, state: readState };

/** @returns the id and the label of each thing, and the ids that each line joins */
export async function readDatabase(text, kind) {
  const { db } = await mermaid.mermaidAPI.getDiagramFromText(text);
  if (READERS[kind]) return READERS[kind](db);
  return db.getMindmap ? readMindMap(db) : readFlowchart(db);
}

function readSequence(db) {
  const messages = db.getMessages().filter(({ from, to, message, type }) => from && to && message && type !== 2);
  return {
    things: valuesOf(db.getActors()).map(({ name, description }) => ({ id: name, label: description })),
    joined: messages.map(({ from, to }) => ({ from, to })),
  };
}

function readClass(db) {
  return {
    things: valuesOf(db.getClasses()).map(({ id, label }) => ({ id, label })),
    joined: db.getRelations().map(({ id1, id2 }) => ({ from: id1, to: id2 })),
  };
}

function readState(db) {
  db.extract(db.getRootDocV2());
  const { nodes, edges } = db.getData();
  const isNote = ({ id, classes }) => /note/i.test(`${id}${classes}`);
  const isEnd = ({ shape }) => /^state(?:Start|End)$/.test(shape);
  return {
    things: nodes.map((node) => ({ id: node.id, label: isEnd(node) ? '*' : [node.label].flat().join(' ') })),
    joined: edges.filter((edge) => !isNote(edge)).map(({ start, end }) => ({ from: start, to: end })),
  };
}

function readMindMap(db) {
  const nodesUnder = (node) => [node, ...node.children.flatMap(nodesUnder)];
  const nodes = nodesUnder(db.getMindmap());
  return {
    things: nodes.map(({ id, descr }) => ({ id, label: descr })),
    joined: nodes.flatMap(({ id, children }) => children.map((child) => ({ from: id, to: child.id }))),
  };
}

function readFlowchart(db) {
  const boxes = valuesOf(db.getVertices()).map(({ id, text }) => ({ id, label: text }));
  const groups = db.getSubGraphs().map(({ id, title }) => ({ id, label: title }));
  return {
    things: [...boxes, ...groups],
    joined: db.getEdges().map(({ start, end }) => ({ from: start, to: end })),
  };
}

function valuesOf(items) {
  return items instanceof Map ? [...items.values()] : Object.values(items);
}
