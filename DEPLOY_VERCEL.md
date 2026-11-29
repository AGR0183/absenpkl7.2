# Deploy aplikasi ke Vercel

Aplikasi ini memakai TanStack Start dan Nitro. Konfigurasi di `vite.config.ts` sudah memilih preset Vercel, jadi Vercel dapat mendeteksi dan membangun aplikasi dari repo Git.

## 1. Simpan kode di GitHub

Kalau proyek ini belum ada di GitHub, buat repo baru di akun GitHub, lalu unggah/push isi folder proyek ke sana. Pastikan file `.env` tidak ikut diunggah; file tersebut sudah masuk `.gitignore`.

## 2. Buat proyek Vercel

1. Masuk ke [vercel.com](https://vercel.com/) dan pilih **Add New → Project**.
2. Hubungkan GitHub jika diminta, lalu pilih repo aplikasi ini dan tekan **Import**.
3. Biarkan Vercel mendeteksi konfigurasi proyek. Perintah build proyek adalah `npm run build`; Nitro akan membuat output Vercel.
4. Sebelum deploy pertama, buka **Environment Variables** dan masukkan pengaturan di bawah.
5. Tekan **Deploy**. Setelah selesai, Vercel akan menampilkan alamat situs.

## 3. Tambahkan variabel lingkungan

Isi nilainya dari pengaturan proyek Supabase. Tambahkan variabel yang sama untuk **Production**, **Preview**, dan **Development** jika ingin semua lingkungan berfungsi.

Wajib untuk aplikasi:

| Nama | Nilai |
| --- | --- |
| `VITE_SUPABASE_URL` | URL proyek Supabase, misalnya `https://….supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key Supabase |
| `VITE_SUPABASE_PROJECT_ID` | ID proyek Supabase |
| `SUPABASE_URL` | URL proyek Supabase yang sama |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key Supabase yang sama |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret/service role key Supabase |
| `CRON_SECRET` | Teks rahasia acak yang panjang untuk melindungi endpoint terjadwal |

Jangan menaruh `SUPABASE_SERVICE_ROLE_KEY` atau `CRON_SECRET` pada variabel yang diawali `VITE_`, di kode aplikasi, atau di repo Git. Simpan nilainya hanya di pengaturan Environment Variables Vercel.

Pilihan tambahan sesuai fitur yang dipakai:

- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY`
- `VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID`
- `FIREBASE_MESSAGING_API_KEY`
- `FONNTE_TOKEN`

`DATABASE_URL` dipakai untuk perintah migrasi Drizzle dari lingkungan administratif, bukan untuk build/deploy standar. Jangan isi kecuali memang menjalankan migrasi database.

## 4. Atur URL login Supabase

Setelah Vercel memberi URL situs, buka pengaturan **Authentication → URL Configuration** di Supabase. Tambahkan URL situs Vercel ke **Site URL** dan **Redirect URLs**. Tambahkan juga URL preview yang diperlukan jika login akan diuji dari deployment preview.

## Pembaruan berikutnya

Setelah repo GitHub terhubung ke Vercel, setiap push ke branch produksi akan membuat deployment baru. Pull request/branch lain biasanya mendapat URL preview.

## Build lokal

Untuk memeriksa build sebelum push, jalankan `npm run build`. Build yang berhasil menghasilkan `.vercel/output`; folder ini dibuat otomatis dan tidak perlu dimasukkan ke Git.
