import { NextResponse } from "next/server";
import { adminValid } from "@/lib/auth";
import { simpanConfig } from "@/lib/config";
import { daftarDay } from "@/lib/data";

export const dynamic = "force-dynamic";

type Body = {
  alasanSop?: string[];
  statusForm?: string;
  dayAktif?: string;
};

/** Simpan pengaturan ke tab Config. Baris lain di tab itu dibiarkan. */
export async function POST(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as Body;
  const ubah = new Map<string, string>();

  if (b.alasanSop !== undefined) {
    const list = b.alasanSop.map((s) => s.replace(/;/g, ",").trim()).filter(Boolean);
    ubah.set("alasan_sop", list.join(";"));
  }
  if (b.statusForm !== undefined) {
    if (!["buka", "tutup"].includes(b.statusForm)) return bad("Status form tidak dikenal.");
    ubah.set("status_form", b.statusForm);
    ubah.set("mode_uji", "tidak");
  }

  try {
    if (b.dayAktif !== undefined) {
      const days = await daftarDay();
      if (!days.includes(b.dayAktif)) return bad("Tab day itu tidak ada.");
      ubah.set("day_aktif", b.dayAktif);
    }
    if (ubah.size === 0) return bad("Tidak ada yang diubah.");
    await simpanConfig(ubah);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    return bad("Gagal menyimpan ke sheet.", 500);
  }
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
