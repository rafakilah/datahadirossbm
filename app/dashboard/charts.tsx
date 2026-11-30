"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/** Urutan tetap = urutan slot palet (lolos uji buta warna untuk pasangan bersebelahan). */
export const STATUS_VIZ = [
  { key: "Hadir penuh", color: "var(--s-hadir)" },
  { key: "Tidak hadir", color: "var(--s-tidak)" },
  { key: "Menyusul", color: "var(--s-susul)" },
  { key: "Meninggalkan lebih awal", color: "var(--s-tinggal)" },
  { key: "Belum konfirmasi", color: "var(--s-belum)" },
] as const;

type Counts = Record<string, number>;
type Tip = { x: number; y: number; title: string; rows: { color?: string; label: string; value: string }[] } | null;

const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : "0%");

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  const left = Math.min(tip.x + 14, (typeof window !== "undefined" ? window.innerWidth : 9999) - 270);
  return (
    <div className="viz-tip" style={{ left, top: tip.y + 14 }} role="status">
      <div className="t">{tip.title}</div>
      {tip.rows.map((r) => (
        <div className="r" key={r.label}>
          {r.color && <span className="legend-sw" style={{ width: 10, height: 10, borderRadius: 2, background: r.color }} />}
          <span style={{ flex: 1 }}>{r.label}</span>
          <b>{r.value}</b>
        </div>
      ))}
    </div>
  );
}

function rowsFor(c: Counts, total: number) {
  return STATUS_VIZ.filter((s) => c[s.key]).map((s) => ({
    color: s.color,
    label: s.key,
    value: `${c[s.key]} (${pct(c[s.key], total)})`,
  }));
}

/** Lebar elemen dalam px, supaya teks grafik tetap ukuran asli (tidak ikut mengecil di HP). */
function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Legenda bersama untuk semua grafik status: warna + nama + jumlah. */
export function StatusLegend({ counts, total }: { counts?: Counts; total?: number }) {
  return (
    <ul className="legend">
      {STATUS_VIZ.map((s) => (
        <li key={s.key}>
          <span className="sw" style={{ background: s.color }} />
          {s.key}
          {counts && (
            <span className="v">
              {counts[s.key] ?? 0} · {pct(counts[s.key] ?? 0, total ?? 0)}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Satu bar 100%: komposisi status dari semua peserta yang sedang dilihat. */
export function KomposisiBar({ counts, total }: { counts: Counts; total: number }) {
  const [tip, setTip] = useState<Tip>(null);
  const sudah = total - (counts["Belum konfirmasi"] ?? 0);
  return (
    <div className="chart-card">
      <h3>
        {sudah} dari {total} peserta sudah konfirmasi ({pct(sudah, total)})
      </h3>
      <p className="note">Komposisi status kehadiran</p>
      <div className="stack" onMouseLeave={() => setTip(null)}>
        {STATUS_VIZ.filter((s) => counts[s.key]).map((s) => (
          <div
            key={s.key}
            style={{ flexGrow: counts[s.key], flexBasis: 0, background: s.color }}
            onMouseMove={(e) =>
              setTip({ x: e.clientX, y: e.clientY, title: s.key, rows: [{ label: "Jumlah", value: `${counts[s.key]} (${pct(counts[s.key], total)})` }] })
            }
          />
        ))}
      </div>
      <StatusLegend counts={counts} total={total} />
      <Tooltip tip={tip} />
    </div>
  );
}

export type KelompokRow = { nama: string; total: number; c: Counts };

/** Bar bertumpuk per kelompok, skala jumlah anggota. Klik untuk memfilter. */
export function PerKelompokChart({ rows, onPick }: { rows: KelompokRow[]; onPick: (nama: string) => void }) {
  const [tip, setTip] = useState<Tip>(null);
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="chart-card">
      <h3>Per kelompok</h3>
      <p className="note">Panjang bar = jumlah anggota. Klik kelompok untuk melihat detailnya.</p>
      <div style={{ margin: "-6px 0 12px" }}>
        <StatusLegend />
      </div>
      <div className="kel-rows" onMouseLeave={() => setTip(null)}>
        {rows.map((r) => {
          const sudah = r.total - (r.c["Belum konfirmasi"] ?? 0);
          return (
            <Row
              key={r.nama}
              r={r}
              max={max}
              sudah={sudah}
              onPick={onPick}
              onTip={(e) =>
                setTip({ x: e.clientX, y: e.clientY, title: `${r.nama} · ${sudah}/${r.total} sudah`, rows: rowsFor(r.c, r.total) })
              }
            />
          );
        })}
      </div>
      <Tooltip tip={tip} />
    </div>
  );
}

function Row({
  r,
  max,
  sudah,
  onPick,
  onTip,
}: {
  r: KelompokRow;
  max: number;
  sudah: number;
  onPick: (n: string) => void;
  onTip: (e: React.MouseEvent) => void;
}) {
  return (
    <>
      <span className="lbl" onClick={() => onPick(r.nama)}>
        {r.nama.replace("Kelompok", "Kel")}
      </span>
      <div style={{ width: `${(r.total / max) * 100}%` }}>
        <div className="stack" onMouseMove={onTip} onClick={() => onPick(r.nama)}>
          {STATUS_VIZ.filter((s) => r.c[s.key]).map((s) => (
            <div key={s.key} style={{ flexGrow: r.c[s.key], flexBasis: 0, background: s.color }} />
          ))}
        </div>
      </div>
      <span className="num">
        {sudah}/{r.total}
      </span>
    </>
  );
}

/** Garis kumulatif: berapa peserta sudah konfirmasi seiring waktu (berdasarkan waktu jawaban terakhir). */
export function ProgressLine({ times, total }: { times: string[]; total: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const [tip, setTip] = useState<Tip>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [boxRef, W] = useWidth<HTMLDivElement>(560);
  const H = 210;
  const pad = { l: 40, r: 12, t: 10, b: 26 };

  const pts = useMemo(() => {
    const ms = times
      .map((t) => Date.parse(t.replace(" ", "T") + "+07:00"))
      .filter((n) => !Number.isNaN(n))
      .sort((a, b) => a - b);
    return ms.map((m, i) => ({ t: m, n: i + 1 }));
  }, [times]);

  if (pts.length === 0) {
    return (
      <div className="chart-card" ref={boxRef}>
        <h3>Progres konfirmasi</h3>
        <p className="note">Belum ada jawaban masuk.</p>
      </div>
    );
  }

  const t0 = pts[0].t;
  const t1 = Math.max(pts[pts.length - 1].t, t0 + 30 * 60 * 1000);
  const yMax = Math.max(total, 1);
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const y = (n: number) => pad.t + (1 - n / yMax) * (H - pad.t - pad.b);
  const jam = (t: number) =>
    new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(t);

  // garis bertangga: tiap jawaban menaikkan hitungan satu
  let d = `M${x(t0)},${y(0)}`;
  for (const p of pts) d += ` H${x(p.t)} V${y(p.n)}`;
  const last = pts[pts.length - 1];
  d += ` H${x(t1)}`;
  const area = `${d} V${y(0)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const nX = W < 420 ? 3 : 5;
  const xTicks = Array.from({ length: nX }, (_, i) => t0 + ((t1 - t0) * i) / (nX - 1));

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const box = svgRef.current!.getBoundingClientRect();
    const tx = t0 + ((e.clientX - box.left - pad.l) / (W - pad.l - pad.r)) * (t1 - t0);
    let idx = -1;
    for (let i = 0; i < pts.length && pts[i].t <= tx; i++) idx = i;
    if (idx < 0) {
      setHover(null);
      setTip(null);
      return;
    }
    setHover(idx);
    const p = pts[idx];
    setTip({ x: e.clientX, y: e.clientY, title: `Pukul ${jam(p.t)}`, rows: [{ label: "Sudah konfirmasi", value: `${p.n} (${pct(p.n, total)})` }] });
  }

  return (
    <div className="chart-card">
      <h3>Progres konfirmasi</h3>
      <p className="note">
        Persentase peserta yang sudah konfirmasi dari waktu ke waktu (WIB). Terakhir: {last.n} orang ({pct(last.n, total)})
        pada {jam(last.t)}.
      </p>
      <div ref={boxRef} style={{ width: "100%", overflow: "hidden" }}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        role="img"
        aria-label={`Progres konfirmasi: ${last.n} dari ${total} peserta`}
        onMouseMove={onMove}
        onMouseLeave={() => {
          setHover(null);
          setTip(null);
        }}
        style={{ display: "block", overflow: "visible" }}
      >
        {yTicks.map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(f * yMax)} y2={y(f * yMax)} stroke="var(--grid)" strokeWidth={1} />
            <text x={pad.l - 6} y={y(f * yMax) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">
              {Math.round(f * 100)}%
            </text>
          </g>
        ))}
        {xTicks.map((t, i) => (
          <text key={i} x={x(t)} y={H - 6} textAnchor={i === 0 ? "start" : i === nX - 1 ? "end" : "middle"} fontSize={11} fill="var(--muted)">
            {jam(t)}
          </text>
        ))}
        <path d={area} fill="var(--s-hadir)" opacity={0.12} />
        <path d={d} fill="none" stroke="var(--s-hadir)" strokeWidth={2} strokeLinejoin="round" />
        {hover !== null && (
          <>
            <line x1={x(pts[hover].t)} x2={x(pts[hover].t)} y1={pad.t} y2={y(0)} stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={x(pts[hover].t)} cy={y(pts[hover].n)} r={4.5} fill="var(--s-hadir)" stroke="var(--card)" strokeWidth={2} />
          </>
        )}
      </svg>
      </div>
      <Tooltip tip={tip} />
    </div>
  );
}
