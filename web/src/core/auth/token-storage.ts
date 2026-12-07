export interface TokenPair {
  accessToken: string;
  refreshToken?: string;
}

/**
 * Adapter interface abstracting token storage strategy.
 * - MemoryTokenStorage keeps access tokens solely in JS heap (mitigates XSS token exfiltration).
 * - SessionTokenStorage optionally stores refresh tokens in sessionStorage when `bearer` mode is used.
 * - Cookie mode keeps refresh tokens in HttpOnly, Secure cookies managed by the backend/proxy.
 */
export interface ITokenStorage {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  setTokens(tokens: TokenPair): void;
  clear(): void;
}

class MemoryAndSessionTokenStorage implements ITokenStorage {
  private accessToken: string | null = null;
  private readonly refreshKey = 'enterprise_refresh_token';

  constructor(private readonly persistRefreshInSession: boolean) {}

  getAccessToken(): string | null {
    return this.accessToken;
  }

  getRefreshToken(): string | null {
    if (!this.persistRefreshInSession) return null;
    try {
      return window.sessionStorage.getItem(this.refreshKey);
    } catch {
      return null;
    }
  }

  setTokens(tokens: TokenPair): void {
    this.accessToken = tokens.accessToken;
    if (this.persistRefreshInSession && tokens.refreshToken) {
      try {
        window.sessionStorage.setItem(this.refreshKey, tokens.refreshToken);
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    }
  }

  clear(): void {
    this.accessToken = null;
    if (this.persistRefreshInSession) {
      try {
        window.sessionStorage.removeItem(this.refreshKey);
      } catch {
        // Ignore
      }
    }
  }
}

export function createTokenStorage(authMode: 'bearer' | 'cookie'): ITokenStorage {
  return new MemoryAndSessionTokenStorage(authMode === 'bearer');
}
