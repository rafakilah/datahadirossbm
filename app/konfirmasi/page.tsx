"use client";

import { useState } from "react";

type Jawaban = { status: string; alasan: string; rinci: string; jam: string };
type Data = {
  peserta: { nim: string; kode: string; nama: string; kelompok: string; jawaban: Jawaban };
  form: { open: boolean; message: string };
  opsi: { status: string[]; alasan: string[] };
};

const BUTUH_JAM = ["Menyusul", "Meninggalkan lebih awal"];

export default function KonfirmasiPage() {
  const [nim, setNim] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Jawaban>({ status: "", alasan: "", rinci: "", jam: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sukses, setSukses] = useState("");

  async function cari(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSukses("");
    setData(null);
    setLoading(true);
    try {
      const res = await fetch("/api/peserta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nim }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Terjadi kesalahan.");
      setData(json);
      const j: Jawaban = json.peserta.jawaban;
      setForm({ status: json.opsi.status.includes(j.status) ? j.status : "", alasan: j.alasan, rinci: j.rinci, jam: j.jam });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function kirim(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    setError("");
    setSukses("");
    setLoading(true);
    try {
      const res = await fetch("/api/konfirmasi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nim: data.peserta.nim, ...form }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Terjadi kesalahan.");
      setSukses("Konfirmasi tersimpan. Kamu masih bisa mengubahnya selama form dibuka.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const bukanHadir = form.status !== "" && form.status !== "Hadir penuh";
  const butuhJam = BUTUH_JAM.includes(form.status);

  return (
    <main>
      <h1>Konfirmasi Kehadiran</h1>
      <p className="sub">OS SBM 2026. Isi pada H-1 dengan NIM kamu.</p>

      <form className="card" onSubmit={cari}>
        <label htmlFor="nim">NIM</label>
        <div className="row">
          <input
            id="nim"
            inputMode="numeric"
            autoComplete="off"
            maxLength={8}
            placeholder="contoh: 19726007"
            value={nim}
            onChange={(e) => setNim(e.target.value.replace(/\D/g, ""))}
          />
          <button type="submit" disabled={loading || nim.length !== 8}>
            Cari
          </button>
        </div>
      </form>

      {error && <div className="msg err">{error}</div>}

      {data && (
        <div className="card">
          <dl className="info">
            <dt>Nama</dt>
            <dd>{data.peserta.nama}</dd>
            <dt>Kode OS</dt>
            <dd>{data.peserta.kode}</dd>
            <dt>Kelompok</dt>
            <dd>{data.peserta.kelompok || "-"}</dd>
          </dl>
          <p className="muted" style={{ marginBottom: 0 }}>
            Bukan kamu? Cek lagi NIM yang diketik.
          </p>

          {!data.form.open ? (
            <div className="msg warn">{data.form.message}</div>
          ) : (
            <form onSubmit={kirim}>
              {data.peserta.jawaban.status && (
                <div className="msg">Jawaban tersimpan: {data.peserta.jawaban.status}. Kirim lagi untuk mengubah.</div>
              )}
              <label>Status kehadiran</label>
              <div className="radios">
                {data.opsi.status.map((s) => (
                  <label key={s}>
                    <input
                      type="radio"
                      name="status"
                      value={s}
                      checked={form.status === s}
                      onChange={() => setForm({ ...form, status: s })}
                    />
                    {s}
                  </label>
                ))}
              </div>

              {bukanHadir && (
                <>
                  <label htmlFor="alasan">Alasan sesuai SOP</label>
                  {data.opsi.alasan.length > 0 ? (
                    <select
                      id="alasan"
                      value={form.alasan}
                      onChange={(e) => setForm({ ...form, alasan: e.target.value })}
                    >
                      <option value="">Pilih alasan</option>
                      {data.opsi.alasan.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input id="alasan" value={form.alasan} onChange={(e) => setForm({ ...form, alasan: e.target.value })} />
                  )}

                  <label htmlFor="rinci">Alasan rinci</label>
                  <textarea id="rinci" value={form.rinci} onChange={(e) => setForm({ ...form, rinci: e.target.value })} />

                  {butuhJam && (
                    <>
                      <label htmlFor="jam">{form.status === "Menyusul" ? "Jam datang" : "Jam meninggalkan"}</label>
                      <input id="jam" type="time" value={form.jam} onChange={(e) => setForm({ ...form, jam: e.target.value })} />
                    </>
                  )}
                </>
              )}

              <div style={{ marginTop: 16 }}>
                <button type="submit" disabled={loading || !form.status}>
                  {loading ? "Menyimpan..." : "Kirim konfirmasi"}
                </button>
              </div>
              {sukses && <div className="msg ok">{sukses}</div>}
            </form>
          )}
        </div>
      )}
    </main>
  );
}
