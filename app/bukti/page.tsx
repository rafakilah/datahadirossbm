"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

const KEY = "dashboard-kode";

function Viewer() {
  const p = useSearchParams().get("p") ?? "";
  const [kode, setKode] = useState("");
  const [url, setUrl] = useState("");
  const [tipe, setTipe] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function load(k: string) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/bukti?p=${encodeURIComponent(p)}`, { headers: { "x-dashboard-kode": k } });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? "Gagal membuka bukti.");
      }
      const blob = await res.blob();
      setTipe(blob.type);
      setUrl(URL.createObjectURL(blob));
      try {
        sessionStorage.setItem(KEY, k);
      } catch {}
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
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

  if (!p) return <div className="msg err">Alamat bukti tidak ada.</div>;

  if (!url) {
    return (
      <>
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
              Buka
            </button>
          </div>
        </form>
        {error && <div className="msg err">{error}</div>}
      </>
    );
  }

  const nama = p.split("/").pop() ?? "bukti";
  return (
    <>
      <p>
        <a href={url} download={nama}>
          Unduh file
        </a>
      </p>
      {tipe.startsWith("image/") && !tipe.includes("hei") ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Bukti" style={{ maxWidth: "100%", borderRadius: 8, border: "1px solid var(--line)" }} />
      ) : tipe === "application/pdf" ? (
        <iframe src={url} title="Bukti" style={{ width: "100%", height: "80vh", border: "1px solid var(--line)", borderRadius: 8 }} />
      ) : (
        <p className="muted">Pratinjau tidak tersedia untuk tipe file ini. Gunakan tombol unduh.</p>
      )}
    </>
  );
}

export default function BuktiPage() {
  return (
    <main className="wide">
      <h1>Bukti Ketidakhadiran</h1>
      <p className="sub">Khusus panitia dan mentor.</p>
      <Suspense>
        <Viewer />
      </Suspense>
    </main>
  );
}
