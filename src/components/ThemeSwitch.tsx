import { useTheme } from '../theme'
import { useI18n } from '../locales'

const ThemeSwitch = () => {
  const { theme, toggleTheme } = useTheme()
  const { t } = useI18n()

  return (
    <button
      className="theme-switch"
      onClick={toggleTheme}
      title={theme === 'dark' ? t('settings.light') || '浅色' : t('settings.dark') || '深色'}
    >
      <span className="theme-icon">{theme === 'dark' ? '☀️' : '🌙'}</span>
      <span className="theme-text">
        {theme === 'dark' ? (t('settings.light') || '浅色') : (t('settings.dark') || '深色')}
      </span>
    </button>
  )
}

export default ThemeSwitch
