import "server-only";
import { batchGet, updateValues } from "./sheets";

/** Tulis key/value ke tab Config; baris lain dibiarkan, key baru ditambahkan di bawah. */
export async function simpanConfig(ubah: Map<string, string>): Promise<void> {
  const [rows] = await batchGet(["Config!A1:B50"]);
  const out = rows.length ? rows.map((r) => [(r[0] ?? "").toString(), (r[1] ?? "").toString()]) : [["KEY", "VALUE"]];
  for (const [k, v] of ubah) {
    const i = out.findIndex((r) => r[0].trim().toLowerCase() === k);
    if (i >= 0) out[i][1] = v;
    else out.push([k, v]);
  }
  await updateValues(`Config!A1:B${out.length}`, out);
}
