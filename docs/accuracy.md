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

## Symbols

`measure/symbols.js` draws 58 texts, such as `1. first`, `<b` or `a@b.org`, in every place that takes text, with Mermaid 13.0.0 and 11.4.1, and reads them in the drawings. The first time, 226 of its drawings were wrong and the program had not said so: Mermaid 11 writes "Unsupported markdown" in the place of a label that starts like a list. Now it runs with every change.

## Do it yourself

```bash
npm ci --ignore-scripts --prefix measure/new    # Mermaid 13, PlantUML and Playwright
npm ci --ignore-scripts --prefix measure/old    # Mermaid 11
BROWSER_CHANNEL=chrome node measure/measure.js my-diagrams --show 20
BROWSER_CHANNEL=chrome node measure/symbols.js
```

`measure.js` compares the lines and the words of each diagram, and shows the files where something is different. The numbers above are from an earlier version of this script.

## What it does not prove

- 38 or more of the converted files could not be compared, almost always because they include a file from the internet or from their own repository.
- It does not compare the types of the lines or the order of the messages. The tests do, with small diagrams.
- Some of the lines that do not match are limits of the script, which joins the names of both sides by their text. Others are real, such as a line that goes to a package in a class diagram.
- Looking at the drawings found two mistakes that the first numbers did not show: the description of a state took the place of its name, and Mermaid only drew one of several stereotypes. The count of words was added for that reason.
