// Turns PlantUML text, which can carry its own markup, into text that is safe anywhere in Mermaid.

const LINE_BREAK = '\u0000';

// Markup that only changes how a text looks: <b>, </color>, <size:12>, <&icon>, <$sprite>, <img:file.png>
const STYLE_TAG = /<\/?(?:b|i|u|s|w|color|size|font|back|sub|sup|plain|code|img)\b[^<>]*>|<[&$][^<>]*>/gi;
const LINK = /\[\[(?<url>[^\s\]{]+)(?:\{[^}]*\})?\s*(?<label>[^\]]*)\]\]/g;
// **bold**, //italic//, __underlined__, --struck--, ""monospaced"" and ~~waved~~
const PAIRED_MARKS = /(\*\*|(?<!:)\/\/|__|""|~~)(?=\S)(.+?)(?<=\S)\1/g;

const ENTITIES = {
  '#': '#35;', ';': '#59;', '"': '#quot;', '<': '#lt;', '>': '#gt;',
  '{': '#123;', '}': '#125;', ':': '#58;', '%': '#37;', '`': '#96;', '\\': '#92;',
};
const SPECIAL = /[#;"<>{}:%`\\]/g;

export function escapeText(text) {
  return text.replace(SPECIAL, (character) => ENTITIES[character]);
}

/** Text without markup, escaped for Mermaid, with <br/> for the line breaks. */
export function toMermaidText(text) {
  return plainLines(text).map(escapeText).join('<br/>').replace(/^(<br\/>)+|(<br\/>)+$/g, '');
}

/** Text without markup on one line and not escaped, for a title: Mermaid reads it apart from the diagram. */
export function toPlainText(text) {
  return plainLines(text).join(' ').trim();
}

function plainLines(text) {
  return text
    .replace(/\\t/g, ' ')
    .replace(/(?<!\\)\\[nlr]|%newline\(\)|%n\(\)|<br\s*\/?>/g, LINE_BREAK)
    .replace(LINK, (_, url, label) => label.trim() || url)
    .replace(STYLE_TAG, '')
    .replace(PAIRED_MARKS, '$2')
    .split(LINE_BREAK)
    .map((line) => line.trim());
}

/** The lines of a block, such as a long note, as one text. */
export function joinLines(lines) {
  return toMermaidText(asOneText(lines));
}

/** The lines of a block with the mark that PlantUML uses for a line break between them. */
export function asOneText(lines) {
  return lines.map((line) => line.text).join('\\n');
}

export function unquote(text) {
  return text.replace(/^"(.*)"$/, '$1');
}
