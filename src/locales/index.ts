import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import zhCN from './zh-CN.json'
import enUS from './en-US.json'

export type Locale = 'zh-CN' | 'en-US'

export type Translations = typeof zhCN

interface I18nState {
  locale: Locale
  translations: Translations
  setLocale: (locale: Locale) => void
  t: (key: string, params?: Record<string, string>) => string
}

const locales: Record<Locale, Translations> = {
  'zh-CN': zhCN,
  'en-US': enUS
}

// Helper function to get nested value from object
function getNestedValue(obj: any, path: string): string | undefined {
  const keys = path.split('.')
  let current = obj

  for (const key of keys) {
    if (current && typeof current === 'object' && key in current) {
      current = current[key]
    } else {
      return undefined
    }
  }

  return typeof current === 'string' ? current : undefined
}

// Helper function to replace params in string
function replaceParams(str: string, params?: Record<string, string>): string {
  if (!params) return str

  return Object.entries(params).reduce(
    (result, [key, value]) => result.replace(new RegExp(`{{${key}}}`, 'g'), value),
    str
  )
}

export const useI18n = create<I18nState>()(
  persist(
    (set, get) => ({
      locale: 'zh-CN',
      translations: zhCN,

      setLocale: (locale: Locale) => {
        set({
          locale,
          translations: locales[locale]
        })
        window.electronAPI?.userSettings?.set('locale', locale)
      },

      t: (key: string, params?: Record<string, string>): string => {
        const { translations } = get()
        const value = getNestedValue(translations, key)

        if (value === undefined) {
          console.warn(`Translation key not found: ${key}`)
          return key
        }

        return replaceParams(value, params)
      }
    }),
    {
      name: 'baxcodehub-locale',
      partialize: (state) => ({ locale: state.locale })
    }
  )
)

// Initialize translations based on saved locale
const savedLocale = useI18n.getState().locale
useI18n.getState().setLocale(savedLocale)

export default useI18n
