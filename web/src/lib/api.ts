/* Client for the Rafiq backend (/api on the same site).
   Optional: the app keeps working fully offline without an account. */
import { create } from 'zustand';
import { inClaude } from './platform';

const TOKEN_KEY = 'rafiq-token';
const USER_KEY = 'rafiq-user';

export interface Account { id: string; email: string; name: string }
export interface Health { ok: boolean; ai: 'claude' | 'gemini' | null; voice: boolean; db: boolean }

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {}
};

export const useAccount = create<{ user: Account | null; health: Health | null }>(() => ({
  user: (() => {
    try {
      return JSON.parse(read(USER_KEY) || 'null');
    } catch {
      return null;
    }
  })(),
  health: null,
}));

export const token = () => read(TOKEN_KEY);

/* Inside the Rafiq for Windows app, the page can talk to the desktop character (window.rafiqDesktop,
   exposed only on this site). Same account for both, and a switch to show or hide her. */
export interface DeskState { visible: boolean; name: string; movement: 'walk' | 'stay'; version: string }
interface DeskBridge {
  setAccount(a: { token: string; user: Account } | null): Promise<boolean>;
  getAccount(): Promise<{ token: string; user: Account } | null>;
  getState(): Promise<DeskState | null>;
  set(p: Partial<Pick<DeskState, 'visible' | 'movement'>>): void;
  openPanel(tab?: string): void;
  synced(): void;
}
export const desk = (): DeskBridge | null => (typeof window !== 'undefined' && (window as any).rafiqDesktop) || null;
/** On start: share the sign-in both ways between the app and the character. */
export async function linkDesktop() {
  const d = desk();
  if (!d) return;
  const t = token(), u = useAccount.getState().user;
  try {
    if (t && u) await d.setAccount({ token: t, user: u });
    else {
      const a = await d.getAccount();
      if (a && a.token && a.user) {
        write(TOKEN_KEY, a.token);
        write(USER_KEY, JSON.stringify(a.user));
        useAccount.setState({ user: a.user });
      }
    }
  } catch {}
}
export const loggedIn = () => !!token() && !!useAccount.getState().user;
export const backend = () => useAccount.getState().health;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const t = token();
  if (t) headers.set('Authorization', 'Bearer ' + t);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let res: Response;
  try {
    res = await fetch('/api/' + path, { ...init, headers });
  } catch {
    throw new ApiError(0, 'You seem to be offline.');
  }
  if (res.status === 401 && t) logout();
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    throw new ApiError(res.status, j?.error || 'Request failed.');
  }
  return (res.headers.get('content-type') || '').includes('json') ? res.json() : (res as any);
}

/** Detect whether this site has a backend (not inside claude.ai, not GitHub Pages). */
export async function detectBackend() {
  if (inClaude()) return null;
  try {
    const h = await api<Health>('health');
    // a static host answers with an HTML page; only a real JSON health reply counts
    if (h && typeof h === 'object' && (h as any).ok === true && typeof (h as any).db === 'boolean') {
      useAccount.setState({ health: h });
      return h;
    }
  } catch {}
  return null;
}

async function authed(path: string, body: unknown) {
  const r = await api<{ token: string; user: Account }>(path, { method: 'POST', body: JSON.stringify(body) });
  write(TOKEN_KEY, r.token);
  write(USER_KEY, JSON.stringify(r.user));
  useAccount.setState({ user: r.user });
  desk()?.setAccount({ token: r.token, user: r.user }).catch(() => {});
  return r.user;
}
export const signup = (name: string, email: string, password: string) => authed('auth/signup', { name, email, password });
export const login = (email: string, password: string) => authed('auth/login', { email, password });
export function logout() {
  write(TOKEN_KEY, null);
  write(USER_KEY, null);
  useAccount.setState({ user: null });
  desk()?.setAccount(null).catch(() => {});
}
export async function deleteAccount() {
  await api('me', { method: 'DELETE' });
  logout();
}

export const redeemCode = (code: string) => api<{ ok: boolean; amount: number; sparks: number }>('rewards/redeem', { method: 'POST', body: JSON.stringify({ code }) });

/** Same shape as the artifact db collection used by sync.ts, backed by /api/sync. */
export const serverCollection = {
  async get() {
    const { docs } = await api<{ docs: { key: string; json: string; updatedAt: number }[] }>('sync');
    return { docs: docs.map((d) => ({ id: d.key, data: () => ({ json: d.json, updatedAt: d.updatedAt }) })) };
  },
  doc(key: string) {
    return {
      set: (v: { json: string; updatedAt: number }) => api('sync/' + encodeURIComponent(key), { method: 'PUT', body: JSON.stringify(v) }),
      delete: () => api('sync/' + encodeURIComponent(key), { method: 'DELETE' }),
    };
  },
};
