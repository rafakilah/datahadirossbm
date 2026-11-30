import { NextResponse } from "next/server";
import { daftarDay, loadAll } from "@/lib/data";
import { kodeValid } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!kodeValid(req)) return NextResponse.json({ error: "Kode dashboard salah." }, { status: 401 });
  try {
    const minta = new URL(req.url).searchParams.get("day") ?? undefined;
    const [days, data] = await Promise.all([daftarDay(), loadAll({ day: minta })]);
    const { peserta, kelompok, form, day, config } = data;
    return NextResponse.json({
      day,
      dayAktif: config.dayAktif,
      days,
      form: { open: form.open, message: form.message },
      peserta: peserta.map(({ row: _row, ...p }) => p),
      kelompok: kelompok.map(({ nims, ...k }) => ({ ...k, jumlah: nims.length })),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal membaca data." }, { status: 500 });
  }
}
