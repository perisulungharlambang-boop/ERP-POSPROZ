import { useState, type FormEvent } from 'react';
import {
  ShieldAlert,
  Lock,
  LogOut,
  Database,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  Settings2,
  Trash2,
} from 'lucide-react';
import {
  sendPasswordResetEmail,
  signInWithEmail,
  updatePassword,
} from '@/src/features/auth/api';
import { extractPgError } from '@/src/lib/format';
import {
  getSupabaseHostLabel,
  saveByokConfig,
  testSupabaseConnection,
  type ActiveSupabaseConfig,
} from '@/src/lib/supabase';

interface SupabaseConfigScreenProps {
  initialConfig?: ActiveSupabaseConfig | null;
  onSaved: () => void;
  onCancel?: () => void;
  onClear?: () => void;
}

export function SupabaseConfigScreen({
  initialConfig,
  onSaved,
  onCancel,
  onClear,
}: SupabaseConfigScreenProps) {
  const [url, setUrl] = useState(
    initialConfig?.source === 'byok' ? initialConfig.url : '',
  );
  const [anonKey, setAnonKey] = useState(
    initialConfig?.source === 'byok' ? initialConfig.anonKey : '',
  );
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testOkMsg, setTestOkMsg] = useState<string | null>(null);

  async function handleTest() {
    if (isTesting || isSaving) return;
    setErrorMsg(null);
    setTestOkMsg(null);
    setIsTesting(true);
    try {
      await testSupabaseConnection(url, anonKey);
      setTestOkMsg('Koneksi ke project Supabase berhasil dan anon key diterima.');
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsTesting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSaving || isTesting) return;
    setErrorMsg(null);
    setTestOkMsg(null);
    setIsSaving(true);
    try {
      await testSupabaseConnection(url, anonKey);
      saveByokConfig(url, anonKey);
      onSaved();
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-xl p-8">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">
              Konfigurasi Supabase (BYOK)
            </h1>
            <p className="text-sm text-slate-500">
              Hubungkan PosProz Distributor ke project Supabase Anda sendiri
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Masukkan URL Project dan <span className="font-mono text-xs text-slate-900">anon key</span> (atau publishable key) dari dashboard Supabase Anda. Kredensial disimpan hanya di browser ini (<span className="font-mono text-xs">localStorage</span>). Kunci <span className="font-mono text-xs text-red-700">service_role</span> akan ditolak otomatis.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="byok-url"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Supabase Project URL
            </label>
            <input
              id="byok-url"
              type="url"
              required
              autoComplete="off"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setTestOkMsg(null);
              }}
              placeholder="https://xxxxxxxxxxxx.supabase.co"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
          </div>

          <div>
            <label
              htmlFor="byok-anon-key"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Supabase Anon / Publishable Key
            </label>
            <div className="relative">
              <input
                id="byok-anon-key"
                type={showKey ? 'text' : 'password'}
                required
                autoComplete="off"
                value={anonKey}
                onChange={(e) => {
                  setAnonKey(e.target.value);
                  setTestOkMsg(null);
                }}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
              <button
                type="button"
                aria-label={showKey ? 'Sembunyikan key' : 'Tampilkan key'}
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showKey ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 break-words"
            >
              {errorMsg}
            </div>
          )}

          {testOkMsg && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{testOkMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              disabled={isTesting || isSaving || !url.trim() || !anonKey.trim()}
              onClick={() => void handleTest()}
              className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-sm font-medium text-slate-700 whitespace-nowrap"
            >
              {isTesting ? 'Menguji...' : 'Uji Koneksi'}
            </button>
            <button
              type="submit"
              disabled={isSaving || isTesting}
              className="flex-1 h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>{isSaving ? 'Memverifikasi & menyimpan...' : 'Simpan & Lanjutkan'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {(onCancel || (onClear && initialConfig?.source === 'byok')) && (
            <div className="flex items-center justify-between pt-4 border-t border-slate-200">
              {onClear && initialConfig?.source === 'byok' ? (
                <button
                  type="button"
                  onClick={onClear}
                  className="text-xs font-medium text-red-700 hover:underline inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Konfigurasi BYOK</span>
                </button>
              ) : (
                <span />
              )}
              {onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Kembali
                </button>
              )}
            </div>
          )}
        </form>

        <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
          Pastikan schema SQL Draft-7 Final sudah dijalankan di project Supabase tersebut sebelum masuk.
        </div>
      </div>
    </div>
  );
}

interface LoginScreenProps {
  activeConfig: ActiveSupabaseConfig;
  onSuccess: () => void;
  onOpenConfig: () => void;
}

export function LoginScreen({
  activeConfig,
  onSuccess,
  onOpenConfig,
}: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isLoading) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      await signInWithEmail(email, password);
      onSuccess();
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsLoading(false);
    }
  }

  async function handlePasswordReset() {
    if (isLoading || isSendingReset) return;
    setErrorMsg(null);
    setResetNotice(null);
    if (!email.trim()) {
      setErrorMsg('Masukkan email akun Anda terlebih dahulu.');
      return;
    }

    setIsSendingReset(true);
    try {
      await sendPasswordResetEmail(email);
      setResetNotice(
        'Jika email terdaftar, tautan untuk mengatur ulang password akan dikirim. Periksa juga folder spam.',
      );
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsSendingReset(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            PosProz Distributor
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Masuk menggunakan akun operasional terdaftar untuk mengakses modul
            sesuai peran Anda.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              placeholder="operator@perusahaan.co.id"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
            <div className="mt-1.5 text-right">
              <button
                type="button"
                disabled={isLoading || isSendingReset}
                onClick={() => void handlePasswordReset()}
                className="text-xs font-medium text-teal-700 hover:underline disabled:opacity-50"
              >
                {isSendingReset ? 'Mengirim tautan...' : 'Lupa password?'}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 break-words"
            >
              {errorMsg}
            </div>
          )}

          {resetNotice && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900"
            >
              {resetNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || isSendingReset}
            className="w-full h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            {isLoading ? (
              <span>Memproses masuk...</span>
            ) : (
              <>
                <span>Masuk</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-mono truncate" title={activeConfig.url}>
            {getSupabaseHostLabel(activeConfig.url)}
          </span>
          <button
            type="button"
            onClick={onOpenConfig}
            className="text-teal-700 hover:underline font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Ubah Supabase</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface PasswordRecoveryScreenProps {
  onCompleted: () => void;
}

export function PasswordRecoveryScreen({
  onCompleted,
}: PasswordRecoveryScreenProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isSaving) return;
    setErrorMsg(null);
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak sama.');
      return;
    }

    setIsSaving(true);
    try {
      await updatePassword(password);
      onCompleted();
    } catch (err) {
      setErrorMsg(extractPgError(err));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          Buat password baru
        </h1>
        <p className="text-sm text-slate-500 mt-1 mb-6">
          Atur password baru untuk akun operasional Anda.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Password baru
            </label>
            <input
              id="new-password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
          </div>
          <div>
            <label
              htmlFor="confirm-new-password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Ulangi password baru
            </label>
            <input
              id="confirm-new-password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
          </div>
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 break-words"
            >
              {errorMsg}
            </div>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="w-full h-10 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-sm font-medium"
          >
            {isSaving ? 'Menyimpan...' : 'Simpan password baru'}
          </button>
        </form>
      </div>
    </div>
  );
}

interface AccountInactiveScreenProps {
  email?: string;
  reason?: string;
  onSignOut: () => void;
  onOpenConfig: () => void;
}

export function AccountInactiveScreen({
  email,
  reason,
  onSignOut,
  onOpenConfig,
}: AccountInactiveScreenProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8 text-center">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto mb-5">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900">
          Akun belum diaktifkan
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          {reason ??
            'Profil operasional untuk akun ini tidak ditemukan atau sedang dinonaktifkan. Hubungi owner atau admin untuk mengaktifkan akses role Anda.'}
        </p>
        {email && (
          <p className="mt-3 text-xs font-mono text-slate-500">{email}</p>
        )}
        <div className="mt-6 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={onSignOut}
            className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar</span>
          </button>
          <button
            type="button"
            onClick={onOpenConfig}
            className="h-10 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-2"
          >
            <Settings2 className="w-4 h-4" />
            <span>Ubah Supabase</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface AccessDeniedViewProps {
  moduleName: string;
  roleLabel: string;
}

export function AccessDeniedView({
  moduleName,
  roleLabel,
}: AccessDeniedViewProps) {
  return (
    <div className="max-w-lg mx-auto my-12 bg-white border border-slate-200 rounded-xl p-8 text-center">
      <div className="w-11 h-11 rounded-lg bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mx-auto mb-4">
        <ShieldAlert className="w-5 h-5" />
      </div>
      <h2 className="text-lg font-semibold text-slate-900">Akses Ditolak</h2>
      <p className="text-sm text-slate-600 mt-2">
        Peran <span className="font-medium text-slate-900">{roleLabel}</span>{' '}
        tidak memiliki izin untuk membuka modul{' '}
        <span className="font-medium text-slate-900">{moduleName}</span>.
      </p>
      <p className="text-xs text-slate-500 mt-3">
        Pembatasan tetap ditegakkan oleh pemeriksaan peran di dalam RPC
        database.
      </p>
    </div>
  );
}
