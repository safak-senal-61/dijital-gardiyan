import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import { useSettingsStore, type Language } from '@/store/useSettingsStore';

import en from './locales/en.json';
import tr from './locales/tr.json';

export const resources = { tr: { translation: tr }, en: { translation: en } } as const;

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources,
    lng: useSettingsStore.getState().language,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });
}

useSettingsStore.subscribe((state, prev) => {
  if (state.language !== prev.language) void i18n.changeLanguage(state.language);
});

export function setLanguage(language: Language) {
  useSettingsStore.getState().setLanguage(language);
}

export default i18n;
