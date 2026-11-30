"use client";

import { useEffect, useState } from "react";

type Config = {
  tanggalH1: string;
  jamBuka: string;
  jamTutup: string;
  alasanSop: string[];
  statusForm: "otomatis" | "buka" | "tutup";
  dayAktif: string;
};
type Data = {
  config: Config;
  day: string;
  dayAda: boolean;
  days: string[];
  form: { open: boolean; message: string };
  jumlah: Record<string, number>;
  total: number;
  bukti: number;
  sekarang: string;
  storageBukti: boolean;
};

const KEY = "admin-kode";
const KONFIRMASI_SEMUA = "HAPUS SEMUA";
const KONFIRMASI_DAY = "MULAI DAY BARU";

export default function AdminPage() {
  const [kode, setKode] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  // form pengaturan
  const [tanggal, setTanggal] = useState("");
  const [jamBuka, setJamBuka] = useState("07:00");
  const [jamTutup, setJamTutup] = useState("21:00");
  const [alasan, setAlasan] = useState("");

  // hapus data (2 langkah)
  const [hapusMode, setHapusMode] = useState<"" | "nim" | "semua">("");
  const [nimHapus, setNimHapus] = useState("");
  const [ketik, setKetik] = useState("");

  // day baru (2 langkah)
  const [dayMode, setDayMode] = useState(false);
  const [tanggalBaru, setTanggalBaru] = useState("");
  const [ketikDay, setKetikDay] = useState("");

  async function api(path: string, init?: RequestInit, k = kode) {
    const res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", "x-admin-kode": k, ...(init?.headers ?? {}) },
    });
    const json = await res.json().catch(() => ({ error: "Respons tidak terbaca." }));
    if (!res.ok) throw new Error(json.error ?? "Terjadi kesalahan.");
    return json;
  }

  async function load(k = kode) {
    setBusy(true);
    setError("");
    try {
      const d: Data = await api("/api/admin", undefined, k);
      setData(d);
      setTanggal(d.config.tanggalH1);
      setJamBuka(d.config.jamBuka);
      setJamTutup(d.config.jamTutup);
      setAlasan(d.config.alasanSop.join("\n"));
      try {
        sessionStorage.setItem(KEY, k);
      } catch {}
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let saved = "";
    try {
      saved = sessionStorage.getItem(KEY) ?? "";
    } catch {}
    if (saved) {
      setKode(saved);
      load(saved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function simpan(body: Partial<Config>, pesan: string) {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      await api("/api/admin/config", { method: "POST", body: JSON.stringify(body) });
      setInfo(pesan);
      await load();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function hapus() {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const body = hapusMode === "semua" ? { scope: "semua", konfirmasi: ketik } : { scope: "nim", nim: nimHapus, konfirmasi: ketik };
      const r = await api("/api/admin/clear", { method: "POST", body: JSON.stringify(body) });
      setInfo(r.pesan);
      batalHapus();
      await load();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function aksiDay(body: Record<string, string>) {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      const r = await api("/api/admin/day", { method: "POST", body: JSON.stringify(body) });
      setInfo(r.pesan);
      setDayMode(false);
      setKetikDay("");
      setTanggalBaru("");
      await load();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  function batalHapus() {
    setHapusMode("");
    setKetik("");
  }

  function logout() {
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
    setData(null);
    setKode("");
  }

  if (!data) {
    return (
      <main>
        <h1>Admin</h1>
        <p className="sub">Khusus koordinator OS SBM 2026.</p>
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
        >
          <label htmlFor="kode">Password admin</label>
          <div className="row">
            <input id="kode" type="password" value={kode} onChange={(e) => setKode(e.target.value)} autoFocus />
            <button type="submit" disabled={busy || !kode}>
              Masuk
            </button>
          </div>
        </form>
        {error && <div className="msg err">{error}</div>}
      </main>
    );
  }

  const sf = data.config.statusForm;
  const sudah = data.total - (data.jumlah["Belum konfirmasi"] ?? 0);
  const konfirmasiCocok = hapusMode === "semua" ? ketik === KONFIRMASI_SEMUA : ketik === nimHapus && /^\d{8}$/.test(nimHapus);

  return (
    <main>
      <div className="row" style={{ alignItems: "center" }}>
        <h1>Admin</h1>
        <a href="/dashboard" style={{ flex: "0 0 auto" }}>
          Dashboard
        </a>
        <button className="secondary" onClick={logout}>
          Keluar
        </button>
      </div>
      <p className="sub">Waktu server: {data.sekarang} WIB</p>

      {error && <div className="msg err">{error}</div>}
      {info && <div className="msg ok">{info}</div>}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Day</h2>
        {data.dayAda ? (
          <p style={{ marginTop: 0 }}>
            Day aktif: <b>{data.day}</b>. Jawaban peserta masuk ke tab <b>{data.day}</b> di sheet.
          </p>
        ) : (
          <div className="msg warn" style={{ marginTop: 0 }}>
            Belum ada day aktif. Klik &quot;Mulai day baru&quot; supaya form bisa dipakai.
          </div>
        )}

        {!dayMode ? (
          <div className="row">
            {data.days.length > 1 && (
              <div>
                <label htmlFor="dayAktif" style={{ marginTop: 0 }}>
                  Ganti day aktif
                </label>
                <select
                  id="dayAktif"
                  value={data.config.dayAktif}
                  disabled={busy}
                  onChange={(e) => simpan({ dayAktif: e.target.value }, `${e.target.value} jadi day aktif.`)}
                >
                  {data.days.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button disabled={busy} onClick={() => setDayMode(true)}>
              Mulai day baru...
            </button>
            <button className="secondary" disabled={busy} onClick={() => aksiDay({ aksi: "rekap" })}>
              Susun ulang Rekap
            </button>
          </div>
        ) : (
          <>
            <div className="msg warn" style={{ marginTop: 0 }}>
              Langkah 2 dari 2: tab <b>DAY {data.days.length ? Math.max(...data.days.map((d) => Number(d.replace(/\D/g, "")))) + 1 : 1}</b>{" "}
              akan dibuat berisi semua peserta dan langsung jadi day aktif.
              {data.dayAda && ` Data ${data.day} tetap tersimpan di tabnya dan tidak berubah lagi.`}
            </div>
            <label htmlFor="tglBaru">Tanggal day baru (opsional, bisa diatur nanti)</label>
            <input id="tglBaru" type="date" value={tanggalBaru} onChange={(e) => setTanggalBaru(e.target.value)} />
            <label htmlFor="ketikDay">
              Ketik <b>{KONFIRMASI_DAY}</b> untuk konfirmasi
            </label>
            <input id="ketikDay" value={ketikDay} onChange={(e) => setKetikDay(e.target.value)} autoComplete="off" autoFocus />
            <div className="row" style={{ marginTop: 12 }}>
              <button
                disabled={busy || ketikDay !== KONFIRMASI_DAY}
                onClick={() => aksiDay({ aksi: "baru", konfirmasi: ketikDay, tanggal: tanggalBaru })}
              >
                {busy ? "Membuat..." : "Buat day baru"}
              </button>
              <button
                className="secondary"
                disabled={busy}
                onClick={() => {
                  setDayMode(false);
                  setKetikDay("");
                }}
              >
                Batal
              </button>
            </div>
          </>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Status form</h2>
        <div className={`msg ${data.form.open ? "ok" : "warn"}`} style={{ marginTop: 0 }}>
          {data.form.open ? "TERBUKA" : "TERTUTUP"}: {data.form.message}
        </div>
        <div className="row">
          <button disabled={busy || sf === "buka"} onClick={() => simpan({ statusForm: "buka" }, "Form dibuka sekarang.")}>
            Buka sekarang
          </button>
          <button disabled={busy || sf === "tutup"} onClick={() => simpan({ statusForm: "tutup" }, "Form ditutup sekarang.")}>
            Tutup sekarang
          </button>
          <button
            className="secondary"
            disabled={busy || sf === "otomatis"}
            onClick={() => simpan({ statusForm: "otomatis" }, "Form kembali mengikuti jadwal.")}
          >
            Ikuti jadwal
          </button>
        </div>
        <p className="muted" style={{ marginBottom: 0, fontSize: ".9rem" }}>
          Mode sekarang: <b>{sf === "otomatis" ? "ikuti jadwal" : sf === "buka" ? "dibuka manual" : "ditutup manual"}</b>.
          Buka atau tutup manual berlaku sampai kamu klik &quot;Ikuti jadwal&quot;.
        </p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Jadwal {data.dayAda ? data.day : "day aktif"}</h2>
        <label htmlFor="tgl">Tanggal</label>
        <input id="tgl" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        <div className="row">
          <div>
            <label htmlFor="buka">Jam buka (WIB)</label>
            <input id="buka" type="time" value={jamBuka} onChange={(e) => setJamBuka(e.target.value)} />
          </div>
          <div>
            <label htmlFor="tutup">Jam tutup (WIB)</label>
            <input id="tutup" type="time" value={jamTutup} onChange={(e) => setJamTutup(e.target.value)} />
          </div>
        </div>
        <div style={{ marginTop: 14 }}>
          <button
            disabled={busy}
            onClick={() => simpan({ tanggalH1: tanggal, jamBuka, jamTutup }, "Jadwal disimpan.")}
          >
            Simpan jadwal
          </button>
        </div>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Alasan sesuai SOP</h2>
        <label htmlFor="alasan" style={{ marginTop: 0 }}>
          Satu alasan per baris
        </label>
        <textarea
          id="alasan"
          value={alasan}
          onChange={(e) => setAlasan(e.target.value)}
          placeholder={"Sakit\nUrusan keluarga\nBentrok kegiatan akademik"}
        />
        <div style={{ marginTop: 10 }}>
          <button
            disabled={busy}
            onClick={() => simpan({ alasanSop: alasan.split("\n") }, "Daftar alasan disimpan.")}
          >
            Simpan alasan
          </button>
        </div>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Ringkasan {data.dayAda ? data.day : ""}</h2>
        <dl className="info">
          <dt>Total peserta</dt>
          <dd>{data.total}</dd>
          <dt>Sudah konfirmasi</dt>
          <dd>{sudah}</dd>
          {Object.entries(data.jumlah).map(([k, v]) => (
            <FragmentRow key={k} k={k} v={v} />
          ))}
          <dt>File bukti</dt>
          <dd>{data.storageBukti ? data.bukti : "penyimpanan belum aktif"}</dd>
        </dl>
      </section>

      <section className="card" style={{ borderColor: "var(--err)" }}>
        <h2 style={{ marginTop: 0, color: "var(--err)" }}>Hapus data {data.dayAda ? data.day : ""}</h2>

        {hapusMode === "" && (
          <>
            <label htmlFor="nimh" style={{ marginTop: 0 }}>
              Hapus jawaban satu peserta
            </label>
            <div className="row">
              <input
                id="nimh"
                inputMode="numeric"
                maxLength={8}
                placeholder="NIM"
                value={nimHapus}
                onChange={(e) => setNimHapus(e.target.value.replace(/\D/g, ""))}
              />
              <button className="secondary" disabled={nimHapus.length !== 8} onClick={() => setHapusMode("nim")}>
                Hapus...
              </button>
            </div>
            <label>Hapus semua jawaban</label>
            <p className="muted" style={{ margin: "0 0 8px", fontSize: ".9rem" }}>
              Mengosongkan jawaban semua peserta di tab {data.day || "day aktif"} beserta file buktinya. Day lain, data
              peserta, dan riwayat di DAFTAR HADIR DAY tidak tersentuh.
            </p>
            <button className="secondary" style={{ color: "var(--err)" }} onClick={() => setHapusMode("semua")}>
              Hapus semua...
            </button>
          </>
        )}

        {hapusMode !== "" && (
          <>
            <div className="msg err" style={{ marginTop: 0 }}>
              {hapusMode === "semua"
                ? `Langkah 2 dari 2: ini menghapus jawaban ${sudah} peserta di ${data.day} beserta file buktinya. Tidak bisa dibatalkan.`
                : `Langkah 2 dari 2: jawaban dan file bukti NIM ${nimHapus} akan dihapus. Tidak bisa dibatalkan.`}
            </div>
            <label htmlFor="ketik">
              Ketik <b>{hapusMode === "semua" ? KONFIRMASI_SEMUA : nimHapus}</b> untuk konfirmasi
            </label>
            <input id="ketik" value={ketik} onChange={(e) => setKetik(e.target.value)} autoComplete="off" autoFocus />
            <div className="row" style={{ marginTop: 12 }}>
              <button
                style={{ background: "var(--err)" }}
                disabled={busy || !konfirmasiCocok}
                onClick={hapus}
              >
                {busy ? "Menghapus..." : "Hapus permanen"}
              </button>
              <button className="secondary" onClick={batalHapus} disabled={busy}>
                Batal
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function FragmentRow({ k, v }: { k: string; v: number }) {
  return (
    <>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </>
  );
}
