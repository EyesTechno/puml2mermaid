// Compares two lists of links by the text of what they join.

const END = '*';
// PlantUML does not say the name of a small symbol, such as the bar of a fork.
const UNKNOWN = '';
const plain = (text) => (text === END ? END : text.normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase());
// PlantUML writes its advice in the drawing.
const ADVICE = new RegExp([
  'syntax is deprecated', 'Missing endgroup', 'group and close', 'is using the variable .* declared without',
  String.raw`^You should use '\$`,
].join('|'), 'i');

/** @returns {{ same: number, missing: object[], extra: object[] }} what only PlantUML has, and what only we have */
export function compareLinks(expected, found) {
  const left = found.map((link) => ({ link, ends: [link.from, link.to].map(withoutStereotypes).map(plain) }));
  const missing = [];
  for (const { from, to } of expected) {
    // PlantUML says that a message from outside goes from the participant to itself.
    const isSame = (written, name) => isSameThing(written, name) || (from === to && name === 'outside');
    const index = left.findIndex(({ ends: [one, other] }) => {
      return (isSame(from, one) && isSame(to, other)) || (isSame(from, other) && isSame(to, one));
    });
    if (index === -1) missing.push({ from, to });
    else left.splice(index, 1);
  }
  return { same: expected.length - missing.length, missing, extra: left.map(({ link }) => link) };
}

/** PlantUML and we write them in another order. */
function withoutStereotypes(text) {
  return text.replace(/«[^»]*»|<<.*?>>/g, '');
}

/** PlantUML gives the full name of a thing and each line of its box. We have one of them, or several. */
function isSameThing(written, name) {
  if (written === UNKNOWN) return true;
  const lines = withoutStereotypes(written).split('\n').map(plain);
  const lastPart = plain(written.split('\n')[0].split('.').at(-1));
  return lastPart === name || lines.some((_, start) => startsWithName(lines.slice(start), name));
}

function startsWithName(lines, name) {
  let text = '';
  for (const line of lines) {
    text += line;
    if (text === name) return true;
  }
  return false;
}

/** The words of the drawing of PlantUML that are not in all those of Mermaid. */
export function missingWords(texts, drawings) {
  // Mermaid 13 can cut a long word in two lines, so the spaces do not count.
  const drawn = drawings.map(({ svg }) => {
    return svg.replace(/<style[^]*?<\/style>|<[^>]*>|\s+/g, '').normalize('NFKC').toLowerCase();
  });
  const text = texts.filter((line) => !ADVICE.test(line)).join('\n').normalize('NFKC').toLowerCase();
  const words = text.match(/[\p{L}\p{N}]{2,}/gu) ?? [];
  const expected = [...new Set(words)];
  const isEverywhere = (word) => drawn.every((drawing) => drawing.includes(word));
  return { count: expected.length, missing: expected.filter((word) => !isEverywhere(word)) };
}
