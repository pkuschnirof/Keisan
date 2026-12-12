/**
 * Everything the console computes from an engine response lives here, so the
 * screens hold markup and this holds the arithmetic that can be checked.
 */

export function summariseModel(payload) {
  if (!payload) {
    return { model: null, cells: 0, formulas: 0, edges: 0, cycles: 0, errors: 0, density: 0 };
  }
  return {
    model: payload.model,
    scale: payload.scale,
    generation: payload.generation,
    sheets: payload.sheets,
    cells: payload.cells,
    formulas: payload.formulas,
    names: payload.names,
    edges: payload.edges,
    evaluated: payload.evaluated,
    cycles: payload.cycles,
    cycleCells: payload.cycleCells,
    errors: payload.errors,
    density: payload.cells === 0 ? 0 : payload.edges / payload.cells,
  };
}

/** A sheet as a grid: rows in order, one entry per column that has a cell. */
export function grid(sheet) {
  const cells = sheet?.cells ?? [];
  const rows = new Map();
  const columns = new Set();

  for (const cell of cells) {
    const matched = /^([A-Z]+)(\d+)$/.exec(cell.reference);
    if (!matched) continue;
    const [, column, row] = matched;
    columns.add(column);
    const key = Number(row);
    if (!rows.has(key)) rows.set(key, new Map());
    rows.get(key).set(column, cell);
  }

  const columnOrder = [...columns].sort((a, b) => (a.length - b.length) || (a < b ? -1 : 1));
  return {
    columns: columnOrder,
    rows: [...rows.keys()]
      .sort((a, b) => a - b)
      .map((row) => ({ row, cells: columnOrder.map((column) => rows.get(row).get(column) ?? null) })),
  };
}

export function countKinds(sheet) {
  const counts = {};
  for (const cell of sheet?.cells ?? []) {
    counts[cell.kind] = (counts[cell.kind] ?? 0) + 1;
  }
  return Object.entries(counts)
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || (a.kind < b.kind ? -1 : 1));
}

/** The explain tree flattened to indented rows, which is what a table can render. */
export function flattenTree(node, depth = 0, out = []) {
  if (!node) return out;
  out.push({
    cell: node.cell,
    depth,
    value: node.value,
    kind: node.kind,
    detail: node.formula ?? (node.literal === null || node.literal === undefined ? '' : String(node.literal)),
    volatile: node.volatile === true,
    cycle: node.cycle ?? null,
    revisited: node.revisited === true,
    reads: node.reads ?? 0,
  });
  for (const child of node.from ?? []) flattenTree(child, depth + 1, out);
  return out;
}

export function editRows(payload) {
  return (payload?.edits ?? [])
    .map((edit) => ({
      ...edit,
      ratioText: edit.ratio === null || edit.ratio === undefined ? '--' : edit.ratio.toFixed(2),
    }))
    .reverse();
}

export function conformanceVerdict(report) {
  if (!report) return { state: 'unknown', detail: 'not run' };
  if (report.invalid?.length > 0) {
    return { state: 'invalid', detail: `${report.invalid.length} orders were not valid orders` };
  }
  if (report.divergences?.length > 0) {
    const first = report.divergences[0];
    return {
      state: 'diverged',
      detail: `${report.divergences.length} of ${report.orders} orders disagreed`,
      differences: first.differences ?? [],
    };
  }
  return {
    state: 'agreed',
    detail: `${report.orders} orders over ${report.cells} cells folded to ${report.fingerprint}`,
  };
}

export function graphRows(payload, which) {
  const rows = payload?.[which] ?? [];
  const most = rows.reduce((top, row) => Math.max(top, which === 'widestFanIn' ? row.reads : row.readBy), 0);
  return rows.map((row) => {
    const value = which === 'widestFanIn' ? row.reads : row.readBy;
    return { cell: row.cell, value, share: most === 0 ? 0 : value / most };
  });
}

export function formatRatio(value) {
  if (value === null || value === undefined) return '--';
  return value.toFixed(2);
}
