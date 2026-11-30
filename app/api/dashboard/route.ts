import { NextResponse } from "next/server";
import { loadAll } from "@/lib/data";
import { kodeValid } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!kodeValid(req)) return NextResponse.json({ error: "Kode dashboard salah." }, { status: 401 });
  try {
    const { peserta, kelompok, form } = await loadAll();
    return NextResponse.json({
      form: { open: form.open, message: form.message },
      peserta: peserta.map(({ row: _row, ...p }) => p),
      kelompok: kelompok.map(({ nims, ...k }) => ({ ...k, jumlah: nims.length })),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal membaca data." }, { status: 500 });
  }
}
