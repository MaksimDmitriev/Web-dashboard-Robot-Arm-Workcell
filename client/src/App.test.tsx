import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const commands = [
  { id: 'c1', name: 'Set joint angles', platform: 'Android', status: 'success', createdAt: '2026-11-12T07:04:18.000Z' },
  { id: 'c2', name: 'Move to position', platform: 'iOS', status: 'failure', createdAt: '2026-11-12T07:03:52.000Z' },
];
const crashes = [
  { id: 'r1', platform: 'Android', message: 'Robot connection timed out', stackTrace: '', createdAt: '2026-11-12T06:56:27.000Z' },
];

// Replace the browser's fetch with a tiny fake API that answers each URL with fixed JSON.
function mockApi() {
  const responses: Record<string, unknown> = { '/api/commands': commands, '/api/crashes': crashes };
  const fetchMock = vi.fn(async (url: string) => Response.json(responses[url]));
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
  it('shows recent commands with their time, source and result', async () => {
    mockApi();
    render(<App />);

    const table = await screen.findByRole('table');
    const firstRow = within(table).getAllByRole('row')[1];
    expect(within(firstRow).getByText('07:04:18')).toBeInTheDocument(); // Tests run in UTC.
    expect(within(firstRow).getByText('Set joint angles')).toBeInTheDocument();
    expect(within(firstRow).getByText('Successful')).toBeInTheDocument();
    expect(within(table).getByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('2 commands')).toBeInTheDocument();
    expect(screen.getByText('Sample data · 12 Nov 2026')).toBeInTheDocument();
  });

  it('shows the crash table when Crashes is clicked', async () => {
    mockApi();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('table');

    await user.click(screen.getByRole('button', { name: 'Crashes' }));

    expect(screen.getByRole('button', { name: 'Crashes' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('heading', { name: 'Recent crashes' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Robot connection timed out' })).toBeInTheDocument();
    expect(screen.getByText('1 crash')).toBeInTheDocument();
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

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(await screen.findByRole('table')).toBeInTheDocument();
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
