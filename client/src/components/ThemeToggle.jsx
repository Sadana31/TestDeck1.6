import { t } from '../i18n/index.js';
import { useDark } from '../theme.js';
import Icon from './Icon.jsx';

// Light / dark switch. Used in the header and on the login screen.
export default function ThemeToggle({ className = '', onPage = false }) {
  const [dark, setDark] = useDark();
  const label = dark ? t('theme.toLight') : t('theme.toDark');
  return (
    <button type="button" onClick={() => setDark(!dark)} title={label} aria-label={label} aria-pressed={dark}
      className={`grid h-9 w-9 place-items-center rounded-full transition-colors ${onPage ? 'text-slate-600 hover:bg-slate-200/70' : 'hover:bg-[var(--header-hover)]'} ${className}`}>
      <Icon name={dark ? 'sun' : 'moon'} size={18} />
    </button>
  );
}
