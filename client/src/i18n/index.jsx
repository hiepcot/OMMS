import { createContext, useContext, useState } from 'react'
import en from './en'
import vi from './vi'
import la from './la'

const LANGS = { en, vi, la }
const LANG_NAMES = { en: 'English', vi: 'Tiếng Việt', la: 'ພາສາລາວ' }
const LANG_FLAGS = { en: '🇺🇸', vi: '🇻🇳', la: '🇱🇦' }

const I18nContext = createContext(null)

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('vault_lang') || 'en')
  const t = LANGS[lang] || LANGS.en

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
