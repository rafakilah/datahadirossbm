import { NextResponse } from "next/server";
import { BELUM, STATUS, daftarDay, loadAll, nowJakarta } from "@/lib/data";
import { adminValid } from "@/lib/auth";
import { storageAktif } from "@/lib/blob";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!adminValid(req)) return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  try {
    const [{ peserta, config, form, day, dayAda }, days] = await Promise.all([loadAll(), daftarDay()]);
    const jumlah: Record<string, number> = Object.fromEntries([...STATUS, BELUM].map((s) => [s, 0]));
    for (const p of peserta.filter((x) => x.row > 0)) jumlah[(STATUS as readonly string[]).includes(p.status) ? p.status : BELUM]++;
    return NextResponse.json({
      config,
      day,
      dayAda,
      days,
      form: { open: form.open, message: form.message },
      jumlah,
      total: dayAda ? peserta.filter((x) => x.row > 0).length : peserta.length,
      bukti: peserta.filter((p) => p.bukti).length,
      sekarang: nowJakarta().stamp,
      storageBukti: storageAktif(),
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal membaca data." }, { status: 500 });
  }
}
