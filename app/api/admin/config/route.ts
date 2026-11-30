import { NextResponse } from "next/server";
import { adminValid } from "@/lib/auth";
import { batchGet, updateValues } from "@/lib/sheets";

export const dynamic = "force-dynamic";

type Body = {
  tanggalH1?: string;
  jamBuka?: string;
  jamTutup?: string;
  alasanSop?: string[];
  statusForm?: string;
};

const JAM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Simpan pengaturan ke tab Config. Baris lain di tab itu dibiarkan. */
export async function POST(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;
  const ubah = new Map<string, string>();

  if (b.tanggalH1 !== undefined) {
    if (b.tanggalH1 && !/^\d{4}-\d{2}-\d{2}$/.test(b.tanggalH1)) return bad("Format tanggal harus YYYY-MM-DD.");
    ubah.set("tanggal_h1", b.tanggalH1);
  }
  if (b.jamBuka !== undefined) {
    if (!JAM.test(b.jamBuka)) return bad("Jam buka harus HH:MM.");
    ubah.set("jam_buka", b.jamBuka);
  }
  if (b.jamTutup !== undefined) {
    if (!JAM.test(b.jamTutup)) return bad("Jam tutup harus HH:MM.");
    ubah.set("jam_tutup", b.jamTutup);
  }
  if (b.jamBuka && b.jamTutup && b.jamBuka >= b.jamTutup) return bad("Jam tutup harus setelah jam buka.");
  if (b.alasanSop !== undefined) {
    const list = b.alasanSop.map((s) => s.replace(/;/g, ",").trim()).filter(Boolean);
    ubah.set("alasan_sop", list.join(";"));
  }
  if (b.statusForm !== undefined) {
    if (!["otomatis", "buka", "tutup"].includes(b.statusForm)) return bad("Status form tidak dikenal.");
    ubah.set("status_form", b.statusForm);
    ubah.set("mode_uji", "tidak");
  }
  if (ubah.size === 0) return bad("Tidak ada yang diubah.");

  try {
    const [rows] = await batchGet(["Config!A1:B50"]);
    const out = rows.length ? rows.map((r) => [(r[0] ?? "").toString(), (r[1] ?? "").toString()]) : [["KEY", "VALUE"]];
    for (const [k, v] of ubah) {
      const i = out.findIndex((r) => r[0].trim().toLowerCase() === k);
      if (i >= 0) out[i][1] = v;
      else out.push([k, v]);
    }
    await updateValues(`Config!A1:B${out.length}`, out);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return bad("Gagal menyimpan ke sheet.", 500);
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
