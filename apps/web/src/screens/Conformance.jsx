import { useState } from 'react';

import { api } from '../api.js';
import { conformanceVerdict } from '../viewModel.js';

export default function Conformance() {
  const [orders, setOrders] = useState(200);
  const [seed, setSeed] = useState(1);
  const [report, setReport] = useState(null);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState(null);

  async function run() {
    setRunning(true);
    const result = await api.conformance({ orders, seed });
    setRunning(false);
    if (result.ok) {
      setReport(result.data);
      setFailure(null);
    } else {
      setReport(null);
      setFailure(result.error);
    }
  }

  const verdict = conformanceVerdict(report);

  return (
    <section>
      <h2>Evaluate under many valid orders</h2>
      <p className="muted">
        A dependency graph admits many orders in which every cell comes after everything it reads.
        Each of them has to produce the same value for every cell.
      </p>

      <div className="controls">
        <label>
          orders
          <input
            type="number"
            min="1"
            max="2000"
            value={orders}
            onChange={(event) => setOrders(Number(event.target.value))}
          />
        </label>
        <label>
          seed
          <input type="number" value={seed} onChange={(event) => setSeed(Number(event.target.value))} />
        </label>
        <button type="button" onClick={run} disabled={running}>
          {running ? 'evaluating' : 'run'}
        </button>
      </div>

      {failure ? (
        <p className="bad">
          {failure.what} — {failure.code}
        </p>
      ) : null}

      <dl className="figures">
        <div>
          <dt>verdict</dt>
          <dd className={verdict.state === 'agreed' ? undefined : 'bad'}>{verdict.state}</dd>
        </div>
        {report ? (
          <>
            <div>
              <dt>orders</dt>
              <dd>{report.orders}</dd>
            </div>
            <div>
              <dt>cells</dt>
              <dd>{report.cells}</dd>
            </div>
            <div>
              <dt>circular</dt>
              <dd className={report.cycles.length > 0 ? 'bad' : undefined}>{report.cycles.length}</dd>
            </div>
          </>
        ) : null}
      </dl>

      <p>{verdict.detail}</p>

      {verdict.differences?.length > 0 ? (
        <>
          <h3>Cells that differed</h3>
          <table>
            <thead>
              <tr>
                <th>cell</th>
                <th>expected</th>
                <th>got</th>
              </tr>
            </thead>
            <tbody>
              {verdict.differences.map((difference) => (
                <tr key={difference.cell}>
                  <td>{difference.cell}</td>
                  <td className="code">{difference.expected}</td>
                  <td className="code">{difference.actual}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {report?.cycles?.length > 0 ? (
        <>
          <h3>Circular references in this model</h3>
          {report.cycles.map((members) => (
            <p key={members[0]} className="code">
              {members.join(' -> ')} -&gt; {members[0]}
            </p>
          ))}
        </>
      ) : null}
    </section>
  );
}
