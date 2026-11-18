import { useEffect, useLayoutEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const storageKey = 'theme';
const darkQuery = '(prefers-color-scheme: dark)';

// Storage can be missing or blocked (private windows, disabled site data), so every access is guarded.
function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(storageKey);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.(darkQuery).matches ? 'dark' : 'light';
}

// Follows the operating system until the person picks a theme, then remembers their pick.
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => savedTheme() ?? systemTheme());
  const [chosen, setChosen] = useState(() => savedTheme() !== null);

  // A layout effect runs before the browser paints, so the page never flashes the other theme.
  // styles.css reads data-theme on <html>.
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Until the person chooses, keep up with the operating system switching between light and dark.
  useEffect(() => {
    if (chosen || !window.matchMedia) return;
    const query = window.matchMedia(darkQuery);
    const update = () => setTheme(query.matches ? 'dark' : 'light');
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [chosen]);

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setChosen(true);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // The switch still works for this visit; it just isn't remembered.
    }
  }

  return { theme, toggleTheme };
}
