import { createContext, useContext, useEffect, useState, ReactNode } from 'react';

/** "system" (the default) follows the device's light/dark setting live. */
type Theme = 'dark' | 'light' | 'system';

interface ThemeContextType {
  /** What the person chose. */
  theme: Theme;
  /** What is on screen now. */
  resolvedTheme: 'dark' | 'light';
  setTheme: (theme: Theme) => void;
  /**
   * Quick switch to the other appearance. If that is what the device uses,
   * go back to following the device instead of pinning it.
   */
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

interface ThemeProviderProps {
  children: ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
}

const media = () => window.matchMedia('(prefers-color-scheme: dark)');
const systemTheme = (): 'dark' | 'light' => (media().matches ? 'dark' : 'light');

function readStored(key: string): Theme | null {
  try {
    const v = localStorage.getItem(key);
    return v === 'dark' || v === 'light' || v === 'system' ? v : null;
  } catch {
    return null;
  }
}

export const ThemeProvider = ({
  children,
  defaultTheme = 'system',
  storageKey = 'vite-ui-theme',
}: ThemeProviderProps) => {
  const [theme, setThemeState] = useState<Theme>(() => readStored(storageKey) ?? defaultTheme);
  const [system, setSystem] = useState<'dark' | 'light'>(systemTheme);

  // Follow the device while the page is open (e.g. automatic dark at night).
  useEffect(() => {
    const mq = media();
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = theme === 'system' ? system : theme;

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(resolvedTheme);
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  const setTheme = (next: Theme) => {
    try {
      if (next === 'system') localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, next);
    } catch {
      /* storage blocked: the choice lasts for this visit */
    }
    setThemeState(next);
  };

  const toggleTheme = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next === system ? 'system' : next);
  };

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};
