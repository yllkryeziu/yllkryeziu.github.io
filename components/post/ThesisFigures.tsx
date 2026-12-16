import React, { useState } from 'react';
import './ThesisFigures.css';

/* ---------- Figure 1: Minimal Self-Refinement Trace Toggle ---------- */

interface TraceStep {
  text: string;
  kind: 'core' | 'waste' | 'added';
}

const EXAMPLES: Record<'easy' | 'hard', {
  problem: string;
  originalTokens: number;
  rewrittenTokens: number;
  original: TraceStep[];
  rewritten: TraceStep[];
}> = {
  easy: {
    problem: 'Solve for positive integer n: 1 + 2 + … + n = 120.',
    originalTokens: 420,
    rewrittenTokens: 86,
    original: [
      { kind: 'core', text: 'The sum of the first n integers is n(n + 1) / 2 = 120, so n(n + 1) = 240.' },
      { kind: 'core', text: 'Since 15 × 16 = 240, n = 15.' },
      { kind: 'waste', text: 'Wait, let me double-check with the quadratic formula: n² + n − 240 = 0, Δ = 961, √961 = 31 → n = 15.' },
      { kind: 'waste', text: 'Let me also sum 1 + 2 + … + 15 by hand to be completely sure: 3, 6, 10, …, 120. Still 15.' },
    ],
    rewritten: [
      { kind: 'core', text: 'The sum of the first n integers is n(n + 1) / 2 = 120, so n(n + 1) = 240.' },
      { kind: 'core', text: 'Since 15 × 16 = 240 and n > 0, we have n = 15.' },
    ],
  },
  hard: {
    problem: 'Find all integers k such that n² + kn + 12 factors over ℤ with roots differing by at most 4.',
    originalTokens: 160,
    rewrittenTokens: 295,
    original: [
      { kind: 'core', text: 'Factor pairs of 12 are (1,12), (2,6), (3,4).' },
      { kind: 'waste', text: 'Differences ≤ 4: (2,6) and (3,4), so k ∈ {7, 8}.' },
    ],
    rewritten: [
      { kind: 'core', text: 'With roots r, s: rs = 12, k = −(r + s), and |r − s| ≤ 4.' },
      { kind: 'added', text: 'Positive pairs (2,6) and (3,4) give k = −8 and k = −7.' },
      { kind: 'added', text: 'Wait—negative factor pairs (−2,−6) and (−3,−4) also multiply to +12, giving k = 8 and k = 7.' },
      { kind: 'core', text: 'All valid integers: k ∈ {−8, −7, 7, 8}.' },
    ],
  },
};

export const SelfRefinementExplorer: React.FC = () => {
  const [kind, setKind] = useState<'easy' | 'hard'>('easy');
  const [view, setView] = useState<'original' | 'rewritten'>('original');
  const ex = EXAMPLES[kind];
  const steps = view === 'original' ? ex.original : ex.rewritten;
  const maxTok = Math.max(ex.originalTokens, ex.rewrittenTokens);

  return (
    <div className="distill-widget">
      <div className="distill-controls">
        <button type="button" aria-pressed={kind === 'easy'} onClick={() => setKind('easy')}>
          Easy (trim)
        </button>
        <button type="button" aria-pressed={kind === 'hard'} onClick={() => setKind('hard')}>
          Hard (deepen)
        </button>
        <span className="spacer" />
        <button type="button" aria-pressed={view === 'original'} onClick={() => setView('original')}>
          Original
        </button>
        <button type="button" aria-pressed={view === 'rewritten'} onClick={() => setView('rewritten')}>
          Rewritten
        </button>
      </div>

      <div className="th-trace-card">
        <div className="th-problem">
          <span>Problem</span>
          {ex.problem}
        </div>
        <div className="th-trace-body">
          {steps.map((s, i) => (
            <div key={`${kind}-${view}-${i}`} className={`th-step ${s.kind}`}>
              {s.text}
            </div>
          ))}
        </div>
        <div className="th-trace-bar-row">
          <span>Original</span>
          <div className="th-trace-track">
            <div className="th-trace-fill" style={{ width: `${(ex.originalTokens / maxTok) * 100}%` }} />
          </div>
          <span className="val">{ex.originalTokens} tok</span>
        </div>
        <div className="th-trace-bar-row" style={{ marginTop: 6 }}>
          <span>Rewritten</span>
          <div className="th-trace-track">
            <div
              className={`th-trace-fill ${ex.rewrittenTokens < ex.originalTokens ? 'rewritten' : 'expanded'}`}
              style={{ width: `${(ex.rewrittenTokens / maxTok) * 100}%` }}
            />
          </div>
          <span className="val">{ex.rewrittenTokens} tok</span>
        </div>
      </div>
    </div>
  );
};

/* ---------- Figure 2: Static Self-Refinement Benchmark Bars (Table 5.1) ---------- */

const REWRITE_BENCH = [
  { model: 'Qwen3-1.7B', orig: 7638, rew: 1405, accOrig: 53.3, accRew: 57.3, red: '−81.6%' },
  { model: 'Qwen3-4B', orig: 7355, rew: 1250, accOrig: 58.0, accRew: 63.3, red: '−83.0%' },
  { model: 'Qwen3-8B', orig: 7579, rew: 1421, accOrig: 60.0, accRew: 66.0, red: '−81.3%' },
  { model: 'Qwen3-14B', orig: 6233, rew: 1340, accOrig: 65.3, accRew: 66.3, red: '−78.5%' },
];

export const RewriteBenchmarkChart: React.FC = () => {
  const max = 7638;
  return (
    <div className="th-bench-rows">
      {REWRITE_BENCH.map(r => (
        <div key={r.model}>
          <div className="th-bench-head">
            <strong>{r.model}</strong>
            <span>
              {r.red} tokens · accuracy {r.accOrig.toFixed(1)}% →{' '}
              <strong>{r.accRew.toFixed(1)}%</strong> (+{(r.accRew - r.accOrig).toFixed(1)} pp)
            </span>
          </div>
          <div className="th-bench-bar-row">
            <span>Original</span>
            <div>
              <div className="th-bench-bar" style={{ width: `${(r.orig / max) * 100}%` }} />
            </div>
            <span className="th-bench-val">{r.orig.toLocaleString()}</span>
          </div>
          <div className="th-bench-bar-row">
            <span>Rewritten</span>
            <div>
              <div className="th-bench-bar rew" style={{ width: `${(r.rew / max) * 100}%` }} />
            </div>
            <span className="th-bench-val">{r.rew.toLocaleString()}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

/* ---------- Figure 3: Clean 1-glance static diagram of implicit on-policy distillation ---------- */

export const DistillLoopDiagram: React.FC = () => (
  <svg viewBox="0 0 660 272" className="th-svg" role="img" aria-label="On-policy self-distillation loop with implicit rewriting">
    <defs>
      <marker id="th-arr-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="var(--color-accent)" />
      </marker>
      <marker id="th-arr-mut" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="var(--color-text-muted)" />
      </marker>
    </defs>

    {/* 1. Static offline trace */}
    <rect x="210" y="10" width="240" height="54" rx="5" fill="var(--color-bg)" stroke="var(--color-border)" strokeWidth="1.4" strokeDasharray="5 4" />
    <text x="330" y="33" fill="var(--color-text)" fontSize="12.5" fontWeight="650" textAnchor="middle" fontFamily="var(--font-sans)">
      1 · Static trace t_static(x)
    </text>
    <text x="330" y="51" fill="var(--color-text-muted)" fontSize="10.5" textAnchor="middle" fontFamily="var(--font-mono)">
      precomputed once offline · frozen
    </text>
    <path d="M 450 38 Q 524 38 524 106" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.4" strokeDasharray="4 3" markerEnd="url(#th-arr-mut)" />

    {/* 2. Student */}
    <rect x="20" y="110" width="228" height="92" rx="6" fill="var(--color-bg)" stroke="var(--series-1)" strokeWidth="1.5" />
    <text x="134" y="136" fill="var(--color-text)" fontSize="14" fontWeight="700" textAnchor="middle" fontFamily="var(--font-sans)">
      Student π_θ
    </text>
    <text x="134" y="157" fill="var(--color-text-subtle)" fontSize="10.5" textAnchor="middle" fontFamily="var(--font-mono)">
      prompt: bare problem x
    </text>
    <text x="134" y="174" fill="var(--color-text-muted)" fontSize="10.5" textAnchor="middle" fontFamily="var(--font-mono)">
      2 · samples live y ~ π_θ(· | x)
    </text>
    <text x="134" y="191" fill="var(--series-1)" fontSize="10" textAnchor="middle" fontFamily="var(--font-mono)">
      weights updated each step
    </text>

    {/* 3. Teacher */}
    <rect x="412" y="110" width="228" height="92" rx="6" fill="var(--color-bg)" stroke="var(--color-border)" strokeWidth="1.5" />
    <text x="526" y="136" fill="var(--color-text)" fontSize="14" fontWeight="700" textAnchor="middle" fontFamily="var(--font-sans)">
      Teacher π_teach
    </text>
    <text x="526" y="157" fill="var(--color-text-subtle)" fontSize="10.5" textAnchor="middle" fontFamily="var(--font-mono)">
      same initial weights (frozen θ₀)
    </text>
    <text x="526" y="174" fill="var(--color-text-muted)" fontSize="10.5" textAnchor="middle" fontFamily="var(--font-mono)">
      prompt: x + t_static + rewrite
    </text>
    <text x="526" y="191" fill="var(--color-accent)" fontSize="10" textAnchor="middle" fontFamily="var(--font-mono)">
      never generates · scores y only
    </text>

    {/* Student -> Teacher */}
    <path d="M 248 134 C 308 106, 352 106, 408 134" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.6" markerEnd="url(#th-arr-mut)" />
    <text x="330" y="104" fill="var(--color-text-subtle)" fontSize="10.5" textAnchor="middle" fontFamily="var(--font-mono)">
      3 · score y in 1 forward pass
    </text>

    {/* Teacher -> Student */}
    <path d="M 412 180 C 352 212, 308 212, 252 180" fill="none" stroke="var(--color-accent)" strokeWidth="2.1" markerEnd="url(#th-arr-acc)" />
    <text x="330" y="224" fill="var(--color-accent)" fontSize="11" fontWeight="600" textAnchor="middle" fontFamily="var(--font-mono)">
      4 · reverse KL pulls π_θ → π_teach
    </text>

    <text x="330" y="258" fill="var(--color-text-muted)" fontSize="11.5" textAnchor="middle" fontFamily="var(--font-sans)">
      Dense token-level supervision on prefixes the student actually visits — no labels, no reward model.
    </text>
  </svg>
);

/* ---------- Figure 4: Clean static Baseline -> Distilled shift panels (Tables 5.2 & 5.3) ---------- */

const DOWNSTREAM = {
  math500: {
    name: 'MATH500 (easier)',
    yMin: 80,
    yMax: 100,
    xMax: 6000,
    rows: [
      { size: '1.7B', baseTok: 5467, distTok: 3087, baseAcc: 90.9, distAcc: 85.3 },
      { size: '4B', baseTok: 5048, distTok: 2717, baseAcc: 95.5, distAcc: 92.8 },
      { size: '8B', baseTok: 5297, distTok: 2881, baseAcc: 96.1, distAcc: 94.2 },
      { size: '14B', baseTok: 4732, distTok: 3099, baseAcc: 96.2, distAcc: 95.3 },
    ],
  },
  aime2025: {
    name: 'AIME2025 (harder)',
    yMin: 15,
    yMax: 65,
    xMax: 14500,
    rows: [
      { size: '1.7B', baseTok: 13193, distTok: 7449, baseAcc: 35.8, distAcc: 22.3 },
      { size: '4B', baseTok: 13061, distTok: 8859, baseAcc: 52.4, distAcc: 40.4 },
      { size: '8B', baseTok: 13328, distTok: 9088, baseAcc: 54.2, distAcc: 43.7 },
      { size: '14B', baseTok: 12572, distTok: 8996, baseAcc: 60.0, distAcc: 51.7 },
    ],
  },
};

const ShiftPanel: React.FC<{ data: typeof DOWNSTREAM.math500 }> = ({ data }) => {
  const W = 310;
  const H = 220;
  const padL = 38;
  const padR = 14;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const x = (v: number) => padL + (v / data.xMax) * plotW;
  const y = (v: number) => padT + plotH - ((v - data.yMin) / (data.yMax - data.yMin)) * plotH;
  const colors = ['var(--series-mute)', 'var(--series-4)', 'var(--series-1)', 'var(--series-3)'];

  return (
    <div>
      <div className="chart-title" style={{ marginBottom: 3 }}>{data.name}</div>
      <div className="chart-sub" style={{ marginBottom: 10 }}>Hollow = baseline → filled = distilled</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="th-shift-svg" role="img" aria-label={`Baseline to distilled shift on ${data.name}`}>
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="var(--color-text-subtle)" strokeWidth="0.8" />
        <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="var(--color-text-subtle)" strokeWidth="0.8" />
        {[data.yMin, Math.round((data.yMin + data.yMax) / 2), data.yMax].map(t => (
          <g key={t}>
            <line x1={padL} y1={y(t)} x2={W - padR} y2={y(t)} stroke="var(--series-grid)" strokeDasharray="2 3" />
            <text x={padL - 6} y={y(t) + 3.5} textAnchor="end" className="chart-axis">{t}%</text>
          </g>
        ))}
        {[0, Math.round(data.xMax / 2), data.xMax].map(t => (
          <text key={t} x={x(t)} y={H - 16} textAnchor="middle" className="chart-axis">
            {t === 0 ? '0' : `${(t / 1000).toFixed(0)}k`}
          </text>
        ))}
        <text x={padL + plotW / 2} y={H - 2} textAnchor="middle" className="chart-axis">trace tokens</text>
        <text x={padL} y={12} className="chart-axis">Avg@4 accuracy</text>

        {data.rows.map((r, i) => (
          <g key={r.size}>
            <line x1={x(r.baseTok)} y1={y(r.baseAcc)} x2={x(r.distTok)} y2={y(r.distAcc)} stroke={colors[i]} strokeWidth="2.1" />
            <circle cx={x(r.baseTok)} cy={y(r.baseAcc)} r="4" fill="var(--color-bg)" stroke={colors[i]} strokeWidth="1.8">
              <title>{`Qwen3-${r.size} baseline: ${r.baseAcc}% (${r.baseTok.toLocaleString()} tok)`}</title>
            </circle>
            <circle cx={x(r.distTok)} cy={y(r.distAcc)} r="4.5" fill={colors[i]}>
              <title>{`Qwen3-${r.size} distilled: ${r.distAcc}% (${r.distTok.toLocaleString()} tok)`}</title>
            </circle>
            <text
              x={x(r.distTok) + (r.size === '14B' && data.name.includes('MATH') ? 0 : -8)}
              y={y(r.distAcc) + (r.size === '14B' && data.name.includes('MATH') ? -9 : r.size === '4B' && data.name.includes('MATH') ? 10 : r.size === '8B' && data.name.includes('AIME') ? -3 : r.size === '4B' && data.name.includes('AIME') ? 8 : 4)}
              textAnchor={r.size === '14B' && data.name.includes('MATH') ? 'middle' : 'end'}
              className="chart-axis"
              style={{ fill: 'var(--color-text)', fontWeight: r.size === '14B' ? 600 : 400 }}
            >
              {r.size}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

export const DistillationTradeoffFigure: React.FC = () => (
  <div className="th-shift-grid">
    <ShiftPanel data={DOWNSTREAM.math500} />
    <ShiftPanel data={DOWNSTREAM.aime2025} />
  </div>
);
