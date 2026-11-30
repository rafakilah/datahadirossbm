import { NextResponse } from "next/server";
import { BELUM, DATA_START_ROW, SHEET_DATA, loadAll } from "@/lib/data";
import { kodeValid } from "@/lib/auth";
import { updateValues } from "@/lib/sheets";

export const dynamic = "force-dynamic";

/** Setelah form ditutup: isi "Belum konfirmasi" di kolom E untuk peserta yang tidak mengisi. */
export async function POST(req: Request) {
  if (!kodeValid(req)) return NextResponse.json({ error: "Kode dashboard salah." }, { status: 401 });
  try {
    const { peserta, form } = await loadAll();
    if (form.open) return NextResponse.json({ error: "Form masih dibuka." }, { status: 409 });
    const kosong = peserta.filter((p) => !p.status);
    if (kosong.length === 0) return NextResponse.json({ ok: true, ditandai: 0 });
    const last = Math.max(...peserta.map((p) => p.row));
    const byRow = new Map(peserta.map((p) => [p.row, p]));
    const kolomE: string[][] = [];
    for (let r = DATA_START_ROW; r <= last; r++) {
      const p = byRow.get(r);
      kolomE.push([p ? p.status || BELUM : ""]);
    }
    await updateValues(`'${SHEET_DATA}'!E${DATA_START_ROW}:E${last}`, kolomE);
    return NextResponse.json({ ok: true, ditandai: kosong.length });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal menulis ke sheet." }, { status: 500 });
  }
}
