import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

type Crash = {
  id: string;
  platform: string;
  message: string;
  stackTrace: string;
  createdAt: string;
};
type Command = { id: string; name: string; platform: string; status: 'success' | 'failure' };

export default function App() {
  // State is the information React remembers between screen updates.
  const [tab, setTab] = useState<'crashes' | 'commands'>('crashes');
  const [crashes, setCrashes] = useState<Crash[]>([]);
  const [commands, setCommands] = useState<Command[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadReports() {
    setLoading(true);
    setError('');
    try {
      const [crashResponse, commandResponse] = await Promise.all([
        fetch('/api/crashes'), fetch('/api/commands'),
      ]);
      if (!crashResponse.ok || !commandResponse.ok) throw new Error('Request failed');
      setCrashes(await crashResponse.json());
      setCommands(await commandResponse.json());
      setHasLoaded(true);
    } catch {
      setError('Could not load reports. Check that the API is running, then refresh.');
    } finally {
      setLoading(false);
    }
  }

  // An effect runs after React first displays the page.
  useEffect(() => { void loadReports(); }, []);

  async function addCrash(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/crashes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      if (!response.ok) {
        const problem = await response.json();
        throw new Error(problem.message ?? 'Could not save the report.');
      }
      const crash: Crash = await response.json();
      setCrashes((previous) => [crash, ...previous]);
      form.reset();
      setNotice('Crash report added.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save the report.');
    } finally {
      setSaving(false);
    }
  }

  const successful = commands.filter((command) => command.status === 'success').length;
  const failed = commands.filter((command) => command.status === 'failure').length;

  return (
    <main>
      <header>
        <a className="brand" href="/">◈ <span>WORKCELL</span></a>
        <span className="environment">LOCAL DEMO</span>
      </header>
      <section className="intro">
        <p className="eyebrow">ROBOT ARM / OBSERVABILITY</p>
        <h1>A closer look at your workcell.</h1>
        <p>Explore crash reports and command results in one place.</p>
      </section>
      <div className="demo-note">Sample data · No robot connected · Added reports reset when the API restarts.</div>
      <nav aria-label="Dashboard sections">
        <button aria-current={tab === 'crashes' ? 'page' : undefined} onClick={() => setTab('crashes')}>Crash reports</button>
        <button aria-current={tab === 'commands' ? 'page' : undefined} onClick={() => setTab('commands')}>Command results</button>
        <button className="refresh" onClick={loadReports} disabled={loading || saving}>{loading ? 'Loading…' : 'Refresh'}</button>
      </nav>
      {error && <p className="error" role="alert">{error}</p>}
      <p className="notice" role="status">{notice}</p>
      {loading ? <p role="status">Loading reports…</p> : !hasLoaded ? null : tab === 'crashes' ? (
        <section aria-labelledby="crash-heading">
          <div className="section-heading"><h2 id="crash-heading">Crash reports</h2><span>{crashes.length} reports</span></div>
          <div className="crash-layout">
            <div className="report-list">
              {crashes.length === 0 && <p className="empty">No crash reports yet.</p>}
              {crashes.map((crash) => (
                <article className="report" key={crash.id}>
                  <div className="report-meta"><span className="platform">{crash.platform}</span><time dateTime={crash.createdAt}>{new Date(crash.createdAt).toLocaleString()}</time></div>
                  <h3>{crash.message}</h3>
                  {crash.stackTrace && <details><summary>View stack trace</summary><pre>{crash.stackTrace}</pre></details>}
                </article>
              ))}
            </div>
            <form onSubmit={addCrash}>
              <h3>Add a test report</h3>
              <p>Try sending a crash to the API.</p>
              <label>Platform<select name="platform"><option>Android</option><option>iOS</option></select></label>
              <label>Error message<input name="message" placeholder="e.g. Robot connection timed out" required maxLength={200} /></label>
              <label>Stack trace <span>(optional)</span><textarea name="stackTrace" placeholder="Paste a test stack trace" maxLength={5000} rows={4} /></label>
              <button className="primary" disabled={saving || loading}>{saving ? 'Adding…' : 'Add crash report'}</button>
            </form>
          </div>
        </section>
      ) : (
        <section aria-labelledby="command-heading">
          <div className="section-heading"><h2 id="command-heading">Command results</h2><span>Sample activity</span></div>
          <div className="metrics">
            <article><span>Total commands</span><strong>{commands.length}</strong></article>
            <article><span>Successful</span><strong className="success">{successful}</strong></article>
            <article><span>Failed</span><strong className="failure">{failed}</strong></article>
          </div>
          <div className="table-wrap"><table>
            <thead><tr><th>Command</th><th>Source</th><th>Result</th></tr></thead>
            <tbody>{commands.map((command) => (
              <tr key={command.id}><td>{command.name}</td><td>{command.platform}</td><td><span className={`badge ${command.status}`}>{command.status === 'success' ? 'Successful' : 'Failed'}</span></td></tr>
            ))}</tbody>
          </table>{commands.length === 0 && <p className="empty">No commands yet.</p>}</div>
        </section>
      )}
      <footer>ROBOT ARM WORKCELL <span>Learning build / 01</span></footer>
    </main>
  );
}
