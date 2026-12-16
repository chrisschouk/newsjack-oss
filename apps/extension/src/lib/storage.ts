import type { User, GeneratedContent } from './types';
import { parseAuthConfig, type AuthConfig, type TokenPair } from './session';

const STORAGE_KEYS = {
  USER: 'newsjack_user',
  ACCESS_TOKEN: 'newsjack_access_token',
  REFRESH_TOKEN: 'newsjack_refresh_token',
  AUTH_CONFIG: 'newsjack_auth_config',
  RECENT_GENERATIONS: 'newsjack_recent_generations',
} as const;

export interface AuthHandoff {
  user: User;
  accessToken: string;
  refreshToken: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

class ChromeStorage {
  private async get<T>(key: string): Promise<T | null> {
    return new Promise((resolve) => {
      chrome.storage.local.get(key, (result) => {
        resolve(result[key] ?? null);
      });
    });
  }

  private async set(key: string, value: unknown): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.set({ [key]: value }, resolve);
    });
  }

  private async remove(keys: string | string[]): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.remove(keys, resolve);
    });
  }

  async getUser(): Promise<User | null> {
    return this.get<User>(STORAGE_KEYS.USER);
  }

  async getAccessToken(): Promise<string | null> {
    return this.get<string>(STORAGE_KEYS.ACCESS_TOKEN);
  }

  async getRefreshToken(): Promise<string | null> {
    return this.get<string>(STORAGE_KEYS.REFRESH_TOKEN);
  }

  // Sessions stored before 1.2.0 have no config and cannot refresh.
  async getAuthConfig(): Promise<AuthConfig | null> {
    return parseAuthConfig(await this.get<unknown>(STORAGE_KEYS.AUTH_CONFIG));
  }

  async setTokens(tokens: TokenPair): Promise<void> {
    await chrome.storage.local.set({
      [STORAGE_KEYS.ACCESS_TOKEN]: tokens.accessToken,
      [STORAGE_KEYS.REFRESH_TOKEN]: tokens.refreshToken,
    });
  }

  async saveSession(handoff: AuthHandoff): Promise<void> {
    const config = parseAuthConfig(handoff);
    await chrome.storage.local.set({
      [STORAGE_KEYS.USER]: handoff.user,
      [STORAGE_KEYS.ACCESS_TOKEN]: handoff.accessToken,
      [STORAGE_KEYS.REFRESH_TOKEN]: handoff.refreshToken,
    });
    if (config) await this.set(STORAGE_KEYS.AUTH_CONFIG, config);
    else await this.remove(STORAGE_KEYS.AUTH_CONFIG);
  }

  async clearSession(): Promise<void> {
    await this.remove([
      STORAGE_KEYS.USER,
      STORAGE_KEYS.ACCESS_TOKEN,
      STORAGE_KEYS.REFRESH_TOKEN,
      STORAGE_KEYS.AUTH_CONFIG,
    ]);
  }

  async getRecentGenerations(): Promise<GeneratedContent[]> {
    const value = await this.get<GeneratedContent[]>(STORAGE_KEYS.RECENT_GENERATIONS);
    return value ?? [];
  }

  async addRecentGeneration(generation: GeneratedContent): Promise<void> {
    const recent = await this.getRecentGenerations();
    const updated = [generation, ...recent].slice(0, 10);
    return this.set(STORAGE_KEYS.RECENT_GENERATIONS, updated);
  }

  async clearAll(): Promise<void> {
    return new Promise((resolve) => {
      chrome.storage.local.clear(resolve);
    });
  }
}

export const storage = new ChromeStorage();
