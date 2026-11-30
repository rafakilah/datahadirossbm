import "server-only";
import { timingSafeEqual } from "node:crypto";

function cocok(expected: string | undefined, got: string | null): boolean {
  if (!expected || !got) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Header x-dashboard-kode cocok dengan DASHBOARD_KODE (admin juga boleh). */
export function kodeValid(req: Request): boolean {
  const got = req.headers.get("x-dashboard-kode");
  return cocok(process.env.DASHBOARD_KODE, got) || cocok(process.env.ADMIN_KODE, got);
}

/** Header x-admin-kode cocok dengan ADMIN_KODE. */
export function adminValid(req: Request): boolean {
  return cocok(process.env.ADMIN_KODE, req.headers.get("x-admin-kode"));
}
