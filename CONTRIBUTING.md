# Contributing

The most useful thing that you can send is a PlantUML text that comes out wrong, in [an issue](https://github.com/EyesTechno/puml2mermaid/issues). Take out the names that you do not want to be public.

If you change the code, one rule is above the others: **a diagram that is wrong and looks right is the worst fault**. What cannot be converted has to be reported.

## Run the tests

You need Node.js 22 or later. The program has no dependencies, but some of the tests ask Mermaid if it accepts the result.

```bash
npm ci --ignore-scripts
npm test
```

Every pull request also draws many texts with symbols, with Mermaid 13 and 11, and reads them in the drawings. To do it here you need Chrome:

```bash
npm ci --ignore-scripts --prefix measure/new
npm ci --ignore-scripts --prefix measure/old
BROWSER_CHANNEL=chrome node measure/symbols.js
```

## Where each thing is

A diagram goes through these files of `src`, in this order:

1. `source.js` finds the diagrams in a text and takes out the comments.
2. `preprocess.js` replaces variables and macros, and reads the includes.
3. `convert.js` tries each kind of diagram and takes the one that understands the most lines.
4. The file of each kind reads the lines and writes the Mermaid text: `sequence.js`, `class.js`, `state.js`, `flow.js` for components, deployment and use cases, `activity.js`, `old-activity.js` and `tree.js` for mind maps and work breakdowns. C4 has no file of that kind: `c4.js` has its macros, and the result is read as components or as a sequence.
5. `report.js` writes what was lost.

`text.js` makes a text safe for Mermaid, `names.js` gives the ids, and `patterns.js`, `common.js` and `notes.js` have what several kinds share. `migrate.js`, `markdown.js` and `files.js` are for whole repositories. Every other file says at its start what it is for.

## Add a statement

Each statement is a rule: a pattern, and what to do with it. This one is in `sequence.js`:

```js
{
  pattern: new RegExp(String.raw`^destroy\s+${target}$`, 'iu'),
  read: ({ name }, line) => diagram.destroy(diagram.participants.find(name), line),
},
```

1. Look at what PlantUML draws, also in the strange cases. Do not trust only its documentation.
2. Add the rule to the file of its kind. The first rule that fits a line is used, so the order matters.
3. Every text goes through `toMermaidText()` or another function of `text.js`.
4. If a part cannot be drawn, call `reader.lose(line, reason)`. The reason is `STYLING` if it only changes how the diagram looks. A line that no rule fits is reported by itself.
5. Write a test that fails without your change. `test/helpers.js` has what most of them need.
6. If it takes text, add its place to `PLACES` in `measure/symbols.js`.

A pattern must be able to match a text in only one way, or a long line takes minutes. `patterns.js` explains it, and `test/time.test.js` looks for such patterns: add your statement there if its pattern has several parts that can be long.

## Add a kind of diagram

1. Write a file with a function that receives a reader, calls `reader.apply(rules)` and returns the Mermaid text, as `readState` in `state.js`. If the result is a flowchart, `flowchart.js` writes it.
2. Add it in `convert.js`: to `KINDS`, or to `KINDS_WITH_TAG` if it has its own `@start…`.
3. Add its tests, an example in `examples`, its places in `measure/symbols.js` and its row in the table of the README.

## Measure it with real diagrams

The tests are small. To know if a change is good for real diagrams, put some `.puml` files in a folder and compare what PlantUML draws with what Mermaid understands:

```bash
BROWSER_CHANNEL=chrome node measure/measure.js my-diagrams --show 20
```

It needs the same two installations as `measure/symbols.js`. [docs/accuracy.md](docs/accuracy.md) has the results and how the files were chosen. The numbers to publish are those of files that the program has not seen, the first time. Do not add the files of other people to this repository.

## Code

- A function does one thing and has at most 40 lines, and a line has at most 120 characters.
- What several functions change is in a class, and what two files need is in one place.
- The comments say why, and the examples in them are short.
- A pull request makes one change. If it only cleans the code, the result has to be the same before and after.
