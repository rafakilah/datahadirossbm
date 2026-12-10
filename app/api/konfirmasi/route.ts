import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { STATUS, loadAll, nowJakarta, type Status } from "@/lib/data";
import { updateValues } from "@/lib/sheets";
import { tulisLog } from "@/lib/log";
import { storageAktif } from "@/lib/blob";

export const dynamic = "force-dynamic";

const MAX_BYTES = 4 * 1024 * 1024; // batas body fungsi Vercel 4,5 MB
const TIPE_BOLEH: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
  "application/pdf": "pdf",
};

const butuhJam = (s: Status) => s === "Menyusul" || s === "Meninggalkan lebih awal";

export async function POST(req: Request) {
  let fd: FormData;
  try {
    fd = await req.formData();
  } catch {
    return bad("Data tidak terbaca. Coba lagi.");
  }
  const str = (k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string).trim() : "");
  const nim = str("nim");
  const status = str("status") as Status;
  let alasan = str("alasan").slice(0, 200);
  let rinci = str("rinci").slice(0, 1000);
  let jam = str("jam");
  const fileRaw = fd.get("bukti");
  const file = fileRaw instanceof File && fileRaw.size > 0 ? fileRaw : null;

  if (!/^\d{8}$/.test(nim)) return bad("NIM harus 8 digit angka.");
  if (!STATUS.includes(status)) return bad("Pilih status kehadiran.");
  if (file) {
    if (!TIPE_BOLEH[file.type]) return bad("Bukti harus foto (JPG, PNG, WEBP, HEIC) atau PDF.");
    if (file.size > MAX_BYTES) return bad("Ukuran bukti maksimal 4 MB.");
  }

  try {
    const { peserta, form, day } = await loadAll();
    if (!form.open) return bad(form.message, 403);
    const p = peserta.find((x) => x.nim === nim);
    if (!p) return bad("NIM tidak terdaftar sebagai peserta OS SBM.", 404);
    if (!p.row) return bad(`NIM ini belum ada di tab ${day}. Hubungi panitia.`, 409);

    let bukti = p.bukti;
    if (status === "Hadir penuh") {
      alasan = "";
      rinci = "";
      jam = "";
      bukti = "";
    } else {
      const daftar = form.config.alasanSop;
      if (!alasan) return bad("Pilih alasan sesuai SOP.");
      if (daftar.length > 0 && !daftar.includes(alasan)) return bad("Alasan tidak ada di daftar SOP.");
      if (!rinci) return bad("Isi alasan rinci.");
      if (butuhJam(status)) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) return bad("Isi jam dengan format 00:00 sampai 23:59.");
      } else {
        jam = "";
      }
      const storageSiap = storageAktif();
      if (file && !storageSiap) return bad("Upload bukti belum aktif. Hubungi panitia.", 503);
      if (storageSiap && status === "Tidak hadir" && !file && !bukti) {
        return bad("Upload bukti (misalnya surat sakit) untuk status Tidak hadir.");
      }
      if (file) {
        const ext = TIPE_BOLEH[file.type];
        const saved = await put(`bukti/${day.replace(" ", "-")}/${p.nim}/${p.kode || p.nim}.${ext}`, file, {
          access: "private",
          addRandomSuffix: true,
          contentType: file.type,
        });
        bukti = saved.pathname;
      }
    }

    // Tombol kirim ditekan berkali-kali dengan isi yang sama: tidak perlu ditulis ulang.
    const sama =
      !file && p.status === status && p.alasan === alasan && p.rinci === rinci && p.jam === jam && p.bukti === bukti;
    if (sama) return NextResponse.json({ ok: true, adaBukti: Boolean(bukti), sama: true });

    const link = bukti ? `${new URL(req.url).origin}/bukti?p=${encodeURIComponent(bukti)}` : "";
    const waktu = nowJakarta().stamp;
    await updateValues(`'${day}'!F${p.row}:K${p.row}`, [[status, alasan, rinci, jam, link, waktu]]);
    // Jawaban sudah aman di tab day. Log hanya catatan tambahan: kalau gagal, jangan bilang
    // "gagal menyimpan" ke peserta (nanti mereka mengirim ulang berkali-kali).
    try {
      await tulisLog([waktu, p.nim, p.kode, p.nama, p.kelompok, status, alasan, rinci, jam, link, day], p.nim, day);
    } catch (e) {
      console.error("Gagal menulis log", day, p.nim, e);
    }
    return NextResponse.json({ ok: true, adaBukti: Boolean(bukti) });
  } catch (e) {
    console.error(e);
    return bad("Gagal menyimpan. Coba kirim lagi.", 500);
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
