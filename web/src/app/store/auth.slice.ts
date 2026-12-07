import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface AuthUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  isActive: boolean;
  roles: string[];
  permissions: string[];
  createdAt: string;
}

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthState {
  user: AuthUser | null;
  status: AuthStatus;
  sessionExpired: boolean;
  sessionRevocationReason: string | null;
}

const initialState: AuthState = {
  user: null,
  status: 'idle',
  sessionExpired: false,
  sessionRevocationReason: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthLoading(state) {
      state.status = 'loading';
    },
    setAuthenticatedUser(state, action: PayloadAction<AuthUser>) {
      state.user = action.payload;
      state.status = 'authenticated';
      state.sessionExpired = false;
      state.sessionRevocationReason = null;
    },
    clearAuthSession(
      state,
      action: PayloadAction<{ expired?: boolean; reason?: string } | undefined>,
    ) {
      state.user = null;
      state.status = 'unauthenticated';
      state.sessionExpired = Boolean(action.payload?.expired);
      state.sessionRevocationReason = action.payload?.reason ?? null;
    },
  },
});

export const { setAuthLoading, setAuthenticatedUser, clearAuthSession } = authSlice.actions;
export const authReducer = authSlice.reducer;
