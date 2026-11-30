import { NextResponse } from "next/server";
import { STATUS, loadAll } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { nim?: string };
  const nim = (body.nim ?? "").trim();
  if (!/^\d{8}$/.test(nim)) {
    return NextResponse.json({ error: "NIM harus 8 digit angka." }, { status: 400 });
  }
  try {
    const { peserta, form, day } = await loadAll();
    const p = peserta.find((x) => x.nim === nim);
    if (!p) {
      return NextResponse.json({ error: "NIM tidak terdaftar sebagai peserta OS SBM." }, { status: 404 });
    }
    return NextResponse.json({
      peserta: {
        nim: p.nim,
        kode: p.kode,
        nama: p.nama,
        kelompok: p.kelompok,
        jawaban: { status: p.status, alasan: p.alasan, rinci: p.rinci, jam: p.jam, adaBukti: Boolean(p.bukti) },
      },
      day,
      form: { open: form.open, message: form.message },
      opsi: { status: STATUS, alasan: form.config.alasanSop },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal membaca data. Coba lagi sebentar." }, { status: 500 });
  }
}
