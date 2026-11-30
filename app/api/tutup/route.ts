import { NextResponse } from "next/server";
import { BELUM, loadAll } from "@/lib/data";
import { kodeValid } from "@/lib/auth";
import { updateValues } from "@/lib/sheets";

export const dynamic = "force-dynamic";

/** Setelah form ditutup: isi "Belum konfirmasi" di tab day aktif untuk peserta yang tidak mengisi. */
export async function POST(req: Request) {
  if (!kodeValid(req)) return NextResponse.json({ error: "Kode dashboard salah." }, { status: 401 });
  try {
    const { peserta, form, day, dayAda } = await loadAll();
    if (!dayAda) return NextResponse.json({ error: "Belum ada day aktif." }, { status: 409 });
    if (form.open) return NextResponse.json({ error: "Form masih dibuka." }, { status: 409 });
    const ada = peserta.filter((p) => p.row > 0);
    const kosong = ada.filter((p) => !p.status);
    if (kosong.length === 0) return NextResponse.json({ ok: true, ditandai: 0 });
    const first = Math.min(...ada.map((p) => p.row));
    const last = Math.max(...ada.map((p) => p.row));
    const byRow = new Map(ada.map((p) => [p.row, p]));
    const kolomF: string[][] = [];
    for (let r = first; r <= last; r++) {
      const p = byRow.get(r);
      kolomF.push([p ? p.status || BELUM : ""]);
    }
    await updateValues(`'${day}'!F${first}:F${last}`, kolomF);
    return NextResponse.json({ ok: true, ditandai: kosong.length });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal menulis ke sheet." }, { status: 500 });
  }
}
