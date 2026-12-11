import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';

import brandLogoUrl from './assets/brand-mark.svg';
import './theme.css';

export type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'stem86.theme';
const env = import.meta.env as Record<string, string | undefined>;

export const brandName = env.VITE_APP_TITLE?.trim() || '编程教学平台';
export const brandPrimary = env.VITE_APP_PRIMARY_COLOR?.trim() || '#2563eb';
export const brandLogo = env.VITE_APP_LOGO_URL?.trim() || brandLogoUrl;

let currentTheme: ThemeMode = 'light';
const listeners = new Set<() => void>();

function readStoredTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(mode: ThemeMode, persist: boolean) {
  currentTheme = mode;
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  root.style.setProperty('--brand-primary', brandPrimary);
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // The selected theme still applies for this session when storage is unavailable.
    }
  }
  listeners.forEach((listener) => listener());
}

export function initializeTheme() {
  applyTheme(readStoredTheme(), false);
}

export function setTheme(mode: ThemeMode) {
  applyTheme(mode, true);
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      applyTheme(event.newValue === 'dark' ? 'dark' : 'light', false);
    }
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useTheme() {
  const mode = useSyncExternalStore(
    subscribe,
    () => currentTheme,
    () => 'light' as const,
  );
  return {
    mode,
    setTheme,
    toggleTheme: () => setTheme(mode === 'dark' ? 'light' : 'dark'),
  };
}

export function BrandMark({
  className = '',
  size = 36,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <img
      alt=""
      className={className}
      height={size}
      src={brandLogo}
      width={size}
    />
  );
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { mode, toggleTheme } = useTheme();
  const dark = mode === 'dark';
  return (
    <button
      aria-label={dark ? '切换为浅色主题' : '切换为深色主题'}
      aria-pressed={dark}
      className={`platform-theme-toggle ${className}`.trim()}
      onClick={toggleTheme}
      title={dark ? '切换为浅色主题' : '切换为深色主题'}
      type="button"
    >
      {dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
