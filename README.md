# Konfirmasi Kehadiran OS SBM 2026

Website konfirmasi kehadiran H-1. Peserta mengisi pakai NIM, jawaban langsung masuk ke spreadsheet
"Database Peserta OS SBM" lewat Google Sheets API. Dibangun dengan Next.js, di-deploy ke Vercel.

| Halaman | Untuk | Isi |
| --- | --- | --- |
| `/konfirmasi` | Peserta | Masukkan NIM, cek nama, pilih status, kirim. Bisa diubah selama form buka. |
| `/dashboard` | Panitia dan mentor | Rekap per status dan per kelompok, daftar yang belum mengisi, export CSV. Masuk pakai kode. |
| `/admin` | Koordinator | Buka/tutup form, atur jadwal dan alasan SOP, hapus data (2 langkah). Masuk pakai password admin. |

Alamat: https://absensi-os.vercel.app

## Yang ditulis ke sheet

- `DATA FULL` kolom E sampai I: status, alasan SOP, alasan rinci, jam, link bukti (jawaban terakhir).
- `DAFTAR HADIR DAY`: satu baris per pengiriman (waktu, NIM, kode OS, nama, kelompok, status, alasan, rinci, jam, bukti).
- `Rekap`: jumlah per status dan total keseluruhan, dihitung otomatis dengan rumus dari kolom E.
- Setelah form tutup, tombol "Tandai belum konfirmasi" di dashboard mengisi `Belum konfirmasi` di kolom E untuk yang tidak mengisi.

Kelompok, mentor, dan link LINE dibaca dari tab `Kelompok OS` apa adanya (format menyamping yang sekarang).

## Bukti ketidakhadiran

Peserta bisa upload foto atau PDF (maks 4 MB; foto besar otomatis dikecilkan di HP). Wajib untuk status
Tidak hadir, opsional untuk Menyusul dan Meninggalkan lebih awal. File disimpan private di Vercel Blob dan
hanya bisa dibuka lewat `/bukti?p=...` dengan kode dashboard. Selama Blob store belum dihubungkan
(env `BLOB_READ_WRITE_TOKEN` kosong), bukti tidak diwajibkan dan upload ditolak dengan pesan yang jelas.

## Tab Config

Biasanya diatur lewat `/admin`, tapi bisa juga diedit langsung di sheet.

| KEY | Contoh | Keterangan |
| --- | --- | --- |
| `tanggal_h1` | `2026-12-06` | Tanggal form dibuka |
| `jam_buka` | `07:00` | WIB |
| `jam_tutup` | `21:00` | WIB, form terkunci otomatis setelah jam ini |
| `alasan_sop` | `Sakit;Urusan keluarga;Bentrok akademik` | Pisahkan dengan `;`. Kosong = peserta mengetik bebas |
| `status_form` | `otomatis` | `otomatis` = ikut jadwal, `buka` / `tutup` = dipaksa manual |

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
5. Di `/admin`: isi jadwal dan alasan SOP, klik Buka sekarang, coba isi dengan NIM sendiri, hapus jawaban NIM itu, lalu klik Ikuti jadwal.

## Jalankan lokal

```bash
cp .env.example .env.local   # lalu isi nilainya
npm install
npm run dev
```

Buka http://localhost:3000/konfirmasi.
