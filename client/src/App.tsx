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
type WorkcellEvent = {
  clientEventId: string;
  occurredAt: string;
  event: string;
  params: Record<string, unknown>;
};
type Tab = 'events' | 'crashes';

const tabTitles: Record<Tab, string> = { events: 'Events', crashes: 'Crashes' };

// The columns shown, time first. The client IDs serve as row keys.
const crashColumns: (keyof Crash)[] = [
  'occurredAt', 'platform', 'appId', 'appVersion', 'buildType',
  'deviceModel', 'osVersion', 'thread', 'stackTrace',
];
const eventColumns: (keyof WorkcellEvent)[] = ['occurredAt', 'event', 'params'];

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

// Copies `text` to the clipboard. For two seconds the icon shows a check mark, or an error mark if copying failed.
function CopyButton({ text, label }: { text: string; label: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (status === 'idle') return;
    const timer = setTimeout(() => setStatus('idle'), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <>
      <button className="copy-button" aria-label={label} title={status === 'failed' ? 'Could not copy' : label} onClick={() => void copy()}>
        <span className={`icon icon-${status === 'copied' ? 'check' : status === 'failed' ? 'error' : 'copy'}`} aria-hidden="true" />
      </button>
      {/* Screen readers announce the result, because the button's name stays the same. */}
      <span className="visually-hidden" role="status">{status === 'copied' ? 'Copied' : status === 'failed' ? 'Could not copy' : ''}</span>
    </>
  );
}

// One table cell. A stack trace can be 5,000 characters, so the cell shows its first line and a copy button.
function Cell({ column, value }: { column: string; value: string | WorkcellEvent['params'] }) {
  if (typeof value === 'object') {
    const entries = Object.entries(value);
    return (
      <td className="event-params" data-label={column}>
        <div>{entries.length === 0 ? '{}' : entries.map(([key, param]) => (
          <div key={key}>{key}={key === 'body' && typeof param === 'string' ? param : JSON.stringify(param)}</div>
        ))}</div>
      </td>
    );
  }
  if (column === 'stackTrace') {
    return (
      <td className="stack-trace" data-label={column}>
        <span className="stack-trace-value">
          <span className="stack-trace-first-line">{value.split('\n')[0]}</span>
          <CopyButton text={value} label="Copy stack trace" />
        </span>
      </td>
    );
  }
  if (column === 'occurredAt') return <td data-label={column}><time dateTime={value}>{value}</time></td>;
  return <td data-label={column}>{value}</td>;
}

// A table that shows the given columns of each row. On wide screens it scrolls sideways when the columns do not fit.
// The scrolling area is focusable so keyboard users can scroll it, so it needs a name of its own:
// reusing the panel heading would give two areas on the page the same name.
function RecordsTable<Row extends Record<string, string | WorkcellEvent['params']>>(
  { label, columns, rows, rowKey }: { label: string; columns: (keyof Row & string)[]; rows: Row[]; rowKey: keyof Row & string },
) {
  return (
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={String(row[rowKey])}>{columns.map((column) => <Cell key={column} column={column} value={row[column]} />)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function App() {
  // State is the information React remembers between screen updates.
  const [tab, setTab] = useState<Tab>('events');
  const [crashes, setCrashes] = useState<Crash[]>([]);
  const [events, setEvents] = useState<WorkcellEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState('');
  const { theme, toggleTheme } = useTheme();

  async function loadReports() {
    setLoading(true);
    setError('');
    try {
      const [crashResponse, eventResponse] = await Promise.all([
        fetch('/api/crashes'), fetch('/api/events'),
      ]);
      if (!crashResponse.ok || !eventResponse.ok) throw new Error('Request failed');
      setCrashes(await crashResponse.json());
      setEvents(await eventResponse.json());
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
          {loading ? <p className="status" role="status">Loading reports…</p> : !hasLoaded ? null : tab === 'events' ? (
            <section className="panel" aria-labelledby="panel-title">
              <div className="panel-heading"><h2 id="panel-title">Recent events</h2><span>{count(events.length, 'event', 'events')}</span></div>
              {events.length === 0 ? <p className="empty">No events yet.</p> : (
                <RecordsTable label="Events table" columns={eventColumns} rows={events} rowKey="clientEventId" />
              )}
            </section>
          ) : (
            <section className="panel" aria-labelledby="panel-title">
              <div className="panel-heading"><h2 id="panel-title">Recent crashes</h2><span>{count(crashes.length, 'crash', 'crashes')}</span></div>
              {crashes.length === 0 ? <p className="empty">No crashes yet.</p> : (
                <RecordsTable label="Crashes table" columns={crashColumns} rows={crashes} rowKey="clientReportId" />
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
