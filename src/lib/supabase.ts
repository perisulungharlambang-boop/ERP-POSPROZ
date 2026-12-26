import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseByokConfig {
  url: string;
  anonKey: string;
}

export interface ActiveSupabaseConfig extends SupabaseByokConfig {
  source: 'byok' | 'env';
}

const BYOK_STORAGE_KEY = 'posproz_supabase_byok';

const envUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const envAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

function decodeJwtRole(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof decoded.role === 'string' ? decoded.role : null;
  } catch {
    return null;
  }
}

/**
 * Validates BYOK Supabase URL and anon/publishable key.
 * Strictly blocks service_role and secret keys per RULES.md §2.
 */
export function validateSupabaseByok(
  rawUrl: string,
  rawAnonKey: string,
): SupabaseByokConfig {
  const url = rawUrl.trim().replace(/\/+$/, '');
  const anonKey = rawAnonKey.trim();

  if (!url) {
    throw new Error('URL Project Supabase wajib diisi.');
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Format URL Supabase tidak valid. Contoh: https://abcxyz.supabase.co');
  }

  const isLocal =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) {
    throw new Error('URL Supabase wajib menggunakan HTTPS.');
  }

  if (!anonKey) {
    throw new Error('Supabase Anon Key wajib diisi.');
  }

  if (anonKey.startsWith('sb_secret_')) {
    throw new Error(
      'Dilarang menggunakan secret key (sb_secret_*). Masukkan hanya anon key atau publishable key.',
    );
  }

  const role = decodeJwtRole(anonKey);
  if (role === 'service_role') {
    throw new Error(
      'Dilarang menggunakan service_role key! Key ini melewati RLS. Masukkan hanya anon key.',
    );
  }

  return { url: parsed.origin, anonKey };
}

export function getStoredByokConfig(): SupabaseByokConfig | null {
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SupabaseByokConfig>;
    if (typeof parsed.url !== 'string' || typeof parsed.anonKey !== 'string') {
      return null;
    }
    return validateSupabaseByok(parsed.url, parsed.anonKey);
  } catch {
    return null;
  }
}

export function getActiveSupabaseConfig(): ActiveSupabaseConfig | null {
  const byok = getStoredByokConfig();
  if (byok) {
    return { ...byok, source: 'byok' };
  }
  if (envUrl.length > 0 && envAnonKey.length > 0) {
    try {
      const validated = validateSupabaseByok(envUrl, envAnonKey);
      return { ...validated, source: 'env' };
    } catch {
      return null;
    }
  }
  return null;
}

export function hasSupabaseConfig(): boolean {
  return getActiveSupabaseConfig() !== null;
}

export async function testSupabaseConnection(
  rawUrl: string,
  rawAnonKey: string,
): Promise<void> {
  const { url, anonKey } = validateSupabaseByok(rawUrl, rawAnonKey);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new Error(
        'Kunci tidak diterima oleh Supabase (401/403). Periksa kembali anon key Anda.',
      );
    }
    if (!res.ok) {
      throw new Error(
        `Supabase merespons status HTTP ${res.status}. Pastikan URL project benar.`,
      );
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Koneksi ke Supabase timeout (lebih dari 8 detik).');
    }
    throw err;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function saveByokConfig(
  rawUrl: string,
  rawAnonKey: string,
): SupabaseByokConfig {
  const validated = validateSupabaseByok(rawUrl, rawAnonKey);
  window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(validated));
  cachedClient = null;
  cachedKey = '';
  return validated;
}

export function clearByokConfig(): void {
  window.localStorage.removeItem(BYOK_STORAGE_KEY);
  cachedClient = null;
  cachedKey = '';
}

export function getSupabaseHostLabel(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function getSupabase(): SupabaseClient {
  const active = getActiveSupabaseConfig();
  if (!active) {
    throw new Error(
      'Konfigurasi Supabase belum diisi. Masukkan URL Project dan Anon Key melalui halaman konfigurasi BYOK.',
    );
  }

  const nextKey = `${active.url}::${active.anonKey}`;
  if (!cachedClient || cachedKey !== nextKey) {
    cachedClient = createClient(active.url, active.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    cachedKey = nextKey;
  }

  return cachedClient;
}
