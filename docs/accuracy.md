# How it was measured

On 26 December 2026, with real `.puml` files found with the code search of GitHub: at most one for each repository, of between 200 bytes and 9 KB. Their text was only read as data, and it is not in this repository.

1. **While writing the program:** 623 files.
2. **To measure it:** 478 files of other repositories. The numbers of the README are from the first time that the program saw them.

For each file, `@plantuml/core` 1.2026.10, the official engine compiled to JavaScript, says in its SVG which things and lines it draws and which two things each line joins. Mermaid says the same about our text, after reading it. A script compares both lists.

| Second group, 478 files | First attempt | After fixing what it showed |
| --- | --- | --- |
| Converted | 412 | 415 |
| Compared, because PlantUML could draw them too | 364 | 366 |
| Accepted by Mermaid 13.0.0 | 364 | 366 |
| Accepted by Mermaid 11.4.1 | 361 | 366 |
| Lines that join the same two things | 5,937 of 6,034 (98.4%) | 6,027 of 6,092 (98.9%) |
| Words of the diagram that are in the drawing of Mermaid 13 | not measured | 22,883 of 22,948 (99.7%) |

The last column is no longer a test with unseen files, because the program was corrected with them.

## Activity diagrams

Written with 70 files, and then measured with others that the program had not seen, one for each repository. PlantUML does not say in its SVG which step comes after which, so the script works it out from the lines and arrows of the drawing.

| | 600 files, first attempt | The same, after the corrections | 88 other files, first attempt |
| --- | --- | --- | --- |
| Converted | 583 | 583 | 85 |
| Compared, because PlantUML could draw them too | 512 | 512 | 80 |
| Accepted by Mermaid 13.0.0 and 11.4.1 | 512 | 512 | 80 |
| Steps that come after the same one | 12,447 of 12,851 (96.9%) | 12,746 of 12,955 (98.4%) | 1,762 of 1,774 (99.3%) |
| Lines that PlantUML does not have | 579 | 303 | 19 |

The script was corrected too between the first two columns, so they count some lines in another way. Most of the files that were not converted use the old syntax, with `(*)`.

## Macros and variables

Written with 40 files, and then measured with others from 180 repositories, all with variables, macros or conditions of their own:

- PlantUML could not draw 48 of them, because they need files from other places, and 12 were not converted. Those are mostly libraries, which define macros and have no diagram.
- Both versions of Mermaid accepted the 117 that could be compared. 1,352 of their 1,382 lines (97.8%) join the same things, and 6,145 of 6,454 words (95.2%) are in the three drawings.
- Many of the missing words were in labels of several lines that start like a list, `- one\n- two`. Mermaid 11 wrote "Unsupported markdown" there, and this is fixed.

PlantUML in a browser cannot read files, so includes are not compared. I read what the program said about 96 repositories with files that include others. That is how I saw that it did not read paths such as `parts\all.iuml`, and now it does.

## C4 diagrams

Written with 100 files, and then measured with others from 271 repositories. PlantUML had version 2.14.0 of the library [C4-PlantUML](https://github.com/plantuml-stdlib/C4-PlantUML), and this program has its own definitions of the same macros.

- 1 was not converted, and 58 could not be compared, almost always because they include icons from other places.
- Both versions of Mermaid accepted the other 212. 1,771 of their 1,780 lines (99.5%) join the same things.
- Two mistakes were silent, and are fixed: the `$type` of a system or a person, and a description written in the place of the icon.

Mermaid has C4 diagrams of its own, but its documentation calls them experimental, so C4 becomes a flowchart. Each box says what it is, as in `«external_system»`, because the colours that say it in PlantUML are not kept.

## Colours, notes on lines, `create` and `destroy`

Written with 70 files, and then measured with others from 225 repositories. 207 could be compared:

| | First attempt | After fixing what it showed |
| --- | --- | --- |
| Accepted by Mermaid 13.0.0 and 11.4.1 | 198 | 207 |
| Lines that join the same two things | 3,252 of 3,336 (97.5%) | 3,358 of 3,416 (98.3%) |

- The 9 that were refused had states without a name, `state " " as Wait`.
- Five mistakes were silent, and are fixed: the outer one of two boxes, the end of `List<S>`, where `<S>` is also the mark of struck text, a class called `Shape::Point` that was read as a member of `Shape`, the message in `box --> user : hello`, where `box` is a participant, and the text on the line of a note.
- The script does not compare the colours. The tests do, and I looked at them in pictures.

In Mermaid a participant begins or ends in a message, so `create` and `destroy` need one next to them. Where there is none, the program says that it is not drawn.

## Markdown files

Written with 140 files, and then tried once with 160 others. 120 of them had 351 blocks:

- 276 were replaced, and nothing outside of the blocks changed.
- 75 stayed as they were, each with its reason: 32 are of a kind that is not supported, 35 would lose something important, and 8 are not a plain block, such as one with options.
- Of the 322 diagrams that could be converted, PlantUML could draw 310. Both versions of Mermaid accepted them all, and 3,506 of their 3,524 lines (99.5%) join the same things.

## Symbols

`measure/symbols.js` draws 61 texts, such as `1. first`, `<b` or `a@b.org`, in every place that takes text, with Mermaid 13.0.0 and 11.4.1, and reads them in the drawings. The first time, 226 of its drawings were wrong and the program had not said so: Mermaid 11 writes "Unsupported markdown" in the place of a label that starts like a list. Now it runs with every change, with 14 places more and with each text also as the first and the second line of two.

## Do it yourself

```bash
npm ci --ignore-scripts --prefix measure/new    # Mermaid 13, PlantUML and Playwright
npm ci --ignore-scripts --prefix measure/old    # Mermaid 11
BROWSER_CHANNEL=chrome node measure/measure.js my-diagrams --show 20
BROWSER_CHANNEL=chrome node measure/symbols.js
BROWSER_CHANNEL=chrome node measure/draw.js diagram.puml picture.png
```

`draw.js` puts the drawings of a file next to each other in a picture. `measure.js` compares the lines and the words of each diagram, and shows the files where something is different. The numbers above are from an earlier version of this script. For C4 diagrams, add `--c4` and a folder with the files of C4-PlantUML.

## What it does not prove

- Mermaid 11.4.1 draws an arrow head on flowchart lines that have none, `---`. That is a fault of that version.
- 38 or more of the converted files could not be compared, almost always because they include a file from the internet or from their own repository.
- It does not compare the types of the lines or the order of the messages. The tests do, with small diagrams.
- Some of the lines that do not match are limits of the script, which joins the names of both sides by their text. Others are real, such as a line that goes to a package in a class diagram.
- Looking at the drawings found two mistakes that the first numbers did not show: the description of a state took the place of its name, and Mermaid only drew one of several stereotypes. The count of words was added for that reason.
