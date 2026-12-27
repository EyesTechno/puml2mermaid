# puml2mermaid

Converts PlantUML diagrams to [Mermaid](https://mermaid.js.org), which GitHub, GitLab, Notion and Obsidian draw by themselves. It tells you what it could not convert.

```bash
npx github:EyesTechno/puml2mermaid checkout.puml > checkout.mmd
```

This PlantUML text:

```
@startuml
actor Customer
participant "Web shop" as Shop
participant "Payment service" as Pay

Customer -> Shop ++ : pay the cart
Shop -> Pay ++ : charge 20 €
alt accepted
  Pay --> Shop : receipt
  Shop --> Customer : thank you
else rejected
  Pay --> Shop -- : reason
  Shop --> Customer -- : try another card
end
@enduml
```

becomes this diagram, drawn here by GitHub:

```mermaid
sequenceDiagram
  actor Customer
  participant Shop as Web shop
  participant Pay as Payment service
  Customer->>Shop: pay the cart
  activate Shop
  Shop->>Pay: charge 20 €
  activate Pay
  alt accepted
    Pay-->>Shop: receipt
    Shop-->>Customer: thank you
  else rejected
    Pay-->>Shop: reason
    deactivate Pay
    Shop-->>Customer: try another card
    deactivate Shop
  end
```

There are more in [examples](examples). It needs Node.js 22 or later, has no dependencies, does not need Java and sends nothing over the network.

## It says what is missing

Mermaid cannot do everything that PlantUML does. The Mermaid text goes to the standard output, and what is missing from it goes to the standard error, with its line:

```
docs/shop.puml:14: legend right
  Mermaid has no legend
docs/shop.puml:31: !include https://example.org/icons.puml
  nothing is downloaded, so what it defines is missing
docs/shop.puml: colours, fonts and other styling were left out (lines 2, 3)
```

## A whole repository

```bash
npx github:EyesTechno/puml2mermaid docs README.md            # says what would change
npx github:EyesTechno/puml2mermaid --write docs README.md    # changes it
```

In Markdown files, the ` ```plantuml ` and ` ```puml ` blocks become ` ```mermaid ` blocks. A `.puml` file stays, and each of its diagrams goes to a `.mmd` file next to it.

- A block that would lose something important stays as it is, and the program says what it would lose. `--accept-losses` replaces those blocks too. Colours, fonts and comments are not important here, but it says that they are lost.
- A file is never half written, and a `.mmd` file that is different is not replaced.
- A PlantUML file without `@startuml` is taken as a part of other diagrams. It is not converted, and the program says so.
- Hidden folders, `node_modules`, `vendor` and links are not read, and a file that is not in UTF-8 stays as it is.

## What it converts

| PlantUML | Mermaid |
| --- | --- |
| Sequence | `sequenceDiagram` |
| Class, object, entity | `classDiagram` |
| State | `stateDiagram-v2` |
| Component, deployment, use case | `flowchart`, because Mermaid has no such diagrams |
| C4, with the macros of C4-PlantUML | `flowchart`, or `sequenceDiagram` for C4_Sequence |
| Activity, also in the old syntax with `(*)` | `flowchart`, with the swimlanes and partitions as boxes |
| Mind map | `mindmap`, or `flowchart` if it has several roots |
| Work breakdown (WBS) | `flowchart`, with a box for each part |

Not yet: Gantt, JSON and the other `@start…` kinds, and timing diagrams. They give an error.

Before it reads a diagram, it does what the PlantUML preprocessor does:

- Variables, `!define`, `!procedure`, `!function`, `!if` and `!while`. Lists, `!foreach`, JSON and functions such as `%date()` are not supported, and are reported.
- `!include` and `!includesub` of files in the folder that you convert, or in the folder of the file if you name only a file. It never reads a file out of there, also through a link, and never downloads one.

Mermaid decides where things go, so positions and hidden lines are not kept. It keeps the colours of classes, states, components and activity steps, of the arrows of flowcharts and of the boxes of sequence diagrams. Mermaid has no colours for mind maps, participants, messages or the lines between classes, and those of `skinparam` and `<style>` are left out.

## Does it work with real diagrams?

I took one diagram from each of 478 public repositories that I had not used to write the program, and compared the result with what the PlantUML engine itself draws:

- It converted 412 of the 478. The rest were mostly activity and C4 diagrams, which it did not read yet.
- PlantUML could draw 364 of those 412 without a network. Mermaid 13 accepted all 364, and Mermaid 11.4 accepted 361.
- Of their 6,034 arrows and lines, 98.4% join the same two things.

Activity diagrams came later, with other files from 600 repositories: both versions accepted the 512 that could be compared, and 96.9% of the lines join the same steps. In the old syntax, with 126 files, both accepted all 115 that could be compared, but only 89.9% of the lines match, because of steps without quotes that it reported and now reads. With 69 other files, 98.2%. In 120 files with mind maps and 143 with work breakdowns, both accepted all 222 that could be compared, and 99.0% of the lines match. Of the C4 diagrams of another 271 repositories, both accepted all 212 that could be compared, and 99.5% of the lines match. In files with macros and variables, both accepted all 117 that could be compared, and 97.8% of the lines match. In 207 files with colours, notes on lines or `destroy`, both accepted only 198 at first, because of states without a name, and 97.5% of the lines match. In 120 Markdown files with diagrams, it replaced 276 of the 351 blocks, kept the others with the reason, and changed nothing else.

The last measure, before version 0.3.0, was with files of another 233 repositories: both versions accepted the 187 that could be compared, and 97.8% of the lines match.

Those are the results of the first attempt. [How it was measured](docs/accuracy.md) has the rest, with the mistakes that it found and are now fixed.

## Options

| Option | What it does |
| --- | --- |
| `--markdown` | Puts the result in a ` ```mermaid ` block. It is always so if there are several diagrams |
| `--write` | Converts folders and Markdown files where they are, as explained above |
| `--accept-losses` | With `--write`, also replaces the blocks that lose something important |
| `--help` | Shows the help |

It reads the files that you name, or the standard input, in UTF-8. The exit code is 0 if everything was converted, 1 if a diagram was not, and 2 if a file could not be read or written.

A diagram can be without `@startuml`. But then the text needs lines that only PlantUML has, such as `A -> B`, because data, code or a letter also have lines such as `name: Ada`. If it is refused by mistake, write `@startuml` before it.

From JavaScript, `convert(text)` gives `{ kind, mermaid, losses }` for each diagram, or `{ kind, problem }`.

## If a diagram comes out wrong

Please [open an issue](https://github.com/EyesTechno/puml2mermaid/issues) with the PlantUML text. Each statement is a rule, a pattern and what to do with it, in the file of its kind of diagram: [sequence](src/sequence.js), [class](src/class.js), [state](src/state.js), [component](src/flow.js), [activity](src/activity.js), [old activity](src/old-activity.js) or [mind map and work breakdown](src/tree.js). A new statement needs its rule and a test.

## License

[MIT](LICENSE)
