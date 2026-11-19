import { useEffect, useState } from 'react';
import { useTheme } from './theme';

// The rows as the API returns them: every column of the database table, like SELECT *.
type Crash = {
  clientReportId: string;
  platform: string;
  appId: string;
  appVersion: string;
  buildType: string;
  deviceModel: string;
  osVersion: string;
  thread: string;
  stackTrace: string;
  occurredAt: string;
};
type Command = {
  clientEventId: string;
  occurredAt: string;
  event: string;
};
type Tab = 'commands' | 'crashes';

const tabTitles: Record<Tab, string> = { commands: 'Command history', crashes: 'Crashes' };

// The columns in the same order as in prisma/schema.prisma.
const crashColumns: (keyof Crash)[] = [
  'clientReportId', 'platform', 'appId', 'appVersion', 'buildType',
  'deviceModel', 'osVersion', 'thread', 'stackTrace', 'occurredAt',
];
const commandColumns: (keyof Command)[] = ['clientEventId', 'occurredAt', 'event'];

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

// One table cell. A stack trace can be 5,000 characters, so it starts collapsed to its first line.
function Cell({ column, value }: { column: string; value: string }) {
  if (column === 'stackTrace') {
    return (
      <td className="stack-trace" data-label={column}>
        <details><summary>{value.split('\n')[0]}</summary><pre>{value}</pre></details>
      </td>
    );
  }
  if (column === 'occurredAt') return <td data-label={column}><time dateTime={value}>{value}</time></td>;
  return <td data-label={column}>{value}</td>;
}

// A table that shows the given columns of each row. On wide screens it scrolls sideways when the columns do not fit.
function RecordsTable<Row extends Record<string, string>>(
  { columns, rows, rowKey }: { columns: (keyof Row & string)[]; rows: Row[]; rowKey: keyof Row & string },
) {
  return (
    <div className="table-scroll" role="region" aria-labelledby="panel-title" tabIndex={0}>
      <table>
        <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={row[rowKey]}>{columns.map((column) => <Cell key={column} column={column} value={row[column]} />)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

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
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {loading ? <p className="status" role="status">Loading reports…</p> : !hasLoaded ? null : tab === 'commands' ? (
            <section className="panel" aria-labelledby="panel-title">
              <div className="panel-heading"><h2 id="panel-title">Recent commands</h2><span>{count(commands.length, 'command', 'commands')}</span></div>
              {commands.length === 0 ? <p className="empty">No commands yet.</p> : (
                <RecordsTable columns={commandColumns} rows={commands} rowKey="clientEventId" />
              )}
            </section>
          ) : (
            <section className="panel" aria-labelledby="panel-title">
              <div className="panel-heading"><h2 id="panel-title">Recent crashes</h2><span>{count(crashes.length, 'crash', 'crashes')}</span></div>
              {crashes.length === 0 ? <p className="empty">No crashes yet.</p> : (
                <RecordsTable columns={crashColumns} rows={crashes} rowKey="clientReportId" />
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
