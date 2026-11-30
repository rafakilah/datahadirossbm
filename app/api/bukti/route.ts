import { NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { kodeValid } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Kirim file bukti (private) ke panitia yang memegang kode dashboard. */
export async function GET(req: Request) {
  if (!kodeValid(req)) return NextResponse.json({ error: "Kode dashboard salah." }, { status: 401 });
  const p = new URL(req.url).searchParams.get("p") ?? "";
  if (!/^bukti\/(DAY-\d+\/)?\d{8}\/[\w.-]+$/.test(p)) return NextResponse.json({ error: "Alamat bukti tidak valid." }, { status: 400 });
  try {
    const res = await get(p, { access: "private" });
    if (!res || res.statusCode !== 200) return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
    return new Response(res.stream, {
      headers: {
        "Content-Type": res.blob.contentType,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Gagal mengambil file." }, { status: 500 });
  }
}
