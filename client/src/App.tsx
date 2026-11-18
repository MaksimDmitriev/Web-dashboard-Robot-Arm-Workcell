import { useEffect, useState } from 'react';
import { useTheme } from './theme';

type Crash = {
  id: string;
  platform: string;
  message: string;
  stackTrace: string;
  createdAt: string;
};
type Command = {
  id: string;
  name: string;
  platform: string;
  status: 'success' | 'failure';
  createdAt: string;
};
type Tab = 'commands' | 'crashes';

const tabTitles: Record<Tab, string> = { commands: 'Command history', crashes: 'Crashes' };

// en-GB formats 24-hour times (15:04:18) and short dates (12 Nov 2026) in the viewer's time zone.
const formatTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB');
const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

export default function App() {
  // State is the information React remembers between screen updates.
  const [tab, setTab] = useState<Tab>('commands');
  const [crashes, setCrashes] = useState<Crash[]>([]);
  const [commands, setCommands] = useState<Command[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState('');
  const { theme, toggleTheme } = useTheme();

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

  const title = tabTitles[tab];
  // Both lists arrive newest first, so the first record has the latest date.
  const latest = (tab === 'commands' ? commands : crashes)[0]?.createdAt;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="icon icon-build" aria-hidden="true" />
          <span className="brand-name">Workcell</span>
        </div>
        <nav aria-label="Dashboard sections">
          {(Object.keys(tabTitles) as Tab[]).map((id) => (
            <button key={id} className="nav-item" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
              <span className="nav-indicator"><span className={`icon icon-${id}`} aria-hidden="true" /></span>
              <span>{tabTitles[id]}</span>
            </button>
          ))}
        </nav>
      </aside>
      <main>
        {/* Wide screens show the page title here; narrow screens show the brand and move the title below. */}
        <header className="page-header">
          <span className="header-brand">Workcell</span>
          <h1 className="header-title">{title}</h1>
          {/* A toggle button: the name stays "Dark theme" and aria-pressed says whether it is on. The icon shows the theme a click switches to. */}
          <button className="theme-toggle" aria-label="Dark theme" aria-pressed={theme === 'dark'} title="Dark theme" onClick={toggleTheme}>
            <span className={`icon icon-${theme === 'dark' ? 'light' : 'dark'}-mode`} aria-hidden="true" />
          </button>
          {/* aria-disabled, not disabled: a disabled button drops keyboard focus to the page body. */}
          <button className="refresh" aria-disabled={loading} onClick={() => { if (!loading) void loadReports(); }}>Refresh</button>
        </header>
        <div className="content">
          <div className="page-context">
            <h1 className="context-title">{title}</h1>
            <p>Sample data{latest && ` · ${formatDate(latest)}`}</p>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {loading ? <p className="status" role="status">Loading reports…</p> : !hasLoaded ? null : tab === 'commands' ? (
            <section className="panel" aria-labelledby="panel-title">
              <div className="panel-heading"><h2 id="panel-title">Recent commands</h2><span>{count(commands.length, 'command', 'commands')}</span></div>
              {commands.length === 0 ? <p className="empty">No commands yet.</p> : (
                <table>
                  <thead><tr><th className="time">Time</th><th className="title">Command</th><th className="source">Source</th><th className="result">Result</th></tr></thead>
                  <tbody>{commands.map((command) => (
                    <tr key={command.id}>
                      <td className="time"><time dateTime={command.createdAt}>{formatTime(command.createdAt)}</time></td>
                      <td className="title">{command.name}</td>
                      <td className="source">{command.platform}</td>
                      <td className="result"><span className={`badge ${command.status}`}>{command.status === 'success' ? 'Successful' : 'Failed'}</span></td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </section>
          ) : (
            <section className="panel" aria-labelledby="panel-title">
              <div className="panel-heading"><h2 id="panel-title">Recent crashes</h2><span>{count(crashes.length, 'crash', 'crashes')}</span></div>
              {crashes.length === 0 ? <p className="empty">No crashes yet.</p> : (
                <table>
                  <thead><tr><th className="time">Time</th><th className="source">Source</th><th className="title">Error</th></tr></thead>
                  <tbody>{crashes.map((crash) => (
                    <tr key={crash.id}>
                      <td className="time"><time dateTime={crash.createdAt}>{formatTime(crash.createdAt)}</time></td>
                      <td className="source">{crash.platform}</td>
                      <td className="title">{crash.message}</td>
                    </tr>
                  ))}</tbody>
                </table>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
