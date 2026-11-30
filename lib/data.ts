import "server-only";
import { batchGet, sheetTitles, type Grid } from "./sheets";

export const STATUS = ["Hadir penuh", "Tidak hadir", "Menyusul", "Meninggalkan lebih awal"] as const;
export type Status = (typeof STATUS)[number];
export const BELUM = "Belum konfirmasi";

export const SHEET_DATA = "DATA FULL";
export const SHEET_LOG = "DAFTAR HADIR DAY";
/** Baris pertama data peserta di DATA FULL (baris 1 judul, baris 2 sampai 3 kosong). */
export const DATA_START_ROW = 4;

/**
 * Tab per hari: "DAY 1", "DAY 2", ...
 * Kolom: A NO, B KODE OS, C NIM, D NAMA, E KELOMPOK, F STATUS, G ALASAN SOP,
 * H ALASAN RINCI, I JAM, J BUKTI, K WAKTU. Baris 1 judul, peserta mulai baris 2.
 */
export const DAY_HEADER = ["NO", "KODE OS", "NIM", "NAMA", "KELOMPOK", "STATUS", "ALASAN SOP", "ALASAN RINCI", "JAM", "BUKTI", "WAKTU"];
export const DAY_START_ROW = 2;
export const isDayTitle = (t: string) => /^DAY \d+$/.test(t);
export const dayNumber = (t: string) => Number(t.replace(/\D/g, "")) || 0;

export type Peserta = {
  /** baris peserta di tab day yang sedang dibaca; 0 kalau tidak ada di tab itu */
  row: number;
  kode: string;
  nim: string;
  nama: string;
  kelompok: string;
  status: string;
  alasan: string;
  rinci: string;
  jam: string;
  bukti: string; // pathname file di Vercel Blob
};

export type Kelompok = {
  nama: string;
  nomor: number;
  mentor: string[];
  line: string;
  nims: string[];
};

export type Config = {
  tanggalH1: string; // YYYY-MM-DD, kosong kalau belum diisi
  jamBuka: string; // HH:mm
  jamTutup: string; // HH:mm
  alasanSop: string[];
  /** otomatis = ikut jadwal; buka/tutup = dipaksa dari halaman admin */
  statusForm: "otomatis" | "buka" | "tutup";
  /** nama tab day yang sedang aktif, misalnya "DAY 2" */
  dayAktif: string;
};

export type FormState = { open: boolean; message: string; config: Config };

const cell = (g: Grid, r: number, c: number) => (g[r]?.[c] ?? "").toString().trim();

function normJam(v: string, fallback: string): string {
  const m = /^(\d{1,2})[:.](\d{2})/.exec(v.trim());
  if (!m) return fallback;
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function normTanggal(v: string): string {
  const s = v.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  // Locale Indonesia menampilkan tanggal sebagai dd/mm/yyyy
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}

function isPlaceholder(v: string) {
  return v === "" || v.startsWith("(");
}

function parseStatusForm(v: string, modeUji: string): Config["statusForm"] {
  const s = v.trim().toLowerCase();
  if (s === "buka" || s === "tutup") return s;
  // kompatibel dengan versi lama: mode_uji = ya berarti form dibuka paksa
  return /^(ya|yes|true|1)$/i.test(modeUji.trim()) ? "buka" : "otomatis";
}

export function parseConfig(g: Grid): Config {
  const kv = new Map<string, string>();
  for (const row of g) {
    const k = (row[0] ?? "").toString().trim().toLowerCase();
    if (k) kv.set(k, (row[1] ?? "").toString().trim());
  }
  const alasanRaw = kv.get("alasan_sop") ?? "";
  return {
    tanggalH1: normTanggal(kv.get("tanggal_h1") ?? ""),
    jamBuka: normJam(kv.get("jam_buka") ?? "", "07:00"),
    jamTutup: normJam(kv.get("jam_tutup") ?? "", "21:00"),
    alasanSop: isPlaceholder(alasanRaw)
      ? []
      : alasanRaw
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean),
    dayAktif: (kv.get("day_aktif") ?? "").trim().toUpperCase(),
    statusForm: parseStatusForm(kv.get("status_form") ?? "", kv.get("mode_uji") ?? ""),
  };
}

/**
 * Sheet "Kelompok OS" disusun menyamping: tiap blok berisi judul "Kelompok N",
 * baris Mentor, baris judul NIM/Nama, daftar NIM, lalu "Grup LINE" + link.
 * NIM selalu ada di kolom yang sama dengan judul "Kelompok N".
 */
export function parseKelompok(g: Grid): Kelompok[] {
  const out: Kelompok[] = [];
  for (let r = 0; r < g.length; r++) {
    for (let c = 0; c < (g[r]?.length ?? 0); c++) {
      const m = /^Kelompok\s+(\d+)$/i.exec(cell(g, r, c));
      if (!m) continue;
      const k: Kelompok = { nama: `Kelompok ${m[1]}`, nomor: Number(m[1]), mentor: [], line: "", nims: [] };
      let inMentor = false;
      for (let rr = r + 1; rr < g.length; rr++) {
        const a = cell(g, rr, c);
        const b = cell(g, rr, c + 1);
        if (/^Kelompok\s+\d+$/i.test(a)) break;
        if (/^mentor$/i.test(a)) {
          inMentor = true;
          if (b) k.mentor.push(b);
          continue;
        }
        if (/^grup line$/i.test(a)) {
          k.line = b;
          break;
        }
        if (/^nim$/i.test(a)) {
          inMentor = false;
          continue;
        }
        if (/^\d{8}$/.test(a)) {
          k.nims.push(a);
          continue;
        }
        if (inMentor && !a && b) k.mentor.push(b);
      }
      out.push(k);
    }
  }
  return out.sort((x, y) => x.nomor - y.nomor);
}

/** Daftar peserta dari DATA FULL (A sampai D), digabung dengan jawaban di tab day (kalau ada). */
export function parsePeserta(master: Grid, kelompok: Kelompok[], day: Grid = []): Peserta[] {
  const byNim = new Map<string, string>();
  for (const k of kelompok) for (const n of k.nims) byNim.set(n, k.nama);
  const jawaban = new Map<string, { row: number; r: string[] }>();
  day.forEach((r, i) => {
    const nim = (r[2] ?? "").toString().trim();
    if (/^\d{8}$/.test(nim)) jawaban.set(nim, { row: DAY_START_ROW + i, r: r.map((x) => (x ?? "").toString().trim()) });
  });
  const out: Peserta[] = [];
  for (const r of master) {
    const nim = (r[2] ?? "").toString().trim();
    if (!/^\d{8}$/.test(nim)) continue;
    const j = jawaban.get(nim);
    out.push({
      row: j?.row ?? 0,
      kode: (r[1] ?? "").toString().trim(),
      nim,
      nama: (r[3] ?? "").toString().trim(),
      kelompok: byNim.get(nim) ?? "",
      status: j?.r[5] ?? "",
      alasan: j?.r[6] ?? "",
      rinci: j?.r[7] ?? "",
      jam: j?.r[8] ?? "",
      bukti: buktiPath(j?.r[9] ?? ""),
    });
  }
  return out;
}

/** Kolom I berisi link .../bukti?p=<pathname>; ambil pathname-nya saja. */
export function buktiPath(v: string): string {
  if (!v) return "";
  const m = /[?&]p=([^&]+)/.exec(v);
  return m ? decodeURIComponent(m[1]) : v.startsWith("bukti/") ? v : "";
}

export function nowJakarta(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const tanggal = `${parts.year}-${parts.month}-${parts.day}`;
  const jam = `${parts.hour}:${parts.minute}`;
  return { tanggal, jam, stamp: `${tanggal} ${jam}:${parts.second}` };
}

export function formState(config: Config, dayAda = true, d = new Date()): FormState {
  if (!config.dayAktif || !dayAda) {
    return { open: false, message: "Belum ada day aktif. Panitia perlu memulai day di halaman admin.", config };
  }
  if (config.statusForm === "buka") return { open: true, message: "Form dibuka oleh panitia.", config };
  if (config.statusForm === "tutup") return { open: false, message: "Form sedang ditutup oleh panitia.", config };
  if (!config.tanggalH1) {
    return { open: false, message: "Form belum dijadwalkan.", config };
  }
  const now = nowJakarta(d);
  const jadwal = `${config.tanggalH1}, pukul ${config.jamBuka} sampai ${config.jamTutup} WIB`;
  if (now.tanggal < config.tanggalH1 || (now.tanggal === config.tanggalH1 && now.jam < config.jamBuka)) {
    return { open: false, message: `Form belum dibuka. Jadwal: ${jadwal}.`, config };
  }
  if (now.tanggal > config.tanggalH1 || now.jam >= config.jamTutup) {
    return { open: false, message: "Form sudah ditutup.", config };
  }
  return { open: true, message: `Form dibuka sampai pukul ${config.jamTutup} WIB.`, config };
}

/** Tab day yang ada di spreadsheet, urut DAY 1, DAY 2, ... */
export async function daftarDay(): Promise<string[]> {
  const titles = await sheetTitles();
  return titles.filter(isDayTitle).sort((a, b) => dayNumber(a) - dayNumber(b));
}

/**
 * Baca master peserta, kelompok, config, lalu jawaban di tab day.
 * Tanpa `day`, yang dibaca adalah day aktif dari Config.
 */
export async function loadAll(opts: { day?: string } = {}) {
  const [data, kel, cfg] = await batchGet([
    `'${SHEET_DATA}'!A${DATA_START_ROW}:D1000`,
    "'Kelompok OS'!A1:Z300",
    "Config!A1:B50",
  ]);
  const kelompok = parseKelompok(kel);
  const config = parseConfig(cfg);
  const day = (opts.day ?? config.dayAktif).trim().toUpperCase();
  let dayGrid: Grid = [];
  let dayAda = false;
  if (day && isDayTitle(day)) {
    try {
      [dayGrid] = await batchGet([`'${day}'!A${DAY_START_ROW}:K2000`]);
      dayAda = true;
    } catch (e) {
      // Tab belum ada: Sheets API menjawab 400 "Unable to parse range"
      if (!String(e).includes("Unable to parse range")) throw e;
    }
  }
  const peserta = parsePeserta(data, kelompok, dayGrid);
  const aktifAda = day === config.dayAktif ? dayAda : true;
  return { peserta, kelompok, config, day, dayAda, form: formState(config, aktifAda) };
}
