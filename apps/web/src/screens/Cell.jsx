import { useCallback, useEffect, useState } from 'react';

import { api } from '../api.js';
import { editRows, flattenTree, formatRatio } from '../viewModel.js';

export default function Cell({ initial, onChanged }) {
  const [key, setKey] = useState(initial ?? '');
  const [typed, setTyped] = useState(initial ?? '');
  const [report, setReport] = useState(null);
  const [tree, setTree] = useState(null);
  const [depth, setDepth] = useState(3);
  const [draft, setDraft] = useState('');
  const [outcome, setOutcome] = useState(null);
  const [failure, setFailure] = useState(null);
  const [history, setHistory] = useState(null);

  const load = useCallback(
    async (target, atDepth) => {
      if (!target) return;
      const [cell, explained, edits] = await Promise.all([
        api.cell(target),
        api.explain(target, atDepth),
        api.edits(),
      ]);
      if (cell.ok) {
        setReport(cell.data);
        setDraft(cell.data.source === null ? '' : String(cell.data.source));
        setFailure(null);
      } else {
        setReport(null);
        setFailure(cell.error);
      }
      setTree(explained.ok ? explained.data : null);
      setHistory(edits.ok ? edits.data : null);
    },
    [],
  );

  useEffect(() => {
    if (initial) {
      setKey(initial);
      setTyped(initial);
    }
  }, [initial]);

  useEffect(() => {
    load(key, depth);
  }, [key, depth, load]);

  async function commit() {
    const asNumber = Number(draft);
    const source = draft.startsWith('=') || draft.trim() === '' || !Number.isFinite(asNumber) ? draft : asNumber;
    const result = await api.edit(key, source);
    if (!result.ok) {
      setFailure(result.error);
      setOutcome(null);
      return;
    }
    setOutcome(result.data);
    setFailure(null);
    await load(key, depth);
    if (onChanged) onChanged();
  }

  const rows = flattenTree(tree?.tree);

  return (
    <div className="split">
      <section>
        <h2>Why a cell holds its value</h2>
        <div className="controls">
          <label>
            cell
            <input value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Sheet!A1" />
          </label>
          <button type="button" onClick={() => setKey(typed.trim())}>
            look up
          </button>
          <label>
            depth
            <input
              type="number"
              min="1"
              max="8"
              value={depth}
              onChange={(event) => setDepth(Number(event.target.value))}
            />
          </label>
        </div>

        {failure ? (
          <p className="bad">
            {failure.what} — {failure.code}
          </p>
        ) : null}

        {report ? (
          <>
            <table>
              <tbody>
                <tr>
                  <td>value</td>
                  <td>{report.display}</td>
                </tr>
                <tr>
                  <td>kind</td>
                  <td>{report.value.kind}</td>
                </tr>
                <tr>
                  <td>source</td>
                  <td className="code">{report.source === null ? 'blank' : String(report.source)}</td>
                </tr>
                <tr>
                  <td>reads</td>
                  <td>{report.reads.length}</td>
                </tr>
                <tr>
                  <td>read by</td>
                  <td>{report.readBy.length}</td>
                </tr>
                {report.volatile ? (
                  <tr>
                    <td>volatile</td>
                    <td>re-evaluated on every pass</td>
                  </tr>
                ) : null}
                {report.cycle ? (
                  <tr>
                    <td>circular</td>
                    <td className="bad">{report.cycle}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>

            <h3>Edit it</h3>
            <div className="controls">
              <label>
                source
                <input value={draft} onChange={(event) => setDraft(event.target.value)} />
              </label>
              <button type="button" onClick={commit}>
                apply
              </button>
            </div>
            {outcome ? (
              <p className="muted">
                pass {outcome.generation}: {outcome.evaluated} cells evaluated, {outcome.changed}{' '}
                changed, ratio {formatRatio(outcome.ratio)}
              </p>
            ) : null}
          </>
        ) : null}
      </section>

      <section>
        <h2>The chain</h2>
        <table>
          <thead>
            <tr>
              <th>cell</th>
              <th>value</th>
              <th>source</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={`${row.cell}-${index}`}>
                <td style={{ paddingLeft: `${8 + row.depth * 14}px` }}>
                  {row.cell}
                  {row.volatile ? <span className="pill">volatile</span> : null}
                  {row.revisited ? <span className="muted"> shown above</span> : null}
                </td>
                <td className={row.kind === 'error' ? 'bad' : undefined}>{row.value}</td>
                <td className="code">{row.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {tree ? (
          <p className="muted">
            reads {tree.upstream.length} cells transitively; an edit here would recompute{' '}
            {tree.affected.length}
          </p>
        ) : null}

        <h3>Edits in this session</h3>
        <table>
          <thead>
            <tr>
              <th>pass</th>
              <th>cell</th>
              <th className="right">evaluated</th>
              <th className="right">changed</th>
              <th className="right">ratio</th>
            </tr>
          </thead>
          <tbody>
            {editRows(history).map((row) => (
              <tr key={row.generation}>
                <td>{row.generation}</td>
                <td>{row.cell}</td>
                <td className="right">{row.evaluated}</td>
                <td className="right">{row.changed}</td>
                <td className="right">{row.ratioText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
