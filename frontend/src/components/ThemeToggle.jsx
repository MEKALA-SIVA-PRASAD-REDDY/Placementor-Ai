import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

export const ThemeToggle = ({ showLabel = false, className = '' }) => {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface text-ink/80 hover:bg-surface-secondary hover:text-ink transition-colors min-h-[40px] ${
        showLabel ? 'px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0' : 'w-10 h-10'
      } ${className}`}
    >
      {isDark ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
      {showLabel && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
};
