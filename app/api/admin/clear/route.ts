import { NextResponse } from "next/server";
import { del, list } from "@vercel/blob";
import { loadAll } from "@/lib/data";
import { adminValid } from "@/lib/auth";
import { clearRanges } from "@/lib/sheets";
import { storageAktif } from "@/lib/blob";

export const dynamic = "force-dynamic";

/** Kata yang harus diketik ulang di langkah kedua untuk menghapus semua data. */
const KONFIRMASI_SEMUA = "HAPUS SEMUA";

type Body = { scope?: "semua" | "nim"; nim?: string; konfirmasi?: string };

async function hapusBukti(prefix: string): Promise<number> {
  if (!storageAktif()) return 0;
  let n = 0;
  let cursor: string | undefined;
  do {
    const res = await list({ prefix, cursor, limit: 1000 });
    if (res.blobs.length) {
      await del(res.blobs.map((b) => b.url));
      n += res.blobs.length;
    }
    cursor = res.hasMore ? res.cursor : undefined;
  } while (cursor);
  return n;
}

/**
 * Hapus jawaban konfirmasi di day aktif. Langkah pertama ada di halaman admin (tombol + dialog);
 * langkah kedua: server hanya menjalankan kalau teks konfirmasi diketik persis.
 */
export async function POST(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;

  try {
    if (b.scope === "semua") {
      if (b.konfirmasi !== KONFIRMASI_SEMUA) return bad(`Ketik "${KONFIRMASI_SEMUA}" untuk konfirmasi.`);
      const { peserta, day, dayAda } = await loadAll();
      if (!dayAda) return bad("Belum ada day aktif.");
      const rows = peserta.map((p) => p.row).filter((r) => r > 0);
      const sudah = peserta.filter((p) => p.status).length;
      if (rows.length) await clearRanges([`'${day}'!F${Math.min(...rows)}:K${Math.max(...rows)}`]);
      const bukti = await hapusBukti(`bukti/${day.replace(" ", "-")}/`);
      return NextResponse.json({
        ok: true,
        pesan: `Jawaban ${day} dihapus (${sudah} peserta, ${bukti} file bukti). Day lain dan riwayat di DAFTAR HADIR DAY tetap ada.`,
      });
    }

    if (b.scope === "nim") {
      const nim = (b.nim ?? "").trim();
      if (!/^\d{8}$/.test(nim)) return bad("NIM harus 8 digit.");
      if (b.konfirmasi !== nim) return bad("Ketik ulang NIM yang sama untuk konfirmasi.");
      const { peserta, day, dayAda } = await loadAll();
      if (!dayAda) return bad("Belum ada day aktif.");
      const p = peserta.find((x) => x.nim === nim);
      if (!p) return bad("NIM tidak terdaftar.", 404);
      if (!p.row) return bad(`NIM ini tidak ada di tab ${day}.`, 404);
      await clearRanges([`'${day}'!F${p.row}:K${p.row}`]);
      const bukti = await hapusBukti(`bukti/${day.replace(" ", "-")}/${nim}/`);
      return NextResponse.json({
        ok: true,
        pesan: `Jawaban ${p.nama} (${nim}) di ${day} dihapus${bukti ? `, ${bukti} file bukti ikut dihapus` : ""}. Riwayat di DAFTAR HADIR DAY tetap ada.`,
      });
    }

    return bad("Pilih data yang mau dihapus.");
  } catch (e) {
    console.error(e);
    return bad("Gagal menghapus data.", 500);
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
