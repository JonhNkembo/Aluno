'use client';

import { pctColor } from '@/lib/utils';

export interface TrendPoint {
  date: string;
  label: string;
  pct: number;
  p: number;
  f: number;
  j: number;
}

const BAR_FILL = { 'bg-rose-500': '#f43f5e', 'bg-amber-500': '#f59e0b', 'bg-emerald-500': '#10b981' } as const;

/** Gráfico de barras: % de assiduidade por aula. Cada barra é clicável. */
export function TrendChart({
  points,
  selected,
  onSelect,
}: {
  points: TrendPoint[];
  selected?: string;
  onSelect?: (date: string) => void;
}) {
  const W = 600;
  const H = 110;
  const pad = 6;
  const n = points.length;
  if (n === 0) return null;
  const slot = (W - pad * 2) / n;
  const bw = Math.min(28, slot * 0.7);

  return (
    <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full h-auto" role="img" aria-label="Assiduidade por aula">
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line x1={pad} x2={W - pad} y1={H - (v / 100) * (H - 8)} y2={H - (v / 100) * (H - 8)} stroke="#e2e8f0" strokeDasharray="3 3" />
        </g>
      ))}
      {points.map((pt, i) => {
        const h = Math.max(3, (pt.pct / 100) * (H - 8));
        const x = pad + i * slot + (slot - bw) / 2;
        const fill = BAR_FILL[pctColor(pt.pct) as keyof typeof BAR_FILL];
        const isSel = selected === pt.date;
        return (
          <g
            key={pt.date}
            tabIndex={onSelect ? 0 : -1}
            role={onSelect ? 'button' : undefined}
            aria-label={`${pt.label}: ${pt.pct}% (P ${pt.p}, F ${pt.f}, J ${pt.j})`}
            className={onSelect ? 'cursor-pointer outline-none' : ''}
            onClick={() => onSelect?.(pt.date)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.(pt.date)}
          >
            <title>{`${pt.label} — ${pt.pct}% (P ${pt.p} · F ${pt.f} · J ${pt.j})`}</title>
            <rect x={x - 2} y={0} width={bw + 4} height={H} fill="transparent" />
            <rect
              x={x}
              y={H - h}
              width={bw}
              height={h}
              rx={4}
              fill={fill}
              opacity={selected && !isSel ? 0.45 : 1}
              stroke={isSel ? '#312e81' : 'none'}
              strokeWidth={2}
            />
            {(n <= 10 || i % Math.ceil(n / 8) === 0 || isSel) && (
              <text x={x + bw / 2} y={H + 12} textAnchor="middle" fontSize="10" fill="#64748b">
                {pt.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Donut P / J / F. */
export function Donut({ p, f, j, size = 96 }: { p: number; f: number; j: number; size?: number }) {
  const total = p + f + j;
  const segs = [
    { v: p, c: '#10b981' },
    { v: j, c: '#f59e0b' },
    { v: f, c: '#f43f5e' },
  ];
  let offset = 25; // começa às 12h
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label="Distribuição de presenças, justificadas e faltas">
      <circle cx="18" cy="18" r="15.9155" fill="none" stroke="#e2e8f0" strokeWidth="4" />
      {total > 0 &&
        segs.map((s, i) => {
          const len = (s.v / total) * 100;
          const el = (
            <circle
              key={i}
              cx="18" cy="18" r="15.9155" fill="none" stroke={s.c} strokeWidth="4"
              strokeDasharray={`${len} ${100 - len}`}
              strokeDashoffset={offset}
            />
          );
          offset -= len;
          return len > 0 ? el : null;
        })}
      <text x="18" y="20.5" textAnchor="middle" fontSize="7" fontWeight="800" fill="#0f172a">
        {total === 0 ? '—' : `${Math.round(((p + j) / total) * 100)}%`}
      </text>
    </svg>
  );
}
