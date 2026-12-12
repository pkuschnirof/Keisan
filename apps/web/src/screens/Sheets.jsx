import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';
import { countKinds, grid, summariseModel } from '../viewModel.js';

export default function Sheets({ onInspect, onChanged }) {
  const [model, setModel] = useState(null);
  const [sheets, setSheets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [sheet, setSheet] = useState(null);

  const load = useCallback(async () => {
    const [summary, list] = await Promise.all([api.model(), api.sheets()]);
    if (summary.ok) setModel(summary.data);
    if (list.ok) {
      setSheets(list.data.sheets);
      setSelected((current) => current ?? list.data.sheets[0]?.sheet ?? null);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    api.sheet(selected).then((result) => setSheet(result.ok ? result.data : null));
  }, [selected, model]);

  async function recompute() {
    await api.recompute();
    await load();
    if (onChanged) onChanged();
  }

  const summary = summariseModel(model);
  const laid = grid(sheet);

  return (
    <section>
      <dl className="figures">
        <div>
          <dt>cells</dt>
          <dd>{summary.cells}</dd>
        </div>
        <div>
          <dt>formulas</dt>
          <dd>{summary.formulas}</dd>
        </div>
        <div>
          <dt>edges</dt>
          <dd>{summary.edges}</dd>
        </div>
        <div>
          <dt>edges per cell</dt>
          <dd>{summary.density.toFixed(2)}</dd>
        </div>
        <div>
          <dt>circular</dt>
          <dd className={summary.cycles > 0 ? 'bad' : undefined}>{summary.cycles}</dd>
        </div>
        <div>
          <dt>error cells</dt>
          <dd className={summary.errors > 0 ? 'bad' : undefined}>{summary.errors}</dd>
        </div>
      </dl>

      <div className="controls">
        {sheets.map((entry) => (
          <button
            key={entry.sheet}
            type="button"
            className={selected === entry.sheet ? 'tab tab-on' : 'tab'}
            onClick={() => setSelected(entry.sheet)}
          >
            {entry.sheet} ({entry.cells})
          </button>
        ))}
        <button type="button" onClick={recompute}>
          recompute
        </button>
      </div>

      {sheet ? (
        <>
          <p className="muted">
            {countKinds(sheet)
              .map((entry) => `${entry.count} ${entry.kind}`)
              .join(' · ')}
          </p>
          <table>
            <thead>
              <tr>
                <th />
                {laid.columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {laid.rows.map((row) => (
                <tr key={row.row}>
                  <th>{row.row}</th>
                  {row.cells.map((cell, index) => (
                    <td key={laid.columns[index]} title={cell?.source ?? ''}>
                      {cell ? (
                        <button type="button" className="link" onClick={() => onInspect(cell.cell)}>
                          {cell.display === '' ? '·' : cell.display}
                        </button>
                      ) : (
                        <span className="muted">·</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="muted">Pick a sheet.</p>
      )}
    </section>
  );
}
