import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { APP_CONSTANTS } from '@/config/constants';
import en from './locales/en.json';
import es from './locales/es.json';

function detectInitialLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(APP_CONSTANTS.LANGUAGE_STORAGE_KEY);
    if (saved === 'en' || saved === 'es') return saved;
  } catch {
    // Ignore
  }
  return 'en';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    es: { translation: es },
  },
  lng: detectInitialLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false, // React escapes JSX automatically
  },
});

export default i18n;
