export const APP_CONSTANTS = {
  DEFAULT_PAGE: 1,
  DEFAULT_PAGE_SIZE: 10,
  PAGE_SIZE_OPTIONS: [10, 20, 50, 100] as const,
  DEBOUNCE_MS: 350,
  THROTTLE_MS: 200,
  QUERY_STALE_TIME_MS: 30_000,
  QUERY_GC_TIME_MS: 5 * 60_000,
  THEME_STORAGE_KEY: 'enterprise_portal_theme',
  LANGUAGE_STORAGE_KEY: 'enterprise_portal_lang',
  CHUNK_SIZE_BYTES: 1024 * 1024, // 1 MB chunked upload size
} as const;
