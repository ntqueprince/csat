'use strict';
const fs = require('node:fs');
const source = fs.readFileSync('xlsx.full.min.js', 'utf8').split('\n').filter(line => !line.startsWith('//# sourceMappingURL=')).join('\n');
fs.writeFileSync('worker.bundle.js', '/*! SheetJS CE 0.20.3, Apache-2.0; see SHEETJS-LICENSE.txt */\nwindow.CSAT_WORKER_SOURCE = ' + JSON.stringify(source + '\n' + fs.readFileSync('worker.js', 'utf8')) + ';\n');
