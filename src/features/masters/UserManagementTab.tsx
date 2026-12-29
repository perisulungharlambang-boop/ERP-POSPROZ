import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  ASSIGNABLE_USER_ROLES,
  deleteManagedUser,
  fetchManagedUsers,
  inviteManagedUser,
  setManagedUserActive,
  updateManagedUser,
  type ManagedUser,
} from '@/src/features/masters/users-api';
import { FeedbackBanner } from '@/src/features/shared/components/FeedbackBanner';
import type { Branch, UserRole } from '@/src/types/database';
import { extractPgError } from '@/src/lib/format';
import { ROLE_LABELS } from '@/src/features/auth/permissions';

interface UserManagementTabProps {
  branches: Branch[];
}

function getRoleLabel(role: UserRole): string {
  if (role === 'finance') return 'Finance (alias lama)';
  if (role === 'warehouse') return 'Warehouse (alias lama)';
  return ROLE_LABELS[role];
}

export function UserManagementTab({ branches }: UserManagementTabProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [drafts, setDrafts] = useState<
    Record<string, { role: UserRole; branch_id: string }>
  >({});
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('sales');
  const [branchId, setBranchId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isInviting, setIsInviting] = useState(false);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [accessTarget, setAccessTarget] = useState<ManagedUser | null>(null);
  const [changingAccessUserId, setChangingAccessUserId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  async function loadUsers() {
    setIsLoading(true);
    try {
      const managedUsers = await fetchManagedUsers();
      setUsers(managedUsers);
      setDrafts(
        Object.fromEntries(
          managedUsers.map((user) => [
            user.id,
            { role: user.role, branch_id: user.branch_id ?? '' },
          ]),
        ),
      );
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  async function handleInvite(event: FormEvent) {
    event.preventDefault();
    if (isInviting) return;
    setFeedback(null);
    setIsInviting(true);
    try {
      await inviteManagedUser({
        email,
        full_name: fullName,
        role,
        branch_id: branchId || null,
      });
      setEmail('');
      setFullName('');
      setRole('sales');
      setBranchId('');
      setFeedback({
        type: 'success',
        message: `Undangan akun untuk ${email.trim()} berhasil dikirim.`,
      });
      await loadUsers();
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setIsInviting(false);
    }
  }

  async function handleSave(user: ManagedUser) {
    const draft = drafts[user.id];
    if (!draft || savingUserId) return;
    setFeedback(null);
    setSavingUserId(user.id);
    try {
      await updateManagedUser({
        user_id: user.id,
        role: draft.role,
        branch_id: draft.branch_id || null,
      });
      setFeedback({
        type: 'success',
        message: `Role dan cabang untuk ${user.email ?? user.full_name} berhasil diperbarui.`,
      });
      await loadUsers();
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || deletingUserId) return;
    setFeedback(null);
    setDeletingUserId(deleteTarget.id);
    try {
      await deleteManagedUser(deleteTarget.id);
      setFeedback({
        type: 'success',
        message: `Akun ${deleteTarget.email ?? deleteTarget.full_name} berhasil dihapus.`,
      });
      setDeleteTarget(null);
      await loadUsers();
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setDeletingUserId(null);
    }
  }

  async function handleAccessChange() {
    if (!accessTarget || changingAccessUserId) return;
    const shouldActivate = !accessTarget.is_active;
    setFeedback(null);
    setChangingAccessUserId(accessTarget.id);
    try {
      await setManagedUserActive(accessTarget.id, shouldActivate);
      setFeedback({
        type: 'success',
        message: shouldActivate
          ? `Akun ${accessTarget.email ?? accessTarget.full_name} berhasil diaktifkan.`
          : `Akun ${accessTarget.email ?? accessTarget.full_name} dinonaktifkan; profil dan riwayat tetap disimpan.`,
      });
      setAccessTarget(null);
      await loadUsers();
    } catch (error) {
      setFeedback({ type: 'error', message: extractPgError(error) });
    } finally {
      setChangingAccessUserId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-900">
        Pengguna menerima undangan melalui email dan membuat password sendiri. Fungsi
        Edge <span className="font-mono">manage-users</span> harus di-deploy ke project
        Supabase untuk menggunakan pengelolaan ini.
      </div>

      {feedback && (
        <FeedbackBanner
          type={feedback.type}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={(event) => void handleInvite(event)}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 xl:col-span-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Undang Akun</h2>
            <p className="mt-1 text-xs text-slate-500">
              Tautan pengaturan password dikirim oleh Supabase Auth.
            </p>
          </div>
          <label className="block text-xs font-medium text-slate-600">
            Nama lengkap
            <input
              required
              minLength={2}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              className="mt-1 block h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Email
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="mt-1 block h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Role
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as UserRole)}
              className="mt-1 block h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            >
              {ASSIGNABLE_USER_ROLES.map((option) => (
                <option key={option} value={option}>{getRoleLabel(option)}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Cabang
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="mt-1 block h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            >
              <option value="">Tanpa cabang</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.code} — {branch.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            disabled={isInviting}
            className="h-9 w-full rounded-lg bg-teal-700 text-xs font-medium text-white hover:bg-teal-800 disabled:bg-slate-300"
          >
            {isInviting ? 'Mengirim undangan...' : 'Kirim Undangan'}
          </button>
        </form>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white xl:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Akun Terdaftar</h2>
              <p className="mt-1 text-xs text-slate-500">
                Perubahan role berlaku setelah akun memuat ulang sesi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadUsers()}
              disabled={isLoading}
              aria-label="Muat ulang daftar akun"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 text-xs font-medium text-slate-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Perbarui
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
                  <th className="px-4 py-2.5">Pengguna</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Cabang</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">Memuat akun...</td></tr>
                ) : users.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">Belum ada profil pengguna.</td></tr>
                ) : users.map((user) => {
                  const draft = drafts[user.id] ?? {
                    role: user.role,
                    branch_id: user.branch_id ?? '',
                  };
                  const changed =
                    draft.role !== user.role ||
                    draft.branch_id !== (user.branch_id ?? '');
                  return (
                    <tr key={user.id}>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-slate-900">{user.full_name}</div>
                        <div className="mt-0.5 text-xs text-slate-500">{user.email ?? user.id}</div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={draft.role}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [user.id]: { ...draft, role: event.target.value as UserRole },
                            }))
                          }
                          aria-label={`Role untuk ${user.full_name}`}
                          className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                        >
                          {ASSIGNABLE_USER_ROLES.map((option) => (
                            <option key={option} value={option}>{getRoleLabel(option)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={draft.branch_id}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [user.id]: { ...draft, branch_id: event.target.value },
                            }))
                          }
                          aria-label={`Cabang untuk ${user.full_name}`}
                          className="h-8 max-w-48 rounded-md border border-slate-300 bg-white px-2 text-xs"
                        >
                          <option value="">Tanpa cabang</option>
                          {branches.map((branch) => (
                            <option key={branch.id} value={branch.id}>{branch.name}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className={user.is_active ? 'text-emerald-700' : 'text-red-700'}>
                          {user.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={
                              !changed ||
                              savingUserId !== null ||
                              deletingUserId !== null ||
                              changingAccessUserId !== null
                            }
                            onClick={() => void handleSave(user)}
                            className="h-8 rounded-md bg-teal-700 px-2.5 text-xs font-medium text-white disabled:bg-slate-300"
                          >
                            {savingUserId === user.id ? 'Menyimpan...' : 'Simpan'}
                          </button>
                          {user.role === 'owner' ? (
                            <span className="text-[11px] text-slate-500">
                              Owner dikelola di Supabase
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={
                                  savingUserId !== null ||
                                  deletingUserId !== null ||
                                  changingAccessUserId !== null
                                }
                                onClick={() => setAccessTarget(user)}
                                className="h-8 rounded-md border border-slate-300 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              >
                                {user.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              <button
                                type="button"
                                disabled={
                                  savingUserId !== null ||
                                  deletingUserId !== null ||
                                  changingAccessUserId !== null
                                }
                                onClick={() => setDeleteTarget(user)}
                                className="h-8 rounded-md border border-red-200 px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                Hapus
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="presentation"
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-user-title"
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 id="delete-user-title" className="text-base font-semibold text-slate-900">
              Hapus akun secara permanen?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Akun <strong>{deleteTarget.email ?? deleteTarget.full_name}</strong> akan
              dihapus dari Supabase Auth dan profilnya. Tindakan ini tidak dapat dibatalkan.
            </p>
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">
              Jika profil terhubung ke riwayat audit atau transaksi, Supabase akan menolak
              penghapusan. Gunakan Nonaktifkan untuk memblokir login sambil mempertahankan
              riwayat. Akun Owner hanya dapat dihapus dari Supabase.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingUserId !== null}
                onClick={() => setDeleteTarget(null)}
                className="h-9 rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingUserId !== null}
                onClick={() => void handleDelete()}
                className="h-9 rounded-lg bg-red-700 px-4 text-xs font-medium text-white hover:bg-red-800 disabled:bg-slate-300"
              >
                {deletingUserId ? 'Menghapus...' : 'Hapus permanen'}
              </button>
            </div>
          </section>
        </div>
      )}

      {accessTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="presentation"
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="change-user-access-title"
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h2 id="change-user-access-title" className="text-base font-semibold text-slate-900">
              {accessTarget.is_active ? 'Nonaktifkan akun?' : 'Aktifkan akun?'}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {accessTarget.is_active
                ? `Akun ${accessTarget.email ?? accessTarget.full_name} tidak dapat login lagi. Profil dan riwayat audit tetap disimpan.`
                : `Akun ${accessTarget.email ?? accessTarget.full_name} dapat login kembali dengan role dan cabang saat ini.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={changingAccessUserId !== null}
                onClick={() => setAccessTarget(null)}
                className="h-9 rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={changingAccessUserId !== null}
                onClick={() => void handleAccessChange()}
                className={`h-9 rounded-lg px-4 text-xs font-medium text-white disabled:bg-slate-300 ${
                  accessTarget.is_active
                    ? 'bg-amber-700 hover:bg-amber-800'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {changingAccessUserId
                  ? 'Menyimpan...'
                  : accessTarget.is_active
                    ? 'Nonaktifkan akun'
                    : 'Aktifkan akun'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
