import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const allowedRoles = [
  'owner',
  'admin',
  'accounting',
  'finance',
  'gudang',
  'warehouse',
  'sales',
  'collector',
] as const;

type AllowedRole = (typeof allowedRoles)[number];

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function parseBranchId(value: unknown): { branchId: string | null; error?: string } {
  if (value === undefined || value === null || value === '') {
    return { branchId: null };
  }
  if (typeof value !== 'string') {
    return { branchId: null, error: 'ID cabang harus berupa teks.' };
  }
  return { branchId: value };
}

interface ManageRequest {
  action?: unknown;
  email?: unknown;
  full_name?: unknown;
  role?: unknown;
  branch_id?: unknown;
  user_id?: unknown;
  is_active?: unknown;
}

function respond(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isRole(value: unknown): value is AllowedRole {
  return typeof value === 'string' && allowedRoles.includes(value as AllowedRole);
}

async function branchExists(
  adminClient: ReturnType<typeof createClient>,
  branchId: string | null,
): Promise<{ exists: boolean; error?: string }> {
  if (branchId === null) return { exists: true };
  const { data, error } = await adminClient
    .from('branches')
    .select('id')
    .eq('id', branchId)
    .maybeSingle();
  if (error) return { exists: false, error: error.message };
  return { exists: data !== null };
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return respond({ error: 'Metode request tidak didukung.' }, 405);
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) {
    return respond({ error: 'Sesi login diperlukan.' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return respond({ error: 'Konfigurasi rahasia Supabase Edge Function belum lengkap.' }, 500);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await callerClient.auth.getUser();
  if (authError || !authData.user) {
    return respond({ error: 'Sesi login tidak valid atau sudah kedaluwarsa.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerProfile, error: profileError } = await adminClient
    .from('profiles')
    .select('role, is_active')
    .eq('id', authData.user.id)
    .maybeSingle();
  if (profileError) {
    return respond({ error: `Gagal memeriksa profil Owner: ${profileError.message}` }, 500);
  }
  if (!callerProfile?.is_active || callerProfile.role !== 'owner') {
    return respond({ error: 'Hanya akun Owner aktif yang dapat mengelola pengguna.' }, 403);
  }

  let body: ManageRequest;
  try {
    body = await request.json() as ManageRequest;
  } catch {
    return respond({ error: 'Isi request bukan JSON yang valid.' }, 400);
  }

  if (body.action === 'list') {
    const { data: profiles, error: usersError } = await adminClient
      .from('profiles')
      .select('id, full_name, role, branch_id, is_active')
      .order('full_name');
    if (usersError) {
      return respond({ error: `Gagal memuat profil pengguna: ${usersError.message}` }, 500);
    }

    const authUsers = [];
    const pageSize = 500;
    for (let page = 1; ; page += 1) {
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: pageSize });
      if (error) {
        return respond({ error: `Gagal memuat email pengguna: ${error.message}` }, 500);
      }
      if (!data) {
        return respond({ error: 'Supabase tidak mengembalikan daftar akun.' }, 502);
      }
      authUsers.push(...data.users);
      if (data.users.length < pageSize) break;
    }

    const emailById = new Map(authUsers.map((user) => [user.id, user.email ?? null]));
    return respond({
      users: (profiles ?? []).map((profile) => ({
        ...profile,
        email: emailById.get(profile.id) ?? null,
      })),
    });
  }

  if (body.action === 'invite') {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const branchInput = parseBranchId(body.branch_id);
    if (branchInput.error) return respond({ error: branchInput.error }, 400);
    const branchId = branchInput.branchId;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return respond({ error: 'Alamat email tidak valid.' }, 400);
    }
    if (fullName.length < 2 || fullName.length > 120) {
      return respond({ error: 'Nama lengkap wajib berisi 2 sampai 120 karakter.' }, 400);
    }
    if (!isRole(body.role)) {
      return respond({ error: 'Role yang dipilih tidak dikenal.' }, 400);
    }
    if (branchId !== null && !isUuid(branchId)) {
      return respond({ error: 'ID cabang tidak valid.' }, 400);
    }
    const branchCheck = await branchExists(adminClient, branchId);
    if (branchCheck.error) {
      return respond({ error: `Tidak dapat memeriksa cabang: ${branchCheck.error}` }, 500);
    }
    if (!branchCheck.exists) {
      return respond({ error: 'Cabang yang dipilih tidak ditemukan.' }, 400);
    }

    const { data: invited, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: fullName },
      });
    if (inviteError) {
      return respond({ error: `Undangan gagal dikirim: ${inviteError.message}` }, 400);
    }
    if (!invited.user) {
      return respond({ error: 'Supabase tidak mengembalikan akun hasil undangan.' }, 502);
    }

    const { error: upsertError } = await adminClient.from('profiles').upsert(
      {
        id: invited.user.id,
        full_name: fullName,
        role: body.role,
        branch_id: branchId,
        is_active: true,
      },
      { onConflict: 'id' },
    );
    if (upsertError) {
      return respond({
        error: `Undangan sudah dikirim, tetapi profil role gagal disimpan untuk user ${invited.user.id}: ${upsertError.message}`,
      }, 500);
    }

    return respond({ user_id: invited.user.id }, 201);
  }

  if (body.action === 'update') {
    const userId = typeof body.user_id === 'string' ? body.user_id : '';
    const branchInput = parseBranchId(body.branch_id);
    if (branchInput.error) return respond({ error: branchInput.error }, 400);
    const branchId = branchInput.branchId;
    if (!isUuid(userId)) {
      return respond({ error: 'ID pengguna tidak valid.' }, 400);
    }
    if (!isRole(body.role)) {
      return respond({ error: 'Role yang dipilih tidak dikenal.' }, 400);
    }
    if (branchId !== null && !isUuid(branchId)) {
      return respond({ error: 'ID cabang tidak valid.' }, 400);
    }
    const branchCheck = await branchExists(adminClient, branchId);
    if (branchCheck.error) {
      return respond({ error: `Tidak dapat memeriksa cabang: ${branchCheck.error}` }, 500);
    }
    if (!branchCheck.exists) {
      return respond({ error: 'Cabang yang dipilih tidak ditemukan.' }, 400);
    }

    const { data: target, error: targetError } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', userId)
      .maybeSingle();
    if (targetError) {
      return respond({ error: `Gagal memeriksa pengguna: ${targetError.message}` }, 500);
    }
    if (!target) return respond({ error: 'Profil pengguna tidak ditemukan.' }, 404);

    if (target.role === 'owner' && target.is_active && body.role !== 'owner') {
      const { data: activeOwners, error: ownersError } = await adminClient
        .from('profiles')
        .select('id')
        .eq('role', 'owner')
        .eq('is_active', true);
      if (ownersError) {
        return respond({ error: `Gagal memeriksa akun Owner aktif: ${ownersError.message}` }, 500);
      }
      if ((activeOwners ?? []).length <= 1) {
        return respond({ error: 'Role Owner terakhir tidak dapat diturunkan.' }, 409);
      }
    }

    const { error: updateError } = await adminClient
      .from('profiles')
      .update({ role: body.role, branch_id: branchId })
      .eq('id', userId);
    if (updateError) {
      return respond({ error: `Gagal memperbarui role pengguna: ${updateError.message}` }, 500);
    }
    return respond({ user_id: userId });
  }

  if (body.action === 'delete') {
    const userId = typeof body.user_id === 'string' ? body.user_id : '';
    if (!isUuid(userId)) {
      return respond({ error: 'ID pengguna tidak valid.' }, 400);
    }
    if (userId === authData.user.id) {
      return respond({ error: 'Owner tidak dapat menghapus akunnya sendiri dari aplikasi.' }, 409);
    }

    const { data: target, error: targetError } = await adminClient
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    if (targetError) {
      return respond({ error: `Gagal memeriksa pengguna: ${targetError.message}` }, 500);
    }
    if (!target) return respond({ error: 'Profil pengguna tidak ditemukan.' }, 404);
    if (target.role === 'owner') {
      return respond({
        error: 'Akun Owner hanya dapat dihapus langsung melalui Supabase.',
      }, 409);
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteError) {
      return respond({
        error: `Akun gagal dihapus oleh Supabase. Jika profil terkait riwayat audit/transaksi, pertahankan profil dan nonaktifkan aksesnya. Detail: ${deleteError.message}`,
      }, 409);
    }
    return respond({ user_id: userId });
  }

  if (body.action === 'set_active') {
    const userId = typeof body.user_id === 'string' ? body.user_id : '';
    if (!isUuid(userId)) {
      return respond({ error: 'ID pengguna tidak valid.' }, 400);
    }
    if (typeof body.is_active !== 'boolean') {
      return respond({ error: 'Status aktif harus berupa boolean.' }, 400);
    }

    const { data: target, error: targetError } = await adminClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', userId)
      .maybeSingle();
    if (targetError) {
      return respond({ error: `Gagal memeriksa pengguna: ${targetError.message}` }, 500);
    }
    if (!target) return respond({ error: 'Profil pengguna tidak ditemukan.' }, 404);
    if (target.role === 'owner') {
      return respond({ error: 'Akun Owner dikelola langsung melalui Supabase.' }, 409);
    }

    if (body.is_active === target.is_active) {
      return respond({ user_id: userId, is_active: target.is_active });
    }

    if (body.is_active) {
      const { error: authError } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: 'none',
      });
      if (authError) {
        return respond({ error: `Gagal mengaktifkan login akun: ${authError.message}` }, 500);
      }

      const { error: profileUpdateError } = await adminClient
        .from('profiles')
        .update({ is_active: true })
        .eq('id', userId);
      if (profileUpdateError) {
        const { error: rollbackError } = await adminClient.auth.admin.updateUserById(
          userId,
          { ban_duration: '876000h' },
        );
        const rollbackDetail = rollbackError
          ? ` Login juga gagal diblokir kembali: ${rollbackError.message}`
          : '';
        return respond({
          error: `Login sudah dibuka tetapi profil gagal diaktifkan: ${profileUpdateError.message}.${rollbackDetail}`,
        }, 500);
      }
    } else {
      const { error: profileUpdateError } = await adminClient
        .from('profiles')
        .update({ is_active: false })
        .eq('id', userId);
      if (profileUpdateError) {
        return respond({ error: `Gagal menonaktifkan profil: ${profileUpdateError.message}` }, 500);
      }

      const { error: authError } = await adminClient.auth.admin.updateUserById(userId, {
        ban_duration: '876000h',
      });
      if (authError) {
        const { error: rollbackError } = await adminClient
          .from('profiles')
          .update({ is_active: true })
          .eq('id', userId);
        const rollbackDetail = rollbackError
          ? ` Status profil juga gagal dipulihkan: ${rollbackError.message}`
          : '';
        return respond({
          error: `Profil sudah dinonaktifkan tetapi login gagal diblokir: ${authError.message}.${rollbackDetail}`,
        }, 500);
      }
    }

    return respond({ user_id: userId, is_active: body.is_active });
  }

  return respond({ error: 'Aksi pengelolaan pengguna tidak dikenal.' }, 400);
});
