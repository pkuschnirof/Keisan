/** The HTTP surface over one model. */

import { createServer } from 'node:http';

import { KeisanError, HTTP_STATUS_BY_CODE } from '../errors.js';
import { describe as describeFunctions, volatileNames } from '../functions/table.js';
import { affected, explain, hotspots, upstream } from '../evaluate/provenance.js';
import { evaluateInEveryOrder } from '../evaluate/conformance.js';
import { createRouter } from './router.js';

const MAX_BODY_BYTES = 2 * 1024 * 1024;

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new KeisanError('body_too_large', `body over ${MAX_BODY_BYTES} bytes`));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

export function buildRoutes(store) {
  const router = createRouter();

  router.get('/api/health', () => ({
    status: 200,
    body: { model: store.workbook.name, generation: store.generation, scale: store.scale },
  }));

  router.get('/api/model', () => ({ status: 200, body: store.summary() }));

  router.get('/api/functions', () => ({
    status: 200,
    body: { functions: describeFunctions(), volatile: volatileNames() },
  }));

  router.get('/api/names', () => ({
    status: 200,
    body: {
      names: store.workbook.nameList().map((entry) => ({
        name: entry.name,
        kind: entry.target.kind,
      })),
    },
  }));

  router.get('/api/sheets', () => ({
    status: 200,
    body: {
      sheets: store.workbook.sheetNames().map((name) => ({
        sheet: name,
        cells: store.workbook.sheet(name).cells.size,
      })),
    },
  }));

  router.get('/api/sheets/:name', ({ params }) => ({
    status: 200,
    body: store.sheetReport(params.name),
  }));

  router.get('/api/cells/:key', ({ params }) => ({
    status: 200,
    body: store.cellReport(params.key),
  }));

  router.get('/api/cells/:key/explain', ({ params, query }) => {
    const depth = Math.min(Number(query.get('depth') ?? 3), 8);
    store.value(params.key);
    return {
      status: 200,
      body: {
        cell: params.key,
        tree: explain(store.result, store.workbook, params.key, { depth }),
        affected: affected(store.result, params.key),
        upstream: upstream(store.result, params.key),
      },
    };
  });

  router.post('/api/cells/:key', ({ params, body }) => {
    if (body === null || typeof body !== 'object' || !('source' in body)) {
      throw new KeisanError('model_invalid', 'an edit needs a source');
    }
    const step = store.edit(params.key, body.source);
    return {
      status: 200,
      body: {
        cell: step.cell,
        from: step.from,
        to: step.to,
        generation: store.generation,
        evaluated: step.evaluated,
        changed: step.changed.length,
        ratio: step.ratio,
        changedCells: step.changed.slice(0, 200),
      },
    };
  });

  router.post('/api/recompute', () => {
    const result = store.recompute();
    return {
      status: 200,
      body: { generation: store.generation, counters: result.counters },
    };
  });

  router.get('/api/conformance', ({ query }) => {
    const orders = Math.min(Number(query.get('orders') ?? 100), 2000);
    const seed = Number(query.get('seed') ?? 1);
    const report = evaluateInEveryOrder(store.workbook, {
      orders,
      seed,
      generation: store.generation,
    });
    return {
      status: 200,
      body: {
        model: report.model,
        orders: report.orders,
        cells: report.cells,
        fingerprint: report.fingerprint,
        cycles: report.cycles,
        invalid: report.invalid,
        divergences: report.divergences.map((entry) => ({
          order: entry.order,
          expected: entry.expected,
          actual: entry.actual,
          differences: entry.differences,
        })),
      },
    };
  });

  router.get('/api/graph', ({ query }) => {
    const limit = Math.min(Number(query.get('limit') ?? 10), 100);
    return {
      status: 200,
      body: {
        nodes: store.result.counters.nodes,
        edges: store.result.counters.edges,
        cycles: store.result.cycles,
        ...hotspots(store.result, limit),
      },
    };
  });

  router.get('/api/edits', () => ({ status: 200, body: { edits: store.history } }));

  return router;
}

export function createApp(store) {
  const router = buildRoutes(store);

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const matched = router.match(request.method, url.pathname);

    response.setHeader('access-control-allow-origin', '*');
    response.setHeader('access-control-allow-headers', 'content-type');
    if (request.method === 'OPTIONS') {
      response.writeHead(204).end();
      return;
    }

    if (!matched) {
      response.writeHead(404, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'not_found', path: url.pathname }));
      return;
    }

    try {
      const raw = request.method === 'POST' ? await readBody(request) : null;
      const body = raw ? JSON.parse(raw) : null;
      const result = await matched.handler({ params: matched.params, query: url.searchParams, body });
      response.writeHead(result.status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(result.body));
    } catch (error) {
      const code = error instanceof KeisanError ? error.code : 'internal';
      const status = HTTP_STATUS_BY_CODE[code] ?? (error instanceof KeisanError ? 400 : 500);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({ error: code, message: error.message, detail: error.detail ?? null }),
      );
    }
  });

  return { server, store };
}
