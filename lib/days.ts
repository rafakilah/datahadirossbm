import "server-only";
import { DAY_HEADER, DAY_START_ROW, isDayTitle, dayNumber, STATUS, BELUM, type Kelompok, type Peserta } from "./data";
import { batchUpdate, spreadsheetMeta, updateValues } from "./sheets";

/** 0 -> A, 1 -> B, ..., 26 -> AA */
function colLetter(index: number): string {
  let s = "";
  let n = index + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export class DayAdaError extends Error {
  constructor(public title: string) {
    super(`${title} sudah ada`);
  }
}

/** Buat tab "DAY N" (default: nomor berikutnya) berisi semua peserta, dengan kolom jawaban kosong. */
export async function buatDayBaru(peserta: Peserta[], kelompok: Kelompok[], nomor?: number): Promise<string> {
  const meta = await spreadsheetMeta();
  const days = meta.sheets.map((s) => s.properties.title).filter(isDayTitle);
  const n = nomor ?? days.reduce((m, t) => Math.max(m, dayNumber(t)), 0) + 1;
  const title = `DAY ${n}`;
  if (days.includes(title)) throw new DayAdaError(title);
  const urutKelompok = new Map(kelompok.map((k) => [k.nama, k.nomor]));
  const baris = [...peserta]
    .sort(
      (a, b) =>
        (urutKelompok.get(a.kelompok) ?? 999) - (urutKelompok.get(b.kelompok) ?? 999) || a.kode.localeCompare(b.kode),
    )
    .map((p, i) => [String(i + 1), p.kode, p.nim, p.nama, p.kelompok, "", "", "", "", "", ""]);

  const sheetId = Math.floor(Math.random() * 1e9);
  await batchUpdate([
    {
      addSheet: {
        properties: {
          sheetId,
          title,
          index: meta.sheets.length,
          gridProperties: { rowCount: baris.length + 10, columnCount: DAY_HEADER.length, frozenRowCount: 1 },
        },
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true } } },
        fields: "userEnteredFormat.textFormat.bold",
      },
    },
  ]);
  await updateValues(`'${title}'!A1:K${baris.length + 1}`, [DAY_HEADER, ...baris]);
  await susunRekap(kelompok.map((k) => k.nama));
  return title;
}

/**
 * Tab "Rekap": satu kolom per day. Baris status dihitung dengan COUNTIF dari kolom F tab day,
 * total keseluruhan dibuat terpisah di bawahnya, lalu tabel total per kelompok
 * (COUNTIFS kelompok x status) untuk tiap day.
 */
export async function susunRekap(kelompok: string[]): Promise<void> {
  const meta = await spreadsheetMeta();
  // Locale Indonesia (dan sebagian besar Eropa) memakai ; sebagai pemisah argumen rumus
  const sep = /^(en|ja|zh|ko|th)(_|$)/.test(meta.properties.locale) ? "," : ";";
  const days = meta.sheets
    .map((s) => s.properties.title)
    .filter(isDayTitle)
    .sort((a, b) => dayNumber(a) - dayNumber(b));
  let rekap = meta.sheets.find((s) => s.properties.title === "Rekap");
  if (!rekap) {
    const sheetId = Math.floor(Math.random() * 1e9);
    await batchUpdate([{ addSheet: { properties: { sheetId, title: "Rekap", index: 0 } } }]);
    rekap = { properties: { sheetId, title: "Rekap" } };
  }

  const kolom = days.map((d, i) => {
    const c = colLetter(i + 1);
    const ref = `'${d}'!$F$${DAY_START_ROW}:$F`;
    return {
      head: d,
      status: STATUS.map((_, j) => `=COUNTIF(${ref}${sep}$A${4 + j})`),
      belum: `=${c}12-${c}13`,
      total: `=COUNTA('${d}'!$C$${DAY_START_ROW}:$C)`,
      sudah: `=SUM(${c}4:${c}7)`,
    };
  });
  const lebar = Math.max(days.length + 1, 2);
  const baris = (first: string, rest: string[]) => [first, ...rest, ...Array(lebar - 1 - rest.length).fill("")];
  const grid: string[][] = [
    baris("REKAP KEHADIRAN OS SBM 2026", []),
    baris("", []),
    baris("STATUS", kolom.map((k) => k.head)),
    ...STATUS.map((s, j) => baris(s, kolom.map((k) => k.status[j]))),
    baris(BELUM, kolom.map((k) => k.belum)),
    baris("", []),
    baris("", []),
    baris("TOTAL KESELURUHAN", kolom.map((k) => k.head)),
    baris("Total peserta", kolom.map((k) => k.total)),
    baris("Sudah konfirmasi", kolom.map((k) => k.sudah)),
  ];

  // Tabel total per kelompok (mulai baris 16): A kelompok, B anggota, lalu 5 kolom status per day.
  const STATUS_KEL = [...STATUS, BELUM];
  const KEL_TITLE = 15; // index baris (0-based)
  const KEL_HEAD1 = KEL_TITLE + 1; // nama day
  const KEL_HEAD2 = KEL_TITLE + 2; // nama status
  const kelStart = KEL_HEAD2 + 2; // nomor baris sheet (1-based) kelompok pertama
  const terakhir = days[days.length - 1];
  const lebarKel = 2 + days.length * STATUS_KEL.length;
  const lebarTotal = Math.max(lebar, lebarKel);
  const pad = (r: string[]) => [...r, ...Array(Math.max(0, lebarTotal - r.length)).fill("")];
  const kelGrid: string[][] = [];
  if (days.length && kelompok.length) {
    kelGrid.push(pad(["TOTAL PER KELOMPOK"]));
    kelGrid.push(pad(["", "", ...days.flatMap((d) => STATUS_KEL.map((_, j) => (j === 0 ? d : "")))]));
    kelGrid.push(pad(["KELOMPOK", "ANGGOTA", ...days.flatMap(() => STATUS_KEL)]));
    kelompok.forEach((k, i) => {
      const r = kelStart + i;
      const cells = [k, `=COUNTIF('${terakhir}'!$E$${DAY_START_ROW}:$E${sep}$A${r})`];
      days.forEach((d, di) => {
        const c0 = 2 + di * STATUS_KEL.length;
        STATUS.forEach((_, j) => {
          const head = `${colLetter(c0 + j)}$${KEL_HEAD2 + 1}`;
          cells.push(`=COUNTIFS('${d}'!$E$${DAY_START_ROW}:$E${sep}$A${r}${sep}'${d}'!$F$${DAY_START_ROW}:$F${sep}${head})`);
        });
        // belum = anggota dikurangi yang sudah memilih salah satu status
        cells.push(`=$B${r}-SUM(${colLetter(c0)}${r}:${colLetter(c0 + STATUS.length - 1)}${r})`);
      });
      kelGrid.push(pad(cells));
    });
    const rAkhir = kelStart + kelompok.length - 1;
    kelGrid.push(
      pad([
        "TOTAL",
        ...Array.from({ length: lebarKel - 1 }, (_, j) => `=SUM(${colLetter(j + 1)}${kelStart}:${colLetter(j + 1)}${rAkhir})`),
      ]),
    );
  }
  const semua = [...grid.map(pad), ...(kelGrid.length ? [pad([]), pad([]), ...kelGrid] : [])];

  const sid = rekap.properties.sheetId;
  await batchUpdate([
    {
      updateSheetProperties: {
        properties: {
          sheetId: sid,
          gridProperties: { rowCount: semua.length + 5, columnCount: Math.max(lebarTotal + 1, 4) },
        },
        fields: "gridProperties.rowCount,gridProperties.columnCount",
      },
    },
    { updateCells: { range: { sheetId: sid }, fields: "userEnteredValue,userEnteredFormat" } },
  ]);
  await updateValues(`Rekap!A1:${colLetter(lebarTotal - 1)}${semua.length}`, semua, "USER_ENTERED");

  const header = (row: number, w = lebar) => ({
    repeatCell: {
      range: { sheetId: sid, startRowIndex: row, endRowIndex: row + 1, startColumnIndex: 0, endColumnIndex: w },
      cell: {
        userEnteredFormat: {
          textFormat: { bold: true },
          backgroundColorStyle: { rgbColor: { red: 0.9, green: 0.92, blue: 0.96 } },
        },
      },
      fields: "userEnteredFormat.textFormat,userEnteredFormat.backgroundColorStyle",
    },
  });
  const solid = { style: "SOLID" };
  const border = (r0: number, r1: number, w = lebar) => ({
    updateBorders: {
      range: { sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: 0, endColumnIndex: w },
      top: solid,
      bottom: solid,
      left: solid,
      right: solid,
      innerHorizontal: solid,
      innerVertical: solid,
    },
  });
  await batchUpdate([
    {
      repeatCell: {
        range: { sheetId: sid, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true, fontSize: 13 } } },
        fields: "userEnteredFormat.textFormat",
      },
    },
    header(2),
    header(10),
    border(2, 8),
    border(10, 13),
    ...(kelGrid.length
      ? [
          {
            repeatCell: {
              range: { sheetId: sid, startRowIndex: KEL_TITLE, endRowIndex: KEL_TITLE + 1, startColumnIndex: 0, endColumnIndex: 1 },
              cell: { userEnteredFormat: { textFormat: { bold: true } } },
              fields: "userEnteredFormat.textFormat",
            },
          },
          header(KEL_HEAD1, lebarKel),
          header(KEL_HEAD2, lebarKel),
          header(KEL_HEAD2 + 1 + kelompok.length, lebarKel),
          border(KEL_HEAD1, KEL_HEAD2 + 2 + kelompok.length, lebarKel),
          {
            repeatCell: {
              range: { sheetId: sid, startRowIndex: KEL_HEAD2, endRowIndex: KEL_HEAD2 + 1, startColumnIndex: 1, endColumnIndex: lebarKel },
              cell: { userEnteredFormat: { wrapStrategy: "WRAP", horizontalAlignment: "CENTER", verticalAlignment: "MIDDLE" } },
              fields: "userEnteredFormat.wrapStrategy,userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment",
            },
          },
          {
            updateDimensionProperties: {
              range: { sheetId: sid, dimension: "COLUMNS", startIndex: 1, endIndex: lebarKel },
              properties: { pixelSize: 100 },
              fields: "pixelSize",
            },
          },
        ]
      : []),
    {
      updateDimensionProperties: {
        range: { sheetId: sid, dimension: "COLUMNS", startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 220 },
        fields: "pixelSize",
      },
    },
  ]);
}
