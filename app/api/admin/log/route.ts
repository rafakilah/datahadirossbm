import { NextResponse } from "next/server";
import { adminValid } from "@/lib/auth";
import { rapikanLog } from "@/lib/log";
import { loadAll } from "@/lib/data";

export const dynamic = "force-dynamic";

/** Rapikan baris dobel di log day aktif (simpan jawaban terakhir per NIM, dengan backup). */
export async function POST(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  try {
    const { config } = await loadAll();
    if (!config.dayAktif) return NextResponse.json({ error: "Belum ada day aktif." }, { status: 409 });
    const r = await rapikanLog(config.dayAktif);
    const pesan =
      r.dihapus === 0
        ? `Log ${r.tab} sudah rapi, tidak ada baris dobel (${r.sisa} baris).`
        : `${r.dihapus} baris dobel/kosong dihapus, ${r.sisa} baris tersisa. Salinan lengkap sebelum dirapikan ada di tab "${r.backup}".`;
    return NextResponse.json({ ok: true, ...r, pesan });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal merapikan log." }, { status: 500 });
  }
}
