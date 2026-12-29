# PosProz Distributor

Aplikasi ERP operasional distributor untuk penjualan tunai dan kredit, pengiriman,
piutang, pembelian, retur, persediaan, dan akuntansi.

## Menjalankan aplikasi

Persyaratan: Node.js dan npm yang kompatibel dengan versi Vite di `package.json`.

```bash
npm install
npm run dev
```

Pemeriksaan proyek:

```bash
npm run lint
npm run build
```

## Menghubungkan Supabase

Saat aplikasi dibuka, masukkan URL project Supabase dan anon/publishable key pada
halaman konfigurasi BYOK. Gunakan project URL yang benar untuk perusahaan tersebut.
Konfigurasi BYOK disimpan di browser yang sedang digunakan, jadi browser atau
komputer lain perlu dikonfigurasi secara terpisah.

Jangan masukkan `service_role` key atau secret key ke aplikasi/browser. Kredensial
tersebut hanya boleh digunakan di server.

## Menyiapkan database Supabase baru

File [`supabase/setup.sql`](./supabase/setup.sql) menggabungkan skema Draft-7 dan
migrasi PosProz yang ada di repositori. File ini mencakup tabel, tipe data, fungsi
RPC, trigger, aturan RLS, serta data awal seperti cabang Pusat dan bagan akun.
Tabel/fungsi yang disiapkan untuk kebutuhan mendatang juga dipertahankan.

Gunakan file tersebut hanya pada **project Supabase baru dan kosong**:

1. Buat project baru di Supabase.
2. Buka **SQL Editor**, tempel seluruh isi `supabase/setup.sql`, lalu jalankan
   satu kali.
3. Buat akun Owner di **Authentication → Users**.
4. Buat profil Owner yang menghubungkan akun Auth tersebut ke `public.profiles`,
   melalui SQL Editor:

   ```sql
   insert into public.profiles (id, full_name, role, branch_id, is_active)
   select u.id, 'Owner', 'owner', b.id, true
   from auth.users u
   cross join public.branches b
   where u.email = 'owner@example.com'
     and b.code = 'PUSAT'
   on conflict (id) do update
   set full_name = excluded.full_name,
       role = excluded.role,
       branch_id = excluded.branch_id,
       is_active = true;
   ```

   Ganti `owner@example.com` dengan email akun Owner yang baru dibuat.
5. Hubungkan aplikasi ke URL project dan anon/publishable key-nya.

File setup membuat skema dan data awal; file ini tidak menyalin data transaksi,
tidak membuat akun Auth, dan tidak men-deploy Edge Function. Jangan jalankan pada
database yang sudah berisi data atau jalankan ulang tanpa memahami dampaknya.

Draft-7 memiliki kebijakan RLS umum untuk semua profil aktif pada sejumlah tabel.
Tinjau akses per role sebelum memakai project baru dengan data produksi.

[`supabase/project-schema.sql`](./supabase/project-schema.sql) adalah dump dari
project Supabase tertaut yang berisi skema legacy. Dump tersebut tidak
digabungkan ke `setup.sql` karena definisi beberapa tabelnya bertabrakan dengan
Draft-7 dan kebijakan anon-nya tidak sesuai untuk setup PosProz saat ini.

## Fitur pengelolaan akun

Pengelolaan akun Owner menggunakan Supabase Edge Function `manage-users`. Deploy
fungsi ke project baru:

```bash
npx supabase functions deploy manage-users --project-ref <PROJECT_REF>
```

Ganti `<PROJECT_REF>` dengan project ref milik perusahaan tersebut. Jangan
menggunakan URL project sebagai project ref.
