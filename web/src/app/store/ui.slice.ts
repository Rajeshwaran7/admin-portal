import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { APP_CONSTANTS } from '@/config/constants';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ToastVariant = 'default' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs?: number;
}

export interface UiState {
  theme: ThemeMode;
  sidebarOpen: boolean;
  sidebarCollapsed: boolean;
  toasts: ToastItem[];
}

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'system';
  try {
    const stored = window.localStorage.getItem(APP_CONSTANTS.THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

const initialState: UiState = {
  theme: getInitialTheme(),
  sidebarOpen: false,
  sidebarCollapsed: false,
  toasts: [],
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setTheme(state, action: PayloadAction<ThemeMode>) {
      state.theme = action.payload;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(APP_CONSTANTS.THEME_STORAGE_KEY, action.payload);
        } catch {
          // Ignore
        }
      }
    },
    setSidebarOpen(state, action: PayloadAction<boolean>) {
      state.sidebarOpen = action.payload;
    },
    toggleSidebarCollapsed(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    pushToast(state, action: PayloadAction<Omit<ToastItem, 'id'> & { id?: string }>) {
      const id =
        action.payload.id ??
        (typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`);
      state.toasts.push({
        id,
        title: action.payload.title,
        description: action.payload.description,
        variant: action.payload.variant,
        durationMs: action.payload.durationMs ?? 4500,
      });
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
  },
});

export const { setTheme, setSidebarOpen, toggleSidebarCollapsed, pushToast, dismissToast } =
  uiSlice.actions;
export const uiReducer = uiSlice.reducer;
