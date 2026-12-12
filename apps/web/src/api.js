/**
 * The only place the console talks to the engine. Every call returns
 * `{ ok, data }` or `{ ok: false, error: { code, what, why, fix } }`, so a
 * screen never has to guess what to show when something fails.
 */

const BASE = import.meta.env?.VITE_KEISAN_API ?? 'http://127.0.0.1:4300/api';

async function call(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(BASE + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    return {
      ok: false,
      error: {
        code: 'engine_unreachable',
        what: 'The engine did not answer',
        why: String(cause.message ?? cause),
        fix: `Start it with npm run serve. The console is pointed at ${BASE}.`,
      },
    };
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: {
        code: payload?.error ?? 'unknown',
        what: payload?.message ?? `The engine answered ${response.status}`,
        why: payload?.detail ? JSON.stringify(payload.detail) : '',
        fix:
          response.status === 404
            ? 'Check the cell or sheet name.'
            : 'The formula or the edit was refused; the model is unchanged.',
      },
    };
  }
  return { ok: true, data: payload };
}

export const api = {
  health: () => call('/health'),
  model: () => call('/model'),
  functions: () => call('/functions'),
  names: () => call('/names'),
  sheets: () => call('/sheets'),
  sheet: (name) => call(`/sheets/${encodeURIComponent(name)}`),
  cell: (key) => call(`/cells/${encodeURIComponent(key)}`),
  explain: (key, depth = 3) => call(`/cells/${encodeURIComponent(key)}/explain?depth=${depth}`),
  edit: (key, source) => call(`/cells/${encodeURIComponent(key)}`, { method: 'POST', body: { source } }),
  recompute: () => call('/recompute', { method: 'POST', body: {} }),
  conformance: ({ orders = 100, seed = 1 } = {}) => call(`/conformance?orders=${orders}&seed=${seed}`),
  graph: (limit = 10) => call(`/graph?limit=${limit}`),
  edits: () => call('/edits'),
};

export { BASE };
