# CSAT Report Generator

## Use it

1. Open the GitHub Pages site in your browser. For offline use, keep the files together and open `index.html` in Chrome or Edge.
2. Choose or drop an XLSX, XLS, or CSV, or select **Paste data** to paste cells copied from LibreOffice Calc or Excel. Include the column headers and select **Generate report**. For workbooks, pick a worksheet under Advanced settings if needed. The built-in fictional demo also works without a file.
3. Pick a period and optionally TL, agent, process or advanced filters. Grouping is independent of filters. Date-based choices use India Standard Time; "Today" and "Yesterday" do not fall back to the last date in the file.
   Click a TL shortcut to show only that team. Shift+click shortcuts to add or remove teams, or use the checkboxes in the TL dropdown. Clear the selection to see all teams.
4. Use Copy image, PNG, Excel, PDF, Print, Copy table or WhatsApp text. PDF is a print-ready image-backed report; use Excel if you need editable numbers.
5. To compare two periods, expand Combine reports and save the first report, then change the filters for the second one. PNG supports side by side or vertical output; PDF and Excel use separate pages/sheets. Large PNG reports are split into multiple images in a ZIP.
6. Clear data removes the report and worker from the page. Spreadsheet processing runs locally in your browser. The tool does not send spreadsheet data to a server or save it to browser storage.

## Publish on GitHub Pages

Use a new repository and place these files, including `.nojekyll`, at the publishing branch root. In your repository's Pages settings select the branch and root folder. Do not add raw workbooks, generated reports or internal screenshots to the repository. All application assets use relative paths.

## Counting and limits

- Total feedback = Good + Bad. CSAT = Good / Total; Grand Total uses summed counts, not average row percentages. Response type is trimmed and case-insensitive. Duplicate rows are counted. Unknown and blank responses are excluded and separately reported.
- Agent and TL codes are used when present. Repeated names with different codes remain separate, and date/TL filters work on the original row assignments.
- All data includes rows with invalid reporting dates; date filters exclude them and report the excluded count. Missing optional columns are shown in Data validation. A response column and at least one supported date header are required.
- Use ISO, day-first dates, or Excel dates. CSV can be UTF-8; leading zero codes are best stored as text in Excel. Row search only changes the on-screen list; exports and Grand Total use the dashboard filters.
- The default target is **90+%**, meaning strictly above 90% before rounding. Edit target offers 75+% through 100+% in one-point steps. The numeric field also accepts decimal targets from 0 to 100. Green means the unrounded score is strictly above the target. No score can exceed 100%, so 100+% shows N/A in the last column. Of the remaining scores, those at or above 80% are yellow and the rest are red.
- The last column shows one value per row. Red shows the extra Good responses needed to exceed the target. Green shows the maximum extra Bad responses the agent can receive while staying strictly above the target. Darker shades mean larger counts. The Grand Total uses the combined counts.
- At a 90% target, 90 Good and 10 Bad shows **1 Good needed**. With 91 Good and 10 Bad, the column shows **0 Bad buffer**. With 46 Good and 2 Bad, it shows **3 Bad buffer** because three more Bad responses leave CSAT at 90.20% and a fourth drops it to 88.46%.
- Files up to 256 MB are accepted subject to device memory; that is an input limit, not a performance guarantee. Large XLSX files can use much more memory than their compressed size, especially on mobile. Split a workbook if a device runs out of memory. Image and PDF export allow up to 8,000 grouped rows at once; use Excel for more.
- See TEST-RESULTS.md for public release verification. If image clipboard access is denied, the app offers a PNG download.

## Source and tests

The static application uses no npm runtime or CDN. `worker.js` is the readable background worker. `xlsx.full.min.js` is SheetJS Community Edition 0.20.3 (license included). Browser layout files are unminified. Run these commands from this folder to rebuild the browser bundle and run the tests:

```
node build.cjs
node worker.test.cjs
```

To run the benchmarks with generated data, use `node worker.test.cjs --bench --wide`. See TEST-RESULTS.md.
