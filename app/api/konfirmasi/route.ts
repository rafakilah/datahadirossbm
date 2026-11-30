import { NextResponse } from "next/server";
import { SHEET_DATA, SHEET_LOG, STATUS, loadAll, nowJakarta, type Status } from "@/lib/data";
import { appendValues, updateValues } from "@/lib/sheets";

export const dynamic = "force-dynamic";

type Body = { nim?: string; status?: string; alasan?: string; rinci?: string; jam?: string };

const butuhJam = (s: Status) => s === "Menyusul" || s === "Meninggalkan lebih awal";

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Body;
  const nim = (b.nim ?? "").trim();
  const status = (b.status ?? "").trim() as Status;
  let alasan = (b.alasan ?? "").trim().slice(0, 200);
  let rinci = (b.rinci ?? "").trim().slice(0, 1000);
  let jam = (b.jam ?? "").trim();

  if (!/^\d{8}$/.test(nim)) return bad("NIM harus 8 digit angka.");
  if (!STATUS.includes(status)) return bad("Pilih status kehadiran.");

  try {
    const { peserta, form } = await loadAll();
    if (!form.open) return bad(form.message, 403);
    const p = peserta.find((x) => x.nim === nim);
    if (!p) return bad("NIM tidak terdaftar sebagai peserta OS SBM.", 404);

    if (status === "Hadir penuh") {
      alasan = "";
      rinci = "";
      jam = "";
    } else {
      const daftar = form.config.alasanSop;
      if (!alasan) return bad("Pilih alasan sesuai SOP.");
      if (daftar.length > 0 && !daftar.includes(alasan)) return bad("Alasan tidak ada di daftar SOP.");
      if (!rinci) return bad("Isi alasan rinci.");
      if (butuhJam(status)) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(jam)) return bad("Isi jam dengan format 00:00 sampai 23:59.");
      } else {
        jam = "";
      }
    }

    await updateValues(`'${SHEET_DATA}'!E${p.row}:H${p.row}`, [[status, alasan, rinci, jam]]);
    await appendValues(`'${SHEET_LOG}'!A:I`, [
      [nowJakarta().stamp, p.nim, p.kode, p.nama, p.kelompok, status, alasan, rinci, jam],
    ]);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return bad("Gagal menyimpan. Coba kirim lagi.", 500);
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
