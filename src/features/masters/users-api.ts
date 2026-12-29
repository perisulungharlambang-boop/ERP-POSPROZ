import { getSupabase } from '@/src/lib/supabase';
import type { Profile, UserRole } from '@/src/types/database';

export const ASSIGNABLE_USER_ROLES: UserRole[] = [
  'owner',
  'admin',
  'accounting',
  'finance',
  'gudang',
  'warehouse',
  'sales',
  'collector',
];

export interface ManagedUser extends Pick<
  Profile,
  'id' | 'full_name' | 'role' | 'branch_id' | 'is_active'
> {
  email: string | null;
}

interface ManageUsersResponse {
  users?: ManagedUser[];
}

async function invokeManageUsers(
  body: Record<string, unknown>,
): Promise<ManageUsersResponse> {
  const { data, error } = await getSupabase().functions.invoke<ManageUsersResponse>(
    'manage-users',
    { body },
  );
  if (error) {
    if (error.context instanceof Response) {
      const responseText = await error.context.clone().text();
      if (responseText) {
        let errorBody: { error?: unknown };
        try {
          errorBody = JSON.parse(responseText) as { error?: unknown };
        } catch {
          throw new Error(responseText);
        }
        if (typeof errorBody.error === 'string') {
          throw new Error(errorBody.error);
        }
      }
    }
    throw new Error(error.message);
  }
  if (!data) throw new Error('Function pengelolaan akun tidak mengembalikan data.');
  return data;
}

export async function fetchManagedUsers(): Promise<ManagedUser[]> {
  const result = await invokeManageUsers({ action: 'list' });
  if (!Array.isArray(result.users)) {
    throw new Error('Respons daftar akun dari server tidak valid.');
  }
  return result.users;
}

export async function inviteManagedUser(input: {
  email: string;
  full_name: string;
  role: UserRole;
  branch_id: string | null;
}): Promise<void> {
  await invokeManageUsers({ action: 'invite', ...input });
}

export async function updateManagedUser(input: {
  user_id: string;
  role: UserRole;
  branch_id: string | null;
}): Promise<void> {
  await invokeManageUsers({ action: 'update', ...input });
}

export async function deleteManagedUser(userId: string): Promise<void> {
  await invokeManageUsers({ action: 'delete', user_id: userId });
}

export async function setManagedUserActive(
  userId: string,
  isActive: boolean,
): Promise<void> {
  await invokeManageUsers({
    action: 'set_active',
    user_id: userId,
    is_active: isActive,
  });
}

