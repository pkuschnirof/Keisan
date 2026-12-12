import { useCallback, useEffect, useState } from 'react';

import { api, BASE } from './api.js';
import Sheets from './screens/Sheets.jsx';
import Cell from './screens/Cell.jsx';
import Dependencies from './screens/Dependencies.jsx';
import Conformance from './screens/Conformance.jsx';

const TABS = [
  { id: 'sheets', label: 'Sheets' },
  { id: 'cell', label: 'Why a cell' },
  { id: 'graph', label: 'Dependencies' },
  { id: 'conformance', label: 'Conformance' },
];

export default function App() {
  const [tab, setTab] = useState('sheets');
  const [health, setHealth] = useState(null);
  const [failure, setFailure] = useState(null);
  const [focus, setFocus] = useState(null);

  const refresh = useCallback(async () => {
    const result = await api.health();
    if (result.ok) {
      setHealth(result.data);
      setFailure(null);
    } else {
      setHealth(null);
      setFailure(result.error);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const inspect = useCallback((key) => {
    setFocus(key);
    setTab('cell');
  }, []);

  return (
    <div className="shell">
      <header>
        <h1>Keisan</h1>
        <div className="status">
          {health ? (
            <>
              <span className="pill">{health.model}</span>
              <span className="pill">scale {health.scale}</span>
              <span className="pill">pass {health.generation}</span>
            </>
          ) : (
            <span className="pill pill-off">not connected</span>
          )}
          <button type="button" onClick={refresh}>
            refresh
          </button>
        </div>
      </header>

      {failure ? (
        <section className="failure">
          <h2>{failure.what}</h2>
          <p className="code">{failure.code}</p>
          {failure.why ? <p>{failure.why}</p> : null}
          <p className="fix">{failure.fix}</p>
          <p className="muted">pointed at {BASE}</p>
        </section>
      ) : (
        <>
          <nav>
            {TABS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={tab === entry.id ? 'tab tab-on' : 'tab'}
                onClick={() => setTab(entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </nav>

          <main>
            {tab === 'sheets' ? <Sheets onInspect={inspect} onChanged={refresh} /> : null}
            {tab === 'cell' ? <Cell initial={focus} onChanged={refresh} /> : null}
            {tab === 'graph' ? <Dependencies onInspect={inspect} /> : null}
            {tab === 'conformance' ? <Conformance /> : null}
          </main>
        </>
      )}
    </div>
  );
}
