import { useI18n, Locale } from '../locales'

const LanguageSwitch = () => {
  const { locale, setLocale } = useI18n()

  const toggleLanguage = () => {
    const newLocale: Locale = locale === 'zh-CN' ? 'en-US' : 'zh-CN'
    setLocale(newLocale)
  }

  return (
    <button
      className="language-switch"
      onClick={toggleLanguage}
      title={locale === 'zh-CN' ? 'Switch to English' : '切换到中文'}
    >
      <span className="lang-icon">🌐</span>
      <span className="lang-text">
        {locale === 'zh-CN' ? '中文' : 'EN'}
      </span>
    </button>
  )
}

export default LanguageSwitch
