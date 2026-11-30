import { NextResponse } from "next/server";
import { del, list } from "@vercel/blob";
import { DATA_START_ROW, SHEET_DATA, SHEET_LOG, loadAll } from "@/lib/data";
import { adminValid } from "@/lib/auth";
import { clearRanges } from "@/lib/sheets";

export const dynamic = "force-dynamic";

/** Kata yang harus diketik ulang di langkah kedua untuk menghapus semua data. */
const KONFIRMASI_SEMUA = "HAPUS SEMUA";

type Body = { scope?: "semua" | "nim"; nim?: string; konfirmasi?: string };

async function hapusBukti(prefix: string): Promise<number> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return 0;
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
 * Hapus jawaban konfirmasi. Langkah pertama ada di halaman admin (tombol + dialog);
 * langkah kedua: server hanya menjalankan kalau teks konfirmasi diketik persis.
 */
export async function POST(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;

  try {
    if (b.scope === "semua") {
      if (b.konfirmasi !== KONFIRMASI_SEMUA) return bad(`Ketik "${KONFIRMASI_SEMUA}" untuk konfirmasi.`);
      const { peserta } = await loadAll();
      const last = Math.max(DATA_START_ROW, ...peserta.map((p) => p.row));
      await clearRanges([`'${SHEET_DATA}'!E${DATA_START_ROW}:I${last}`, `'${SHEET_LOG}'!A2:J`]);
      const bukti = await hapusBukti("bukti/");
      return NextResponse.json({ ok: true, pesan: `Semua jawaban dihapus (${peserta.length} baris, ${bukti} file bukti).` });
    }

    if (b.scope === "nim") {
      const nim = (b.nim ?? "").trim();
      if (!/^\d{8}$/.test(nim)) return bad("NIM harus 8 digit.");
      if (b.konfirmasi !== nim) return bad("Ketik ulang NIM yang sama untuk konfirmasi.");
      const { peserta } = await loadAll();
      const p = peserta.find((x) => x.nim === nim);
      if (!p) return bad("NIM tidak terdaftar.", 404);
      await clearRanges([`'${SHEET_DATA}'!E${p.row}:I${p.row}`]);
      const bukti = await hapusBukti(`bukti/${nim}/`);
      return NextResponse.json({
        ok: true,
        pesan: `Jawaban ${p.nama} (${nim}) dihapus${bukti ? `, ${bukti} file bukti ikut dihapus` : ""}. Riwayat di DAFTAR HADIR DAY tetap ada.`,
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
