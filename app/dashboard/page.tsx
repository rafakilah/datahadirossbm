"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { KomposisiBar, PerKelompokChart, ProgressLine } from "./charts";

type Peserta = {
  kode: string;
  nim: string;
  nama: string;
  kelompok: string;
  status: string;
  alasan: string;
  rinci: string;
  jam: string;
  bukti: string;
  waktu: string;
};
type Kelompok = { nama: string; nomor: number; mentor: string[]; line: string; jumlah: number };
type Data = {
  day: string;
  dayAktif: string;
  days: string[];
  form: { open: boolean; message: string };
  peserta: Peserta[];
  kelompok: Kelompok[];
};

const STATUS = ["Hadir penuh", "Menyusul", "Meninggalkan lebih awal", "Tidak hadir", "Belum konfirmasi"];
const statusOf = (p: Peserta) => (STATUS.includes(p.status) ? p.status : "Belum konfirmasi");
const KEY = "dashboard-kode";

export default function DashboardPage() {
  const [kode, setKode] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [updated, setUpdated] = useState("");
  const [pilihDay, setPilihDay] = useState("");

  const load = useCallback(async (k: string, day = "") => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/dashboard${day ? `?day=${encodeURIComponent(day)}` : ""}`, { headers: { "x-dashboard-kode": k } });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Terjadi kesalahan.");
      setData(json);
      setUpdated(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }));
      try {
        sessionStorage.setItem(KEY, k);
      } catch {}
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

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

  useEffect(() => {
    if (!data || !kode) return;
    const t = setInterval(() => load(kode, pilihDay), 60_000);
    return () => clearInterval(t);
  }, [data, kode, load, pilihDay]);

  const rows = useMemo(
    () => (data ? data.peserta.filter((p) => !filter || p.kelompok === filter) : []),
    [data, filter],
  );

  const total = useMemo(() => {
    const c: Record<string, number> = Object.fromEntries(STATUS.map((s) => [s, 0]));
    for (const p of rows) c[statusOf(p)]++;
    return c;
  }, [rows]);

  const perKelompok = useMemo(() => {
    if (!data) return [];
    return data.kelompok.map((k) => {
      const anggota = data.peserta.filter((p) => p.kelompok === k.nama);
      const c: Record<string, number> = Object.fromEntries(STATUS.map((s) => [s, 0]));
      for (const p of anggota) c[statusOf(p)]++;
      return { ...k, total: anggota.length, c };
    });
  }, [data]);

  const belum = rows.filter((p) => statusOf(p) === "Belum konfirmasi");
  const kelompokDipilih = data?.kelompok.find((k) => k.nama === filter);

  async function tandaiBelum() {
    if (!confirm("Isi \"Belum konfirmasi\" di sheet untuk semua peserta yang tidak mengisi?")) return;
    const res = await fetch("/api/tutup", { method: "POST", headers: { "x-dashboard-kode": kode } });
    const json = await res.json();
    if (!res.ok) setError(json.error ?? "Gagal.");
    else {
      alert(`${json.ditandai} peserta ditandai Belum konfirmasi.`);
      load(kode, pilihDay);
    }
  }

  function exportCsv() {
    const head = ["Kode OS", "NIM", "Nama", "Kelompok", "Status", "Alasan SOP", "Alasan rinci", "Jam", "Bukti"];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [head, ...rows.map((p) => [p.kode, p.nim, p.nama, p.kelompok, statusOf(p), p.alasan, p.rinci, p.jam, p.bukti ? `${location.origin}/bukti?p=${encodeURIComponent(p.bukti)}` : ""])]
      .map((r) => r.map(esc).join(","))
      .join("\n");
    const blob = new Blob(["﻿" + lines], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `kehadiran-os-sbm-${data!.day.replace(" ", "").toLowerCase()}${filter ? "-" + filter.replace(/\s+/g, "-").toLowerCase() : ""}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!data) {
    return (
      <main>
        <h1>Dashboard Kehadiran</h1>
        <p className="sub">Khusus panitia dan mentor OS SBM 2026.</p>
        <form
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            load(kode);
          }}
        >
          <label htmlFor="kode">Kode dashboard</label>
          <div className="row">
            <input id="kode" type="password" value={kode} onChange={(e) => setKode(e.target.value)} />
            <button type="submit" disabled={loading || !kode}>
              Masuk
            </button>
          </div>
        </form>
        {error && <div className="msg err">{error}</div>}
      </main>
    );
  }

  return (
    <main className="wide">
      <h1>Dashboard Kehadiran {data.day && `· ${data.day}`}</h1>
      <p className="sub">
        {data.day === data.dayAktif ? `${data.form.message} ` : "Day sebelumnya (arsip). "}Diperbarui {updated}, otomatis tiap 1 menit.
      </p>
      {error && <div className="msg err">{error}</div>}

      <div className="row" style={{ marginBottom: 16 }}>
        {data.days.length > 0 && (
          <div>
            <label htmlFor="day" style={{ marginTop: 0 }}>
              Day
            </label>
            <select
              id="day"
              value={data.day}
              onChange={(e) => {
                const d = e.target.value === data.dayAktif ? "" : e.target.value;
                setPilihDay(d);
                load(kode, d);
              }}
            >
              {data.days.map((d) => (
                <option key={d} value={d}>
                  {d}
                  {d === data.dayAktif ? " (aktif)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="filter" style={{ marginTop: 0 }}>
            Kelompok
          </label>
          <select id="filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Semua kelompok</option>
            {data.kelompok.map((k) => (
              <option key={k.nama} value={k.nama}>
                {k.nama}
              </option>
            ))}
          </select>
        </div>
        <button className="secondary" onClick={() => load(kode, pilihDay)} disabled={loading}>
          Muat ulang
        </button>
        <button className="secondary" onClick={exportCsv}>
          Export CSV
        </button>
        {!data.form.open && data.day === data.dayAktif && (
          <button className="secondary" onClick={tandaiBelum}>
            Tandai belum konfirmasi
          </button>
        )}
      </div>

      {kelompokDipilih && (
        <p className="muted">
          Mentor: {kelompokDipilih.mentor.join(", ") || "belum diisi"}
          {kelompokDipilih.line && (
            <>
              {" · "}
              <a href={kelompokDipilih.line} target="_blank" rel="noreferrer">
                Grup LINE
              </a>
            </>
          )}
        </p>
      )}

      <div className={filter ? "" : "charts-2"}>
        <KomposisiBar counts={total} total={rows.length} />
        <ProgressLine times={rows.filter((p) => p.status && p.waktu).map((p) => p.waktu)} total={rows.length} />
      </div>

      <h2>Belum mengisi ({belum.length})</h2>
      {belum.length === 0 ? (
        <p className="muted">Semua sudah mengisi.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kode OS</th>
                <th>NIM</th>
                <th>Nama</th>
                <th>Kelompok</th>
              </tr>
            </thead>
            <tbody>
              {belum.map((p) => (
                <tr key={p.nim}>
                  <td>{p.kode}</td>
                  <td>{p.nim}</td>
                  <td>{p.nama}</td>
                  <td>{p.kelompok || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!filter && (
        <>
          <h2>Per kelompok</h2>
          <PerKelompokChart rows={perKelompok} onPick={setFilter} />
          <details>
            <summary className="muted" style={{ cursor: "pointer", marginBottom: 8 }}>
              Lihat sebagai tabel
            </summary>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kelompok</th>
                  <th className="num">Total</th>
                  {STATUS.map((s) => (
                    <th className="num" key={s}>
                      {s}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {perKelompok.map((k) => (
                  <tr key={k.nama}>
                    <td>
                      <a href="#" onClick={(e) => (e.preventDefault(), setFilter(k.nama))}>
                        {k.nama}
                      </a>
                    </td>
                    <td className="num">{k.total}</td>
                    {STATUS.map((s) => (
                      <td className="num" key={s}>
                        {k.c[s]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </details>
        </>
      )}

      <h2>Sudah mengisi</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>Kelompok</th>
              <th>Status</th>
              <th>Alasan SOP</th>
              <th>Jam</th>
              <th>Bukti</th>
              <th>Alasan rinci</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((p) => statusOf(p) !== "Belum konfirmasi")
              .map((p) => (
                <tr key={p.nim}>
                  <td>{p.nama}</td>
                  <td>{p.kelompok || "-"}</td>
                  <td>{p.status}</td>
                  <td>{p.alasan}</td>
                  <td>{p.jam}</td>
                  <td>
                    {p.bukti ? (
                      <a href={`/bukti?p=${encodeURIComponent(p.bukti)}`} target="_blank" rel="noreferrer">
                        Lihat
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td style={{ whiteSpace: "normal", minWidth: 200 }}>{p.rinci}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
