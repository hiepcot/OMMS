import { createContext, useContext, useState } from 'react'
import lo from './lo'
import vi from './vi'
import en from './en'

const LANGS = { en, vi, lo }
const LANG_NAMES = { en: 'English', vi: 'Tiếng Việt', lo: 'ພາສາລາວ' }
const LANG_FLAGS = { en: '🇺🇸', vi: '🇻🇳', lo: '🇱🇦' }

const I18nContext = createContext(null)

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('vault_lang') || 'en')
  const translations = LANGS[lang] || LANGS.en
  
  function t(path) {
    if (!path) return ''
    const keys = path.split('.')
    let val = translations
    for (const key of keys) {
      val = val?.[key]
      if (val === undefined) return path
    }
    return val
  }

  // Attach properties for backward compatibility with t.key.subKey
  Object.assign(t, translations)

  function changeLang(l) {
    localStorage.setItem('vault_lang', l)
    setLang(l)
  }

  return (
    <I18nContext.Provider value={{ t, lang, changeLang, LANG_NAMES, LANG_FLAGS }}>
      {children}
    </I18nContext.Provider>
  )
}

export function useI18n() {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used within I18nProvider')
  return ctx
}
