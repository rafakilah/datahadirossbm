"use client";

import { useRef, useState } from "react";

type Jawaban = { status: string; alasan: string; rinci: string; jam: string };
type JawabanTersimpan = Jawaban & { adaBukti: boolean };
type Data = {
  day: string;
  peserta: { nim: string; kode: string; nama: string; kelompok: string; jawaban: JawabanTersimpan };
  form: { open: boolean; message: string };
  opsi: { status: string[]; alasan: string[] };
};

const BUTUH_JAM = ["Menyusul", "Meninggalkan lebih awal"];
const MAX_BYTES = 4 * 1024 * 1024;

/** Kecilkan foto (sisi terpanjang 1600 px, JPEG) supaya muat di batas upload. PDF dan HEIC dikirim apa adanya. */
async function siapkanFile(f: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size < 1.5 * 1024 * 1024) return f;
  try {
    const img = await createImageBitmap(f);
    const skala = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * skala);
    canvas.height = Math.round(img.height * skala);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    if (!blob) return f;
    return new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return f;
  }
}

export default function KonfirmasiPage() {
  const [nim, setNim] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Jawaban>({ status: "", alasan: "", rinci: "", jam: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sukses, setSukses] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const mengirim = useRef(false);

  async function cari(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSukses("");
    setData(null);
    setFile(null);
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
    // Kunci langsung (sinkron): ketukan kedua sebelum tombol sempat nonaktif tidak ikut terkirim.
    if (!data || mengirim.current) return;
    mengirim.current = true;
    setError("");
    setSukses("");
    setLoading(true);
    try {
      const fd = new FormData();
      fd.set("nim", data.peserta.nim);
      for (const [k, v] of Object.entries(form)) fd.set(k, v);
      if (file && form.status !== "Hadir penuh") {
        const siap = await siapkanFile(file);
        if (siap.size > MAX_BYTES) throw new Error("Ukuran bukti maksimal 4 MB. Coba foto ulang atau kecilkan PDF-nya.");
        fd.set("bukti", siap);
      }
      const res = await fetch("/api/konfirmasi", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({ error: "Gagal mengirim. Coba lagi." }));
      if (!res.ok) throw new Error(json.error ?? "Terjadi kesalahan.");
      setData({ ...data, peserta: { ...data.peserta, jawaban: { ...form, adaBukti: json.adaBukti } } });
      setFile(null);
      setSukses("Konfirmasi tersimpan. Kamu masih bisa mengubahnya selama form dibuka.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      mengirim.current = false;
      setLoading(false);
    }
  }

  const tersimpan = data?.peserta.jawaban;
  // Jawaban di layar sama dengan yang tersimpan: tombol kirim dimatikan supaya tidak dikirim ulang.
  const belumBerubah =
    !!tersimpan?.status &&
    !file &&
    tersimpan.status === form.status &&
    (tersimpan.alasan ?? "") === form.alasan &&
    (tersimpan.rinci ?? "") === form.rinci &&
    (tersimpan.jam ?? "") === form.jam;

  const bukanHadir = form.status !== "" && form.status !== "Hadir penuh";
  const butuhJam = BUTUH_JAM.includes(form.status);
  const buktiWajib = form.status === "Tidak hadir" && !data?.peserta.jawaban.adaBukti;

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
            placeholder="contoh: 19726120"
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
            {data.day && (
              <>
                <dt>Untuk</dt>
                <dd>{data.day}</dd>
              </>
            )}
          </dl>
          <p className="muted" style={{ marginBottom: 0 }}>
            Bukan kamu? Cek lagi NIM yang diketik.
          </p>

          {!data.form.open ? (
            <div className="msg warn">{data.form.message}</div>
          ) : (
            <form onSubmit={kirim}>
              {data.peserta.jawaban.status && (
                <div className="msg">Jawaban tersimpan: {data.peserta.jawaban.status}. Ubah isian di bawah lalu kirim kalau mau mengganti.</div>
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

                  <label htmlFor="bukti">
                    Bukti {buktiWajib ? "(wajib)" : "(opsional)"}
                  </label>
                  <p className="muted" style={{ margin: "0 0 6px", fontSize: ".9rem" }}>
                    Surat sakit, surat izin, atau dokumen lain. Foto atau PDF, maksimal 4 MB.
                    {data.peserta.jawaban.adaBukti && " Bukti sebelumnya sudah tersimpan; upload lagi hanya kalau mau mengganti."}
                  </p>
                  <input
                    id="bukti"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </>
              )}

              <div style={{ marginTop: 16 }}>
                <button type="submit" disabled={loading || belumBerubah || !form.status || (buktiWajib && !file)}>
                  {loading ? "Menyimpan..." : belumBerubah ? "Sudah tersimpan" : "Kirim konfirmasi"}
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
