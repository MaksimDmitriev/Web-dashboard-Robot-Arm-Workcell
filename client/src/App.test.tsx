import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

// The rows as the API returns them: every column of the database table.
const events = [
  { clientEventId: '4fad8d4c-7a5e-41c2-9e95-b3605ca13e05', occurredAt: '2026-11-12T07:04:18.000Z', event: 'Joint angle confirmed', params: { angle: -90 } },
  { clientEventId: '50be9e5d-8b6f-42d3-8fa6-c4716db24f06', occurredAt: '2026-11-12T07:03:52.000Z', event: 'Send position to robot', params: { position: { x: 1, y: 2, z: 3 }, source: 'manual' } },
];
const stackTrace =
  'java.net.SocketTimeoutException: Robot connection timed out\n\tat sg.maksim.robot.workcell.data.RobotClient.sendCommand(RobotClient.kt:42)';
const crashes = [
  {
    clientReportId: '0b6f4f0e-3c1a-4d8e-9a51-7f2c1e6d9a01',
    platform: 'Android',
    appId: 'sg.maksim.robot.workcell',
    appVersion: '1.0',
    buildType: 'debug',
    deviceModel: 'Google Pixel 9',
    osVersion: 'Android 16 (SDK 36)',
    thread: 'main (state=RUNNABLE, daemon=false)',
    stackTrace,
    occurredAt: '2026-11-12T07:03:52.000Z',
  },
];

const columnHeaders = (table: HTMLElement) => within(table).getAllByRole('columnheader').map((header) => header.textContent);
const cellTexts = (row: HTMLElement) => within(row).getAllByRole('cell').map((cell) => cell.textContent);

// Replace the browser's fetch with a tiny fake API that answers each URL with fixed JSON.
function mockApi(eventRows: unknown = events) {
  const responses: Record<string, unknown> = { '/api/events?cursor=': eventRows, '/api/crashes?cursor=': crashes };
  const fetchMock = vi.fn(async (url: string) => Response.json({ items: responses[url], nextCursor: null }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// jsdom has no matchMedia, so tests that care about the system theme supply one.
function mockSystemTheme(dark: boolean) {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: dark && query === '(prefers-color-scheme: dark)',
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe('App', () => {
  it('shows events newest first with each key-value pair in the params column', async () => {
    mockApi();
    render(<App />);

    const table = await screen.findByRole('table');
    expect(columnHeaders(table)).toEqual(['occurredAt', 'event', 'params']);
    const [, firstRow, secondRow] = within(table).getAllByRole('row');
    expect(cellTexts(firstRow)).toEqual(['2026-11-12T07:04:18.000Z', 'Joint angle confirmed', 'angle=-90']);
    const positionCells = within(secondRow).getAllByRole('cell');
    expect(cellTexts(secondRow).slice(0, 2)).toEqual(['2026-11-12T07:03:52.000Z', 'Send position to robot']);
    expect(within(positionCells[2]).getByText('position={"x":1,"y":2,"z":3}')).toBeInTheDocument();
    expect(within(positionCells[2]).getByText('source="manual"')).toBeInTheDocument();
    expect(within(firstRow).getByText('2026-11-12T07:04:18.000Z')).toHaveAttribute('datetime', '2026-11-12T07:04:18.000Z');
    expect(screen.queryByText('2 events')).not.toBeInTheDocument();
  });

  it('renders HTTP body strings as text and preserves null bodies', async () => {
    const body = '{"joints": {"J1": 0.0}}';
    const httpEvents = [
      { ...events[0], event: 'RESPONSE', params: { body, status: '200' } },
      { ...events[1], event: 'REQUEST', params: { body: null, endpoint: '/state' } },
    ];
    mockApi(httpEvents);
    render(<App />);

    expect(await screen.findByText('body=' + body)).toBeInTheDocument();
    expect(screen.getByText('body=null')).toBeInTheDocument();
    expect(screen.getByText('status="200"')).toBeInTheDocument();
    expect(screen.getByText('endpoint="/state"')).toBeInTheDocument();
  });

  it('shows the crash table, time first and without clientReportId, when Crashes is clicked', async () => {
    mockApi();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Crashes' }));

    expect(screen.getByRole('button', { name: 'Crashes' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: 'Recent crashes' })).toBeInTheDocument();
    const table = screen.getByRole('table');
    expect(columnHeaders(table)).toEqual([
      'occurredAt', 'platform', 'appId', 'appVersion', 'buildType', 'deviceModel', 'osVersion', 'thread', 'stackTrace',
    ]);
    // The stack trace cell shows only the first line; the copy button copies the whole trace.
    expect(cellTexts(within(table).getAllByRole('row')[1])).toEqual([
      '2026-11-12T07:03:52.000Z', 'Android', 'sg.maksim.robot.workcell', '1.0', 'debug', 'Google Pixel 9',
      'Android 16 (SDK 36)', 'main (state=RUNNABLE, daemon=false)', 'java.net.SocketTimeoutException: Robot connection timed out',
    ]);
    expect(screen.queryByText('0b6f4f0e-3c1a-4d8e-9a51-7f2c1e6d9a01')).not.toBeInTheDocument();
    expect(screen.queryByText('1 crash')).not.toBeInTheDocument();
  });

  it('copies the whole stack trace when the copy button is clicked', async () => {
    mockApi();
    const user = userEvent.setup(); // Also gives the page a working test clipboard.
    render(<App />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Crashes' }));

    await user.click(screen.getByRole('button', { name: 'Copy stack trace' }));

    expect(await navigator.clipboard.readText()).toBe(stackTrace);
    expect(await screen.findByRole('status')).toHaveTextContent('Copied');
  });

  it('says so when the stack trace cannot be copied', async () => {
    mockApi();
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new DOMException('Write permission denied.', 'NotAllowedError'));
    render(<App />);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Crashes' }));

    await user.click(screen.getByRole('button', { name: 'Copy stack trace' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Could not copy');
    expect(screen.getByRole('button', { name: 'Copy stack trace' })).toHaveAttribute('title', 'Could not copy');
  });

  it('shows an error when the API fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 500 })));
    render(<App />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load reports');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('loads the reports again when Refresh is clicked', async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('table');
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('pages through events, keeps the page when switching tabs, and resets on refresh', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/events?cursor=older') return Response.json({ items: [events[1]], nextCursor: null });
      if (url === '/api/events?cursor=') return Response.json({ items: [events[0]], nextCursor: 'older' });
      return Response.json({ items: crashes, nextCursor: null });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    await user.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Send position to robot')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByText('Joint angle confirmed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(fetchMock).toHaveBeenCalledTimes(3);

    await user.click(screen.getByRole('button', { name: 'Crashes' }));
    expect(screen.getByRole('heading', { name: 'Recent crashes' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Events' }));
    expect(screen.getByText('Page 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Page 1')).toBeInTheDocument();
  });

  it('downloads only the active page with table columns, JSON params, and full stack traces', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/events?cursor=older') {
        return Response.json({ items: [{ ...events[1], event: '=test, "quoted"' }], nextCursor: null });
      }
      if (url === '/api/events?cursor=') return Response.json({ items: [events[0]], nextCursor: 'older' });
      return Response.json({ items: crashes, nextCursor: null });
    });
    vi.stubGlobal('fetch', fetchMock);
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:test');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    const filenames: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      filenames.push(this.download);
    });
    try {
      render(<App />);
      await user.click(await screen.findByRole('button', { name: 'Next' }));
      await screen.findByText('Page 2');
      await user.click(screen.getByRole('button', { name: 'Save to CSV' }));

      const eventCsv = createObjectURL.mock.calls[0][0];
      expect(eventCsv.type).toBe('text/csv;charset=utf-8');
      expect(await eventCsv.text()).toBe(
        'occurredAt,event,params\r\n' +
        `"2026-11-12T07:03:52.000Z","'=test, ""quoted""","{""position"":{""x"":1,""y"":2,""z"":3},""source"":""manual""}"\r\n`,
      );

      await user.click(screen.getByRole('button', { name: 'Crashes' }));
      await user.click(screen.getByRole('button', { name: 'Save to CSV' }));

      expect(await createObjectURL.mock.calls[1][0].text()).toBe(
        'occurredAt,platform,appId,appVersion,buildType,deviceModel,osVersion,thread,stackTrace\r\n' +
        `"2026-11-12T07:03:52.000Z","Android","sg.maksim.robot.workcell","1.0","debug","Google Pixel 9","Android 16 (SDK 36)","main (state=RUNNABLE, daemon=false)","${stackTrace}"\r\n`,
      );
      expect(filenames).toEqual(['events.csv', 'crashes.csv']);
      expect(fetchMock).toHaveBeenCalledTimes(3);
      await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledTimes(2), { timeout: 2000 });
    } finally {
      click.mockRestore();
    }
  });

  it('disables CSV export when the current page is empty', async () => {
    mockApi([]);
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Save to CSV' })).toBeDisabled();
  });
});

describe('theme switch', () => {
  it('starts in the operating system theme', () => {
    mockApi();
    mockSystemTheme(true);
    render(<App />);

    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });

  it('switches between light and dark and remembers the choice', async () => {
    mockApi();
    mockSystemTheme(false);
    const user = userEvent.setup();
    render(<App />);
    const toggle = screen.getByRole('button', { name: 'Dark theme' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('theme')).toBe('dark');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('uses a saved choice over the operating system theme', () => {
    mockApi();
    mockSystemTheme(true);
    localStorage.setItem('theme', 'light');
    render(<App />);

    expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
  });
});
