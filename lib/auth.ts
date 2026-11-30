import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Cek header x-dashboard-kode terhadap env DASHBOARD_KODE. */
export function kodeValid(req: Request): boolean {
  const expected = process.env.DASHBOARD_KODE ?? "";
  const got = req.headers.get("x-dashboard-kode") ?? "";
  if (!expected || !got) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}
