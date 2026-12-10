import { NextResponse } from "next/server";
import { adminValid } from "@/lib/auth";
import { simpanConfig } from "@/lib/config";
import { loadAll } from "@/lib/data";
import { DayAdaError, buatDayBaru, susunRekap } from "@/lib/days";
import { pastikanLog } from "@/lib/log";

export const dynamic = "force-dynamic";

type Body = { aksi?: "baru" | "rekap"; nomor?: number | string; konfirmasi?: string };

/**
 * aksi "baru": buat tab DAY (nomor bebas, default berikutnya), jadikan day aktif, form ditutup dulu.
 * Day sebelumnya tidak diubah. Butuh konfirmasi teks "MULAI DAY BARU".
 * aksi "rekap": susun ulang tab Rekap.
 */
export async function POST(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;
  try {
    if (b.aksi === "rekap") {
      const { kelompok } = await loadAll();
      await susunRekap(kelompok.map((k) => k.nama));
      return NextResponse.json({ ok: true, pesan: "Tab Rekap disusun ulang." });
    }
    if (b.aksi !== "baru") return bad("Aksi tidak dikenal.");
    if (b.konfirmasi !== "MULAI DAY BARU") return bad('Ketik "MULAI DAY BARU" untuk konfirmasi.');
    const nomor = b.nomor === undefined || b.nomor === "" ? undefined : Number(b.nomor);
    if (nomor !== undefined && (!Number.isInteger(nomor) || nomor < 1 || nomor > 99)) return bad("Nomor day harus 1 sampai 99.");

    const { peserta, kelompok, aktif } = await loadAll();
    // Day baru hanya berisi peserta aktif (tab PESERTA AKTIF), bukan sisa peserta day lama.
    const title = await buatDayBaru(
      peserta.filter((p) => !aktif || aktif.has(p.nim)),
      kelompok,
      nomor,
    );
    await pastikanLog(title); // tab "DAFTAR HADIR <day>" ikut dibuat
    const ubah = new Map<string, string>([
      ["day_aktif", title],
      ["status_form", "tutup"],
    ]);
    await simpanConfig(ubah);
    return NextResponse.json({ ok: true, day: title, pesan: `${title} dibuat dan jadi day aktif. Form masih tertutup; klik Buka form kalau sudah siap.` });
  } catch (e) {
    if (e instanceof DayAdaError) return bad(`${e.title} sudah ada. Pilih nomor lain.`, 409);
    console.error(e);
    return bad("Gagal membuat day baru.", 500);
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
