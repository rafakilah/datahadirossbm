import "server-only";
import { batchGet, type Grid } from "./sheets";

export const STATUS = ["Hadir penuh", "Tidak hadir", "Menyusul", "Meninggalkan lebih awal"] as const;
export type Status = (typeof STATUS)[number];
export const BELUM = "Belum konfirmasi";

export const SHEET_DATA = "DATA FULL";
export const SHEET_LOG = "DAFTAR HADIR DAY";
/** Baris pertama data peserta di DATA FULL (baris 1 judul, baris 2 sampai 3 kosong). */
export const DATA_START_ROW = 4;

export type Peserta = {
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

export function parsePeserta(g: Grid, kelompok: Kelompok[]): Peserta[] {
  const byNim = new Map<string, string>();
  for (const k of kelompok) for (const n of k.nims) byNim.set(n, k.nama);
  const out: Peserta[] = [];
  g.forEach((r, i) => {
    const nim = (r[2] ?? "").toString().trim();
    if (!/^\d{8}$/.test(nim)) return;
    out.push({
      row: DATA_START_ROW + i,
      kode: (r[1] ?? "").toString().trim(),
      nim,
      nama: (r[3] ?? "").toString().trim(),
      kelompok: byNim.get(nim) ?? "",
      status: (r[4] ?? "").toString().trim(),
      alasan: (r[5] ?? "").toString().trim(),
      rinci: (r[6] ?? "").toString().trim(),
      jam: (r[7] ?? "").toString().trim(),
      bukti: buktiPath((r[8] ?? "").toString().trim()),
    });
  });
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

export function formState(config: Config, d = new Date()): FormState {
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

/** Satu request ke Sheets API untuk peserta, kelompok, dan config. */
export async function loadAll() {
  const [data, kel, cfg] = await batchGet([
    `'${SHEET_DATA}'!A${DATA_START_ROW}:I1000`,
    "'Kelompok OS'!A1:Z300",
    "Config!A1:B50",
  ]);
  const kelompok = parseKelompok(kel);
  const peserta = parsePeserta(data, kelompok);
  const config = parseConfig(cfg);
  return { peserta, kelompok, config, form: formState(config) };
}
