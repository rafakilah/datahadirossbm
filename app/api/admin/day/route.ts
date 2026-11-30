import { NextResponse } from "next/server";
import { adminValid } from "@/lib/auth";
import { simpanConfig } from "@/lib/config";
import { loadAll } from "@/lib/data";
import { buatDayBaru, susunRekap } from "@/lib/days";

export const dynamic = "force-dynamic";

type Body = { aksi?: "baru" | "rekap"; tanggal?: string; konfirmasi?: string };

/**
 * aksi "baru": buat tab DAY berikutnya, jadikan day aktif, form kembali ikut jadwal.
 * Day sebelumnya tidak diubah. Butuh konfirmasi teks "MULAI DAY BARU".
 * aksi "rekap": susun ulang tab Rekap.
 */
export async function POST(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;
  try {
    if (b.aksi === "rekap") {
      await susunRekap();
      return NextResponse.json({ ok: true, pesan: "Tab Rekap disusun ulang." });
    }
    if (b.aksi !== "baru") return bad("Aksi tidak dikenal.");
    if (b.konfirmasi !== "MULAI DAY BARU") return bad('Ketik "MULAI DAY BARU" untuk konfirmasi.');
    if (b.tanggal && !/^\d{4}-\d{2}-\d{2}$/.test(b.tanggal)) return bad("Format tanggal harus YYYY-MM-DD.");

    const { peserta, kelompok } = await loadAll();
    const title = await buatDayBaru(peserta, kelompok);
    const ubah = new Map<string, string>([
      ["day_aktif", title],
      ["status_form", "otomatis"],
    ]);
    if (b.tanggal) ubah.set("tanggal_h1", b.tanggal);
    await simpanConfig(ubah);
    return NextResponse.json({ ok: true, day: title, pesan: `${title} dibuat dan jadi day aktif.` });
  } catch (e) {
    console.error(e);
    return bad("Gagal membuat day baru.", 500);
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
