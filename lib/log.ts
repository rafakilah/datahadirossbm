import "server-only";
import { SHEET_LOG, nowJakarta } from "./data";
import { appendValues, batchGet, batchUpdate, spreadsheetMeta, updateValues } from "./sheets";

/**
 * Tulis jawaban ke log DAFTAR HADIR DAY: satu baris per NIM per day.
 * Kalau NIM itu sudah punya baris untuk day yang sama, baris itu ditimpa (jawaban terakhir),
 * bukan ditambah baris baru. Di jalur ini tidak pernah ada baris yang dihapus, jadi nomor
 * baris tetap stabil walau banyak peserta mengirim bersamaan.
 */
export async function tulisLog(row: string[], nim: string, day: string): Promise<void> {
  const [colB, colK] = await batchGet([`'${SHEET_LOG}'!B2:B`, `'${SHEET_LOG}'!K2:K`]);
  let target = -1;
  for (let i = 0; i < colB.length; i++) {
    if ((colB[i]?.[0] ?? "").toString().trim() === nim && (colK[i]?.[0] ?? "").toString().trim() === day) {
      target = i + 2; // nomor baris sheet; ambil yang paling bawah kalau ada lebih dari satu
    }
  }
  if (target > 0) await updateValues(`'${SHEET_LOG}'!A${target}:K${target}`, [row]);
  else await appendValues(`'${SHEET_LOG}'!A:K`, [row]);
}

/**
 * Hapus baris dobel di log (sisa kiriman yang benar-benar bersamaan): per NIM per day hanya
 * baris paling bawah (paling akhir) yang disimpan, baris kosong di tengah ikut dirapikan.
 * Sebelum menghapus, seluruh log disalin dulu ke tab cadangan.
 */
export async function rapikanLog(): Promise<{ dihapus: number; sisa: number; backup: string }> {
  const [grid] = await batchGet([`'${SHEET_LOG}'!A2:K`]);
  const terakhir = new Map<string, number>();
  grid.forEach((r, i) => {
    const nim = (r[1] ?? "").toString().trim();
    if (nim) terakhir.set(`${nim}|${(r[10] ?? "").toString().trim()}`, i);
  });
  const hapus: number[] = [];
  grid.forEach((r, i) => {
    const nim = (r[1] ?? "").toString().trim();
    const kosong = r.every((c) => !(c ?? "").toString().trim());
    if (kosong || (nim && terakhir.get(`${nim}|${(r[10] ?? "").toString().trim()}`) !== i)) hapus.push(i);
  });
  const sisa = grid.length - hapus.length;
  if (hapus.length === 0) return { dihapus: 0, sisa, backup: "" };

  const meta = await spreadsheetMeta();
  const log = meta.sheets.find((s) => s.properties.title === SHEET_LOG);
  if (!log) throw new Error("Tab log tidak ditemukan");
  const backup = `BACKUP LOG ${nowJakarta().stamp.replace(/:/g, ".")}`;
  await batchUpdate([
    {
      duplicateSheet: {
        sourceSheetId: log.properties.sheetId,
        insertSheetIndex: meta.sheets.length,
        newSheetName: backup,
      },
    },
  ]);
  // dari bawah ke atas supaya indeks baris yang belum dihapus tidak bergeser
  await batchUpdate(
    hapus
      .sort((a, b) => b - a)
      .map((i) => ({
        deleteDimension: {
          range: { sheetId: log.properties.sheetId, dimension: "ROWS", startIndex: i + 1, endIndex: i + 2 },
        },
      })),
  );
  return { dihapus: hapus.length, sisa, backup };
}
