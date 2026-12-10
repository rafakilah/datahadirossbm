# Konfirmasi Kehadiran OS SBM 2026

Website konfirmasi kehadiran H-1. Peserta mengisi pakai NIM, jawaban langsung masuk ke spreadsheet
"Database Peserta OS SBM" lewat Google Sheets API. Dibangun dengan Next.js, di-deploy ke Vercel.

| Halaman | Untuk | Isi |
| --- | --- | --- |
| `/konfirmasi` | Peserta | Masukkan NIM, cek nama, pilih status, kirim. Bisa diubah selama form buka. |
| `/dashboard` | Panitia dan mentor | Rekap per status dan per kelompok, daftar yang belum mengisi, export CSV. Masuk pakai kode. |
| `/admin` | Koordinator | Mulai day baru, buka/tutup form, atur alasan SOP, hapus data (2 langkah). Masuk pakai password admin. |

Alamat: https://pendataan-peserta.vercel.app

## Yang ditulis ke sheet

- `DAY 1`, `DAY 2`, ...: satu tab per hari, dibuat dari /admin ("Mulai day baru", nomor day bisa dipilih). Isinya semua peserta
  (no, kode OS, NIM, nama, kelompok) plus jawaban hari itu: status, alasan SOP, alasan rinci, jam, link bukti,
  waktu isi. Form selalu menulis ke day aktif; tab day sebelumnya tidak disentuh lagi.
- `DAFTAR HADIR DAY 5`, `DAFTAR HADIR DAY 6`, ...: log per day, satu baris per NIM berisi jawaban terakhir.
  Kirim ulang menimpa baris itu; isi yang sama tidak ditulis ulang. Tab log dibuat otomatis saat day
  baru dimulai (atau saat jawaban pertama masuk). Kalau log gagal ditulis, jawaban tetap aman di tab day.
  Sisa dobel bisa dirapikan dari /admin (otomatis membuat tab backup).
- `Rekap`: satu kolom per day, jumlah per status, total keseluruhan, dan tabel total per kelompok
  (rumus COUNTIFS bawaan Sheets). Disusun ulang otomatis
  setiap day baru dibuat.
- `DATA FULL` hanya dibaca sebagai master peserta (kode OS, NIM, nama).
- Setelah form tutup, tombol "Tandai belum konfirmasi" di dashboard mengisi `Belum konfirmasi` di tab day aktif.

Kelompok, mentor, dan link LINE dibaca dari tab `Kelompok OS` apa adanya (format menyamping yang sekarang).

## Bukti ketidakhadiran

Peserta bisa upload foto atau PDF (maks 4 MB; foto besar otomatis dikecilkan di HP). Wajib untuk status
Tidak hadir, opsional untuk Menyusul dan Meninggalkan lebih awal. File disimpan private di Vercel Blob dan
hanya bisa dibuka lewat `/bukti?p=...` dengan kode dashboard. Selama Blob store belum dihubungkan
(env `BLOB_STORE_ID` atau `BLOB_READ_WRITE_TOKEN` kosong), bukti tidak diwajibkan dan upload ditolak dengan pesan yang jelas.

## Tab Config

Biasanya diatur lewat `/admin`, tapi bisa juga diedit langsung di sheet.

| KEY | Contoh | Keterangan |
| --- | --- | --- |
| `alasan_sop` | `Sakit;Urusan keluarga;Bentrok akademik` | Pisahkan dengan `;`. Kosong = peserta mengetik bebas |
| `status_form` | `tutup` | `buka` atau `tutup`. Form hanya dibuka/ditutup manual dari /admin, tidak ada jadwal jam |
| `day_aktif` | `DAY 2` | Tab tujuan jawaban. Diisi otomatis saat membuat day baru |

Perubahan di tab Config langsung berlaku tanpa deploy ulang.

## Setup (sekali saja)

1. **Service account.** Di [Google Cloud Console](https://console.cloud.google.com/): buat project,
   aktifkan **Google Sheets API**, lalu buat service account di *IAM & Admin > Service Accounts*.
   Buka service account itu, tab *Keys*, *Add key > JSON*. File JSON terunduh.
2. **Share sheet.** Buka spreadsheet "Database Peserta OS SBM", klik *Share*, tambahkan email service
   account (`...@...iam.gserviceaccount.com`) sebagai **Editor**.
3. **Deploy ke Vercel.** Import repo ini di [vercel.com/new](https://vercel.com/new), lalu isi
   Environment Variables:

   | Nama | Isi |
   | --- | --- |
   | `SHEET_ID` | `1zq2T7cb4YfeptCpY45ti00YJgBLdYL_sfH2aNFb_L5Q` |
   | `GOOGLE_SERVICE_ACCOUNT_EMAIL` | `client_email` dari file JSON |
   | `GOOGLE_PRIVATE_KEY` | `private_key` dari file JSON, termasuk baris BEGIN/END |
   | `DASHBOARD_KODE` | Kode bebas untuk masuk dashboard |
   | `ADMIN_KODE` | Password halaman admin |

4. **Penyimpanan bukti.** Di Vercel, buka tab Storage, Create Database, pilih Blob, akses **Private**,
   region Singapore, lalu hubungkan ke project ini. Redeploy.
5. Di `/admin`: klik Mulai day baru, isi alasan SOP, klik Buka form, coba isi dengan NIM sendiri, hapus jawaban NIM itu, lalu klik Tutup form.

## Jalankan lokal

```bash
cp .env.example .env.local   # lalu isi nilainya
npm install
npm run dev
```

Buka http://localhost:3000/konfirmasi.
