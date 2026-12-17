# Public release verification

All checks used generated data with fictional names, codes, and lead IDs.

## Worker tests

- Ten regression checks passed. They cover XLSX, legacy XLS and CSV, worksheet selection, mixed date formats, combined filters and date ranges, TL transfers, duplicate rows, weighted CSAT, blank and unknown responses, N/A for zero valid feedback, numeric Excel exports, and invalid file handling.
- The main fictional workbook produced 7 Good, 4 Bad, and 11 valid responses. A separate generated XLSX with 9,033 rows and 36 columns also passed.

## Browser tests

- Chrome at 1366 × 900 and at an emulated 375 × 812 mobile viewport passed XLSX and XLS file input, worksheet selection, a simulated CSV drop, combined date, TL, agent and process filters, TL grouping, sorting, and report comparisons. The independent browser fixture produced 3 Good, 2 Bad, 5 valid responses and 60.00% CSAT. The combined filter produced 2 Good, 0 Bad and 100.00% CSAT.
- Both viewports downloaded a PNG with valid file markers and dimensions, an Excel workbook with two sheets and verified numeric totals, and a PDF with two pages. The print layout and the Copy image, Copy table and WhatsApp text payloads passed using simulated operating-system APIs.
- The GitHub Pages-style project path worked on a local server. The fictional demo and CSV import also worked offline from a local `file:` URL. The browser recorded no external page requests during these checks.

## Verification limits

The browser checks used headless desktop Chrome and mobile emulation. A physical phone, the operating-system clipboard and print dialog, and a live GitHub Pages deployment were outside this test run.
