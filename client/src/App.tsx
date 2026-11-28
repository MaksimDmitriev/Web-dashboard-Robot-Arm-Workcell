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

function csvCell(value: string | WorkcellEvent['params']) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  // Keep report text from being interpreted as a spreadsheet formula.
  const safeText = /^[\t\r\n]|^\s*[=+\-@]/u.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function saveCsv<Row extends Record<string, string | WorkcellEvent['params']>>(
  tab: Tab, columns: (keyof Row & string)[], rows: Row[],
) {
  const lines = [columns.join(','), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(','))];
  const url = URL.createObjectURL(new Blob(['\uFEFF', lines.join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${tab}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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

type ReportPage<Row> = { items: Row[]; nextCursor: string | null };

function useReportPages<Row>(tab: Tab) {
  const [pages, setPages] = useState<ReportPage<Row>[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadPage(cursor = '', signal?: AbortSignal) {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/${tab}?cursor=${encodeURIComponent(cursor)}`, { signal });
      if (!response.ok) throw new Error('Request failed');
      const page: ReportPage<Row> = await response.json();
      if (signal?.aborted) return;
      setPages((previous) => cursor ? [...previous, page] : [page]);
      setPageIndex(cursor ? pageIndex + 1 : 0);
    } catch {
      if (!signal?.aborted) setError('Could not load reports. Check that the API is running, then refresh.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadPage('', controller.signal);
    return () => controller.abort();
  }, []);

  const page = pages[pageIndex];

  function next() {
    if (loading || !page?.nextCursor) return;
    if (pageIndex + 1 < pages.length) setPageIndex(pageIndex + 1);
    else void loadPage(page.nextCursor);
  }

  function previous() {
    if (!loading && pageIndex > 0) setPageIndex(pageIndex - 1);
  }

  return { page, pageIndex, loading, error, next, previous, refresh: loadPage };
}

export default function App() {
  const [tab, setTab] = useState<Tab>('events');
  const events = useReportPages<WorkcellEvent>('events');
  const crashes = useReportPages<Crash>('crashes');
  const { theme, toggleTheme } = useTheme();

  const reports = tab === 'events' ? events : crashes;
  const { page, pageIndex, loading, error } = reports;
  const title = tabTitles[tab];

  function saveCurrentPage() {
    if (tab === 'events' && events.page?.items.length) saveCsv(tab, eventColumns, events.page.items);
    if (tab === 'crashes' && crashes.page?.items.length) saveCsv(tab, crashColumns, crashes.page.items);
  }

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
          <button className="refresh" aria-disabled={loading} onClick={() => { if (!loading) void reports.refresh(); }}>Refresh</button>
        </header>
        <div className="content">
          <div className="page-context">
            <h1 className="context-title">{title}</h1>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {loading && <p className="status" role="status">Loading reports…</p>}
          {page && (
            <section className="panel" aria-labelledby="panel-title">
              <div className="panel-heading">
                <h2 id="panel-title">{`Recent ${tab}`}</h2>
                <button className="save-csv" disabled={page.items.length === 0} onClick={saveCurrentPage}>Save to CSV</button>
              </div>
              {page.items.length === 0 && <p className="empty">No {tab} yet.</p>}
              {tab === 'events' && events.page && events.page.items.length > 0 && (
                <RecordsTable label="Events table" columns={eventColumns} rows={events.page.items} rowKey="clientEventId" />
              )}
              {tab === 'crashes' && crashes.page && crashes.page.items.length > 0 && (
                <RecordsTable label="Crashes table" columns={crashColumns} rows={crashes.page.items} rowKey="clientReportId" />
              )}
              {(pageIndex > 0 || page.nextCursor) && (
                <div className="pagination" role="group" aria-label={`${title} pagination`}>
                  <button aria-disabled={loading || pageIndex === 0} onClick={reports.previous}>Previous</button>
                  <span aria-live="polite">Page {pageIndex + 1}</span>
                  <button aria-disabled={loading || !page.nextCursor} onClick={reports.next}>Next</button>
                </div>
              )}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
