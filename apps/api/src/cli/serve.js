/** Starts the service on the profile port. */

import { createApp } from '../http/server.js';
import { flag, profileFromArgv } from '../config/profile.js';
import { WorkbookStore } from '../store/workbookStore.js';

const argv = process.argv.slice(2);
const profile = profileFromArgv(argv);
const port = Number(flag(argv, 'port', profile.port));

const store = new WorkbookStore(profile.workbook());
const { server } = createApp(store);

server.listen(port, () => {
  const summary = store.summary();
  process.stdout.write(`keisan ${summary.model} on http://localhost:${port}\n`);
  process.stdout.write(`     ${summary.cells} cells, ${summary.formulas} formulas, ${summary.edges} edges\n`);
  for (const route of [
    'GET  /api/health',
    'GET  /api/model',
    'GET  /api/functions',
    'GET  /api/names',
    'GET  /api/sheets',
    'GET  /api/sheets/:name',
    'GET  /api/cells/:key',
    'GET  /api/cells/:key/explain?depth=',
    'POST /api/cells/:key        { "source": "=A1*2" }',
    'POST /api/recompute',
    'GET  /api/conformance?orders=&seed=',
    'GET  /api/graph?limit=',
    'GET  /api/edits',
  ]) {
    process.stdout.write(`     ${route}\n`);
  }
});
