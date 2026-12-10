import "server-only";
import { nowJakarta } from "./data";
import { appendValues, batchGet, batchUpdate, spreadsheetMeta, updateValues } from "./sheets";

export const LOG_HEADER = [
  "WAKTU",
  "NIM",
  "KODE OS",
  "NAMA",
  "KELOMPOK",
  "STATUS",
  "ALASAN SOP",
  "ALASAN RINCI",
  "JAM MENYUSUL/MENINGGALKAN",
  "BUKTI",
  "DAY",
];

/** Satu tab log per day: "DAFTAR HADIR DAY 5", "DAFTAR HADIR DAY 6", ... */
export const namaLog = (day: string) => `DAFTAR HADIR ${day}`;

const tidakAda = (e: unknown) => String(e).includes("Unable to parse range");

/** Buat tab log untuk day itu (dengan judul kolom) kalau belum ada. */
export async function pastikanLog(day: string): Promise<string> {
  const nama = namaLog(day);
  const meta = await spreadsheetMeta();
  if (meta.sheets.some((s) => s.properties.title === nama)) return nama;
  await batchUpdate([
    {
      addSheet: {
        properties: { title: nama, index: meta.sheets.length, gridProperties: { frozenRowCount: 1, columnCount: 12 } },
      },
    },
  ]);
  await updateValues(`'${nama}'!A1:K1`, [LOG_HEADER]);
  return nama;
}

/**
 * Tulis jawaban ke log day itu: satu baris per NIM. Kalau NIM sudah punya baris, baris itu ditimpa
 * (jawaban terakhir), bukan ditambah baris baru. Di jalur ini tidak pernah ada baris yang dihapus,
 * jadi nomor baris tetap stabil walau banyak peserta mengirim bersamaan.
 */
export async function tulisLog(row: string[], nim: string, day: string): Promise<void> {
  let nama = namaLog(day);
  let colB: string[][];
  try {
    [colB] = await batchGet([`'${nama}'!B2:B`]);
  } catch (e) {
    if (!tidakAda(e)) throw e;
    nama = await pastikanLog(day);
    colB = [];
  }
  let target = -1;
  for (let i = 0; i < colB.length; i++) {
    if ((colB[i]?.[0] ?? "").toString().trim() === nim) target = i + 2; // ambil yang paling bawah
  }
  if (target > 0) await updateValues(`'${nama}'!A${target}:K${target}`, [row]);
  else await appendValues(`'${nama}'!A:K`, [row]);
}

/**
 * Hapus baris dobel di log day itu (sisa kiriman yang benar-benar bersamaan): per NIM hanya baris
 * paling bawah (paling akhir) yang disimpan, baris kosong di tengah ikut dirapikan.
 * Sebelum menghapus, seluruh log disalin dulu ke tab cadangan.
 */
export async function rapikanLog(day: string): Promise<{ dihapus: number; sisa: number; backup: string; tab: string }> {
  const tab = namaLog(day);
  let grid: string[][];
  try {
    [grid] = await batchGet([`'${tab}'!A2:K`]);
  } catch (e) {
    if (tidakAda(e)) return { dihapus: 0, sisa: 0, backup: "", tab };
    throw e;
  }
  const terakhir = new Map<string, number>();
  grid.forEach((r, i) => {
    const nim = (r[1] ?? "").toString().trim();
    if (nim) terakhir.set(nim, i);
  });
  const hapus: number[] = [];
  grid.forEach((r, i) => {
    const nim = (r[1] ?? "").toString().trim();
    const kosong = r.every((c) => !(c ?? "").toString().trim());
    if (kosong || (nim && terakhir.get(nim) !== i)) hapus.push(i);
  });
  const sisa = grid.length - hapus.length;
  if (hapus.length === 0) return { dihapus: 0, sisa, backup: "", tab };

  const meta = await spreadsheetMeta();
  const log = meta.sheets.find((s) => s.properties.title === tab);
  if (!log) throw new Error("Tab log tidak ditemukan");
  const backup = `BACKUP ${tab} ${nowJakarta().stamp.replace(/:/g, ".")}`;
  await batchUpdate([
    { duplicateSheet: { sourceSheetId: log.properties.sheetId, insertSheetIndex: meta.sheets.length, newSheetName: backup } },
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
  return { dihapus: hapus.length, sisa, backup, tab };
}
