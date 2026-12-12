import { useEffect, useState } from 'react';

import { api } from '../api.js';
import { graphRows } from '../viewModel.js';

export default function Dependencies({ onInspect }) {
  const [graph, setGraph] = useState(null);
  const [names, setNames] = useState(null);
  const [functions, setFunctions] = useState(null);

  useEffect(() => {
    api.graph(12).then((result) => {
      if (result.ok) setGraph(result.data);
    });
    api.names().then((result) => {
      if (result.ok) setNames(result.data);
    });
    api.functions().then((result) => {
      if (result.ok) setFunctions(result.data);
    });
  }, []);

  const fanIn = graphRows(graph, 'widestFanIn');
  const fanOut = graphRows(graph, 'widestFanOut');

  return (
    <div className="split">
      <section>
        <h2>Where an edit costs most</h2>
        <dl className="figures">
          <div>
            <dt>cells</dt>
            <dd>{graph?.nodes ?? 0}</dd>
          </div>
          <div>
            <dt>edges</dt>
            <dd>{graph?.edges ?? 0}</dd>
          </div>
          <div>
            <dt>circular</dt>
            <dd className={graph?.cycles?.length > 0 ? 'bad' : undefined}>
              {graph?.cycles?.length ?? 0}
            </dd>
          </div>
        </dl>

        <h3>Read by the most others</h3>
        <table>
          <thead>
            <tr>
              <th>cell</th>
              <th className="right">read by</th>
              <th>weight</th>
            </tr>
          </thead>
          <tbody>
            {fanOut.map((row) => (
              <tr key={row.cell}>
                <td>
                  <button type="button" className="link" onClick={() => onInspect(row.cell)}>
                    {row.cell}
                  </button>
                </td>
                <td className="right">{row.value}</td>
                <td>
                  <span className="bar" style={{ width: `${Math.round(row.share * 100)}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3>Reading the most cells</h3>
        <table>
          <thead>
            <tr>
              <th>cell</th>
              <th className="right">reads</th>
              <th>weight</th>
            </tr>
          </thead>
          <tbody>
            {fanIn.map((row) => (
              <tr key={row.cell}>
                <td>
                  <button type="button" className="link" onClick={() => onInspect(row.cell)}>
                    {row.cell}
                  </button>
                </td>
                <td className="right">{row.value}</td>
                <td>
                  <span className="bar" style={{ width: `${Math.round(row.share * 100)}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {graph?.cycles?.length > 0 ? (
          <>
            <h3>Circular references</h3>
            {graph.cycles.map((members) => (
              <p key={members[0]} className="code">
                {members.join(' -> ')} -&gt; {members[0]}
              </p>
            ))}
          </>
        ) : null}
      </section>

      <section>
        <h2>Declared names</h2>
        <table>
          <thead>
            <tr>
              <th>name</th>
              <th>points at</th>
            </tr>
          </thead>
          <tbody>
            {(names?.names ?? []).map((entry) => (
              <tr key={entry.name}>
                <td>{entry.name}</td>
                <td>{entry.kind}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2>Functions</h2>
        <p className="muted">
          volatile: {(functions?.volatile ?? []).join(', ') || 'none'} — re-evaluated on every pass
        </p>
        <table>
          <thead>
            <tr>
              <th>function</th>
              <th className="right">min args</th>
              <th className="right">max args</th>
            </tr>
          </thead>
          <tbody>
            {(functions?.functions ?? []).map((entry) => (
              <tr key={entry.name}>
                <td>
                  {entry.name}
                  {entry.volatile ? <span className="pill">volatile</span> : null}
                </td>
                <td className="right">{entry.minArgs}</td>
                <td className="right">{entry.maxArgs === null ? 'any' : entry.maxArgs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
