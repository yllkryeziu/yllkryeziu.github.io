import React, { useState } from 'react';
import { M6_DATA } from './m6Data';
import { usePlotWidth } from './Charts';
import './FerretFigures.css';

/* ---------- Figure 1: Minimal 3-file trigram lookup ---------- */

const FILES = [
  {
    id: 0,
    path: 'src/http/parse.c',
    text: 'int parse_request(conn *c) {\n  return read_body(c);\n}',
  },
  {
    id: 1,
    path: 'src/util/fields.c',
    text: 'void spread_fields(row *r) {\n  copy_file(r, 0);\n}',
  },
  {
    id: 2,
    path: 'src/util/io.c',
    text: 'long read_file(const char *p) {\n  return open_fd(p);\n}',
  },
];

function trigramsOf(text: string): Set<string> {
  const s = new Set<string>();
  for (const line of text.toLowerCase().split('\n')) {
    for (let i = 0; i + 3 <= line.length; i++) s.add(line.slice(i, i + 3));
  }
  return s;
}

const FILE_TRIS = FILES.map(f => trigramsOf(f.text));

const QUERY_CASES: {
  query: string;
  label: string;
  explain: string;
}[] = [
  {
    query: 'parse_request',
    label: 'parse_request',
    explain: 'Intersecting all 11 trigrams narrows the search straight to file 0—skipping files 1 and 2 without reading a byte of them.',
  },
  {
    query: 'read_file',
    label: 'read_file (false candidate)',
    explain: 'File 1 never contains "read_file", yet "spread_fields" and "copy_file" together supply every one of its 7 trigrams. The verifier catches and discards it.',
  },
  {
    query: 're',
    label: 're (too short for a trigram)',
    explain: 'A 2-character query has no trigram of its own, so Ferret takes the union of every indexed trigram containing "re"—still pruning chunks that never contain it.',
  },
];

const HighlightMatch: React.FC<{ text: string; query: string }> = ({ text, query }) => (
  <>
    {text.split('\n').map((line, li) => {
      const parts: React.ReactNode[] = [];
      const low = line.toLowerCase();
      let i = 0;
      let at: number;
      while (query && (at = low.indexOf(query, i)) !== -1) {
        parts.push(line.slice(i, at), <mark key={at}>{line.slice(at, at + query.length)}</mark>);
        i = at + query.length;
      }
      parts.push(line.slice(i));
      return <React.Fragment key={li}>{li > 0 && '\n'}{parts}</React.Fragment>;
    })}
  </>
);

export const TrigramFigure: React.FC = () => {
  const [idx, setIdx] = useState(1); // Open on the illuminating false-candidate case
  const c = QUERY_CASES[idx];
  const q = c.query;

  let chips: { tri: string; hits: number[] }[] = [];
  let candidates: boolean[];

  if (q.length >= 3) {
    const tris: string[] = [];
    for (let i = 0; i + 3 <= q.length; i++) {
      const t = q.slice(i, i + 3);
      if (!tris.includes(t)) tris.push(t);
    }
    chips = tris.map(tri => ({
      tri,
      hits: FILES.filter((_, fi) => FILE_TRIS[fi].has(tri)).map(f => f.id),
    }));
    candidates = FILES.map((_, fi) => tris.every(t => FILE_TRIS[fi].has(t)));
  } else {
    const matchingTris = new Set<string>();
    FILE_TRIS.forEach(set => set.forEach(t => { if (t.includes(q)) matchingTris.add(t); }));
    chips = [...matchingTris].sort().slice(0, 6).map(tri => ({
      tri,
      hits: FILES.filter((_, fi) => FILE_TRIS[fi].has(tri)).map(f => f.id),
    }));
    candidates = FILES.map((_, fi) => [...matchingTris].some(t => FILE_TRIS[fi].has(t)));
  }

  const verified = FILES.map((f, fi) => candidates[fi] && f.text.toLowerCase().includes(q));

  return (
    <div className="distill-widget ferret-fig">
      <div className="distill-controls">
        <span className="distill-hint">Query</span>
        {QUERY_CASES.map((item, i) => (
          <button key={item.query} type="button" className="mono" aria-pressed={i === idx} onClick={() => setIdx(i)}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="ft-trigrams">
        <span className="distill-hint">{q.length >= 3 ? 'Intersect posting lists:' : 'Union containing trigrams:'}</span>
        {chips.slice(0, 7).map(ch => (
          <span key={ch.tri} className="ft-chip">
            {ch.tri} → <b>[{ch.hits.join(', ')}]</b>
          </span>
        ))}
        {chips.length > 7 && <span className="distill-hint">+{chips.length - 7} more</span>}
      </div>

      <div className="ft-files">
        {FILES.map((f, fi) => {
          const isCand = candidates[fi];
          const isMatch = verified[fi];
          const cls = !isCand ? 'dim' : isMatch ? 'match' : 'false';
          return (
            <div key={f.id} className={`ft-file ${cls}`}>
              <div className="ft-file-head">
                <span>{f.id} · {f.path}</span>
                {!isCand
                  ? <span className="ft-badge skip">skipped</span>
                  : isMatch
                    ? <span className="ft-badge match">match</span>
                    : <span className="ft-badge false">false candidate</span>}
              </div>
              <pre><HighlightMatch text={f.text} query={isCand ? q : ''} /></pre>
            </div>
          );
        })}
      </div>

      <p className="distill-readout" aria-live="polite">{c.explain}</p>
    </div>
  );
};

/* ---------- Figure 2: Clean static regex -> trigram query diagram ---------- */

export const PlanFigure: React.FC = () => (
  <div className="ferret-fig ft-plan-rows" role="img" aria-label="How three regex structures compile into trigram AND/OR queries">
    <div className="ft-plan-row">
      <div className="ft-plan-pat">get.*Value</div>
      <div className="ft-plan-arrow">→</div>
      <div className="ft-plan-expr">
        <span className="ft-tri">get</span>
        <span className="ft-op">AND</span>
        <span className="ft-tri">val</span>
        <span className="ft-tri">alu</span>
        <span className="ft-tri">lue</span>
      </div>
      <div className="ft-plan-sub">
        Wildcards contribute nothing, but both anchored literals must appear somewhere in the chunk.
      </div>
    </div>

    <div className="ft-plan-row">
      <div className="ft-plan-pat">colou?r</div>
      <div className="ft-plan-arrow">→</div>
      <div className="ft-plan-expr">
        <span className="ft-tri">col</span>
        <span className="ft-tri">olo</span>
        <span className="ft-op">AND</span>
        <span className="ft-or-box">
          <span className="ft-tri">lor</span>
          <span className="ft-op or">OR</span>
          <span className="ft-tri">our</span>
        </span>
      </div>
      <div className="ft-plan-sub">
        Optional characters and alternations keep shared trigrams in an AND and branch on the differing endings.
      </div>
    </div>

    <div className="ft-plan-row">
      <div className="ft-plan-pat">handle_(read|write)</div>
      <div className="ft-plan-arrow">→</div>
      <div className="ft-plan-expr">
        <span className="ft-tri">han</span>
        <span className="ft-tri">…</span>
        <span className="ft-tri">le_</span>
        <span className="ft-op">AND</span>
        <span className="ft-or-box">
          <span className="ft-tri">e_r</span>
          <span className="ft-tri">_re</span>
          <span className="ft-tri">rea</span>
          <span className="ft-tri">ead</span>
          <span className="ft-op or">OR</span>
          <span className="ft-tri">e_w</span>
          <span className="ft-tri">_wr</span>
          <span className="ft-tri">wri</span>
          <span className="ft-tri">…</span>
        </span>
      </div>
      <div className="ft-plan-sub">
        Concatenating AST nodes pairs suffixes with prefixes to recover seam trigrams like <code>e_r</code> and <code>e_w</code>.
      </div>
    </div>

    <div className="ft-plan-row">
      <div className="ft-plan-pat">a.b &nbsp;/&nbsp; \w+</div>
      <div className="ft-plan-arrow">→</div>
      <div className="ft-plan-expr">
        <span className="distill-hint">no fixed 3-char run → every chunk is a candidate</span>
      </div>
    </div>
  </div>
);

/* ---------- Figure 3: Clean 1-click Top-K early stop (8 files) ---------- */

const K = 3;
const SCALE = 50000;
const TOPK_DOCS = [
  { path: 'src/http/router.c', prior: 30000, N: false, T: true, count: 2 },
  { path: 'src/http/parse_request.c', prior: 29000, N: true, T: true, count: 6 },
  { path: 'src/http/server.c', prior: 28000, N: false, T: true, count: 1 },
  { path: 'src/core/conn.c', prior: 26500, N: false, T: false, count: 1 },
  { path: 'src/http/parse_request.h', prior: 24000, N: true, T: true, count: 2 },
  { path: 'src/api/handlers.c', prior: 20000, N: false, T: true, count: 4 },
  { path: 'src/legacy/old_parse.c', prior: 17500, N: false, T: false, count: 2 },
  { path: 'src/misc/notes.c', prior: 11000, N: false, T: false, count: 1 },
];

const countBoost = (c: number) => Math.min(4096, 1024 * (1 + Math.floor(Math.log2(c))));
const docScore = (d: typeof TOPK_DOCS[number]) => d.prior + (d.N ? 8192 : 0) + (d.T ? 8192 : 0) + countBoost(d.count);
const docCeiling = (d: typeof TOPK_DOCS[number], mode: number) => {
  if (mode === 0) return 20480;
  if (mode === 1) return d.N ? 20480 : 12288;
  return (d.N ? 8192 : 0) + (d.T ? 8192 : 0) + 4096;
};

function solveTopK(mode: number) {
  const heap: { s: number; i: number }[] = [];
  const states: ('verified' | 'counted' | 'skipped')[] = new Array(TOPK_DOCS.length).fill('skipped');
  let stopAt = TOPK_DOCS.length;

  for (let i = 0; i < TOPK_DOCS.length; i++) {
    const worst = heap.length >= K ? Math.min(...heap.map(h => h.s)) : null;
    if (worst !== null) {
      const bestRemaining = Math.max(...TOPK_DOCS.slice(i).map(d => d.prior + docCeiling(d, mode)));
      if (bestRemaining < worst) {
        stopAt = i;
        break;
      }
      if (TOPK_DOCS[i].prior + docCeiling(TOPK_DOCS[i], mode) < worst) {
        states[i] = 'counted';
        continue;
      }
    }
    const s = docScore(TOPK_DOCS[i]);
    states[i] = 'verified';
    heap.push({ s, i });
    heap.sort((a, b) => b.s - a.s);
    if (heap.length > K) heap.pop();
  }

  return {
    states,
    stopAt,
    top: new Set(heap.map(h => h.i)),
    worst: Math.min(...heap.map(h => h.s)),
    verifiedCount: states.filter(s => s === 'verified').length,
    skippedCount: states.filter(s => s === 'skipped').length,
  };
}

const BOUND_MODES = ['Basic bound', '+ Name-aware', '+ Code-token'];

export const TopKFigure: React.FC = () => {
  const [mode, setMode] = useState(2);
  const run = solveTopK(mode);
  const pct = (v: number) => `${(100 * Math.min(v, SCALE) / SCALE).toFixed(1)}%`;

  return (
    <div className="distill-widget ferret-fig">
      <div className="distill-controls">
        <span className="distill-hint">Ceiling tightness</span>
        {BOUND_MODES.map((label, m) => (
          <button key={label} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
            {label}
          </button>
        ))}
      </div>

      <div className="ft-topk-rows">
        {TOPK_DOCS.map((d, i) => {
          const st = run.states[i];
          const isTop = run.top.has(i);
          const ceil = docCeiling(d, mode);
          return (
            <React.Fragment key={d.path}>
              {i === run.stopAt && (
                <div className="ft-stop-rule">
                  exact stop · remaining files cannot beat {run.worst.toLocaleString('en-US')}
                </div>
              )}
              <div className={`ft-topk-row${isTop ? ' top3' : ''}${st === 'skipped' ? ' skipped' : ''}`}>
                <div className="ft-topk-lbl" title={d.path}>{d.path}</div>
                <div className="ft-topk-track">
                  <div className="ft-prior" style={{ width: pct(d.prior) }} />
                  <div
                    className="ft-ceil"
                    style={{ left: pct(d.prior), width: `${(100 * Math.min(ceil, SCALE - d.prior) / SCALE).toFixed(1)}%` }}
                  />
                  {st === 'verified' && <div className="ft-dot" style={{ left: pct(docScore(d)) }} />}
                  <div className="ft-cut" style={{ left: pct(run.worst) }} />
                </div>
                <div className={`ft-st ${isTop ? 'top' : st === 'verified' ? 'ver' : st === 'counted' ? 'cnt' : 'skp'}`}>
                  {isTop ? 'top 3' : st === 'verified' ? 'verified' : st === 'counted' ? 'counted' : 'never read'}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      <div className="ft-legend">
        <span><i style={{ background: 'var(--series-mute)' }} />static prior</span>
        <span><i style={{ background: 'repeating-linear-gradient(135deg, color-mix(in srgb, var(--series-1) 35%, transparent) 0 3px, transparent 3px 6px)' }} />max possible boost</span>
        <span><i style={{ background: 'var(--series-3)', borderRadius: '50%', width: 9, height: 9 }} />top 3 winner</span>
        <span><i style={{ borderTop: '2px dashed var(--series-2)', height: 0 }} />3rd-place cutoff</span>
      </div>

      <p className="distill-readout" aria-live="polite">
        <strong>{BOUND_MODES[mode]}:</strong> verifies <strong>{run.verifiedCount}</strong> of {TOPK_DOCS.length} files
        and skips <strong>{run.skippedCount}</strong> completely—producing the exact same top 3 every time.
      </p>
    </div>
  );
};

/* ---------- Figure 4: Clean 1-glance SVG for shared blob-ID worktrees ---------- */

export const WorktreeFigure: React.FC = () => (
  <svg viewBox="0 0 640 218" role="img" aria-label="Three agent worktrees sharing one content-addressed blob index">
    <defs>
      <marker id="ft-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0L10 5L0 10z" fill="var(--color-text-muted)" />
      </marker>
      <marker id="ft-arr-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0L10 5L0 10z" fill="var(--series-2)" />
      </marker>
    </defs>

    {/* Worktree views on left */}
    <text x={10} y={14} fontFamily="var(--font-sans)" fontSize="10.5" fontWeight="650" fill="var(--color-text-muted)" letterSpacing="0.08em">
      WORKTREE VIEWS (PATH → BLOB ID)
    </text>

    {[
      { y: 26, title: 'Agent 1 (main)', parse: 'a1f', server: '3c9', edited: false },
      { y: 90, title: 'Agent 2 (edited parse.c)', parse: '9d4', server: '3c9', edited: true },
      { y: 154, title: 'Agent 3 (main)', parse: 'a1f', server: '3c9', edited: false },
    ].map(w => (
      <g key={w.title}>
        <rect
          x={10} y={w.y} width={226} height={54} rx="5"
          fill="var(--color-bg)"
          stroke={w.edited ? 'var(--series-2)' : 'var(--color-border)'}
          strokeWidth="1.2"
        />
        <text x={20} y={w.y + 18} fontFamily="var(--font-sans)" fontSize="11.5" fontWeight="600" fill="var(--color-text)">
          {w.title}
        </text>
        <text x={20} y={w.y + 34} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text-subtle)">
          parse.c → <tspan fill={w.edited ? 'var(--series-2)' : 'var(--series-1)'} fontWeight="600">{w.parse}</tspan>
        </text>
        <text x={20} y={w.y + 47} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text-subtle)">
          server.c → <tspan fill="var(--series-3)" fontWeight="600">{w.server}</tspan>
        </text>
      </g>
    ))}

    {/* Shared index on right */}
    <text x={350} y={14} fontFamily="var(--font-sans)" fontSize="10.5" fontWeight="650" fill="var(--color-text-muted)" letterSpacing="0.08em">
      ONE SHARED INDEX (KEYED BY BLOB ID)
    </text>

    {/* Disk segment */}
    <rect x={346} y={26} width={286} height={86} rx="6" fill="var(--color-bg)" stroke="var(--color-border)" strokeWidth="1.2" />
    <text x={360} y={45} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text-muted)">
      immutable disk segment (shared)
    </text>
    <rect x={360} y={56} width={126} height={24} rx="4" fill="color-mix(in srgb, var(--series-1) 16%, transparent)" stroke="var(--series-1)" />
    <text x={423} y={72} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text)">blob a1f · 2 refs</text>
    <rect x={494} y={56} width={126} height={24} rx="4" fill="color-mix(in srgb, var(--series-3) 16%, transparent)" stroke="var(--series-3)" />
    <text x={557} y={72} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text)">blob 3c9 · 3 refs</text>
    <text x={360} y={102} fontFamily="var(--font-sans)" fontSize="11" fill="var(--color-text-muted)">
      Equal bytes stored once across every checkout.
    </text>

    {/* Memtable */}
    <rect x={346} y={126} width={286} height={82} rx="6" fill="var(--color-bg)" stroke="var(--series-2)" strokeWidth="1.2" strokeDasharray="4 3" />
    <text x={360} y={145} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--series-2)">
      in-memory table (live edits)
    </text>
    <rect x={360} y={156} width={126} height={24} rx="4" fill="color-mix(in srgb, var(--series-2) 16%, transparent)" stroke="var(--series-2)" />
    <text x={423} y={172} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text)">blob 9d4 · 1 ref</text>
    <text x={360} y={198} fontFamily="var(--font-sans)" fontSize="11" fill="var(--color-text-muted)">
      1 edit appends 1 blob (~3 µs view update).
    </text>

    {/* Connecting arrows */}
    <path d="M 236 53 C 290 53, 298 68, 342 68" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.2" markerEnd="url(#ft-arr)" />
    <path d="M 236 181 C 294 181, 300 82, 342 78" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.2" markerEnd="url(#ft-arr)" />
    <path d="M 236 117 C 286 117, 296 168, 342 168" fill="none" stroke="var(--series-2)" strokeWidth="1.8" markerEnd="url(#ft-arr-acc)" />
  </svg>
);

/* ---------- Figure 5: Side-by-side read-your-writes cookie barrier ---------- */

export const BarrierFigure: React.FC = () => (
  <div className="ferret-fig ft-barrier-grid" role="img" aria-label="Comparison of search freshness without vs with the FSEvents cookie barrier">
    <div className="ft-tl-card bad">
      <div className="ft-tl-title">Without cookie → stale reply</div>
      <ol>
        <li><span className="ft-tl-t">0.0 ms</span><span>Agent renames <code>parse_req</code> in <code>parse.c</code>.</span></li>
        <li><span className="ft-tl-t">0.4 ms</span><span>Agent searches for remaining callers.</span></li>
        <li><span className="ft-tl-t">0.9 ms</span><span className="bad-txt">Index hasn’t heard from macOS yet—reports <code>parse.c</code> as still broken.</span></li>
        <li><span className="ft-tl-t">11.2 ms</span><span>FSEvents notice arrives too late.</span></li>
      </ol>
    </div>

    <div className="ft-tl-card good">
      <div className="ft-tl-title">With cookie → guaranteed fresh</div>
      <ol>
        <li><span className="ft-tl-t">0.0 ms</span><span>Agent renames <code>parse_req</code> in <code>parse.c</code>.</span></li>
        <li><span className="ft-tl-t">0.4 ms</span><span>Search writes a cookie file and waits.</span></li>
        <li><span className="ft-tl-t">11.2 ms</span><span><code>parse.c</code> notice arrives; new blob indexed.</span></li>
        <li><span className="ft-tl-t">11.6 ms</span><span>Cookie notice arrives—all prior edits are in.</span></li>
        <li><span className="ft-tl-t">12.1 ms</span><span className="good-txt">Search returns only real remaining callers.</span></li>
      </ol>
    </div>
  </div>
);

/* ---------- Figure 6: Output-format experiment (real CIs) ---------- */

interface CiRow { label: string; v: number; lo: number; hi: number; color?: string }

export const CiChart: React.FC<{
  title: string; sub: string; rows: CiRow[]; min: number; max: number; ticks: number[];
  tick: (v: number) => string; value: (v: number) => string; zero?: boolean; band?: { at: number; label: string };
}> = ({ title, sub, rows, min, max, ticks, tick, value, zero, band }) => {
  const { ref, width } = usePlotWidth();
  const left = 92;
  const right = 56;
  const top = band ? 22 : 8;
  const rowH = 32;
  const bottom = 26;
  const height = top + rows.length * rowH + bottom;
  const x = (v: number) => left + ((v - min) / (max - min)) * (width - left - right);
  return (
    <div className="chart">
      <div className="chart-title">{title}</div>
      <div className="chart-sub">{sub}</div>
      <div ref={ref} className="chart-plot">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
          {ticks.map(t => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={top - 4} y2={height - bottom + 4}
                stroke={zero && t === 0 ? 'var(--color-text-subtle)' : 'var(--series-grid)'} strokeWidth={zero && t === 0 ? 0.8 : 1} strokeDasharray={zero && t === 0 ? undefined : '2 3'} />
              <text className="chart-axis" x={x(t)} y={height - 8} textAnchor="middle">{tick(t)}</text>
            </g>
          ))}
          {band && (
            <g>
              <line x1={x(band.at)} x2={x(band.at)} y1={top - 4} y2={height - bottom + 4} stroke="var(--series-4)" strokeWidth="1.5" strokeDasharray="4 3" />
              <text className="chart-axis" x={x(band.at) + 5} y={12}>{band.label}</text>
            </g>
          )}
          {rows.map((r, i) => {
            const y = top + i * rowH + rowH / 2;
            const color = r.color ?? 'var(--series-1)';
            return (
              <g key={r.label}>
                <text className="chart-label" x={0} y={y + 4}>{r.label}</text>
                <line x1={x(r.lo)} x2={x(r.hi)} y1={y} y2={y} stroke={color} strokeWidth="2" strokeLinecap="round" />
                <circle cx={x(r.v)} cy={y} r="5" fill={color} stroke="var(--color-bg)" strokeWidth="1.5" />
                <text className="chart-value" x={width - right + 8} y={y + 4}>{value(r.v)}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

const signedPct = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;

export const ExperimentFigure: React.FC = () => (
  <div className="ferret-charts two">
    <CiChart
      title="Success by arm"
      sub="All files of the fix in top 5 answers (95% CI)"
      rows={[
        { label: 'A0 no tools', v: 45.0, lo: 36.4, hi: 53.3, color: 'var(--series-mute)' },
        { label: 'A1 raw', v: 66.4, lo: 58.3, hi: 74.2 },
        { label: 'A2 line', v: 67.8, lo: 60.0, hi: 75.6 },
        { label: 'A3 context', v: 67.8, lo: 60.0, hi: 75.6 },
        { label: 'A4 route', v: 67.5, lo: 59.7, hi: 75.3 },
      ]}
      min={30} max={80} ticks={[30, 40, 50, 60, 70, 80]}
      tick={t => `${t}%`} value={v => `${v.toFixed(1)}%`}
    />
    <CiChart
      title="Change in total tokens"
      sub="Each arm vs. previous (95% CI)"
      rows={[
        { label: 'A2 − A1', v: -0.4, lo: -6.6, hi: 6.6, color: 'var(--series-mute)' },
        { label: 'A3 − A2', v: 6.0, lo: -0.8, hi: 13.3, color: 'var(--series-mute)' },
        { label: 'A4 − A3', v: -8.4, lo: -14.2, hi: -2.1, color: 'var(--series-2)' },
      ]}
      min={-20} max={20} ticks={[-20, -10, 0, 10, 20]} zero
      band={{ at: -16, label: '−16% powered target' }}
      tick={t => `${t > 0 ? '+' : ''}${t}%`} value={signedPct}
    />
  </div>
);

/* ---------- Figure 7: Codex agents with and without Ferret ---------- */

interface RatioCi { v: number; lo: number; hi: number; dots: number[] }
interface TeamRow { setting: 'team' | 'solo'; label: string; n: number; search: RatioCi; wall: RatioCi; tokens: RatioCi }
const M6: TeamRow[] = M6_DATA as TeamRow[];

const RatioStrip: React.FC<{ title: string; sub: string; k: 'search' | 'wall'; min: number; max: number; ticks: number[] }> = ({
  title, sub, k, min, max, ticks,
}) => {
  const { ref, width } = usePlotWidth();
  const left = 92;
  const right = 50;
  const top = 8;
  const rowH = 30;
  const headH = 22;
  const bottom = 26;
  const lines: ({ head: string } | TeamRow)[] = [];
  for (const setting of ['team', 'solo'] as const) {
    const rows = M6.filter(r => r.setting === setting);
    if (rows.length) lines.push({ head: setting === 'team' ? 'Four agents at once' : 'One agent' }, ...rows);
  }
  let y = top;
  const ys = lines.map(l => { const at = y; y += 'head' in l ? headH : rowH; return at; });
  const height = y + bottom;
  const x = (v: number) => left + ((Math.log10(v) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))) * (width - left - right);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const fmtRatio = (v: number) => `${v < 0.1 ? v.toFixed(2) : v.toFixed(2).replace(/0$/, '')}×`;
  return (
    <div className="chart">
      <div className="chart-title">{title}</div>
      <div className="chart-sub">{sub}</div>
      <div ref={ref} className="chart-plot">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
          {ticks.map(t => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={top} y2={height - bottom + 4}
                stroke={t === 1 ? 'var(--color-text-subtle)' : 'var(--series-grid)'} strokeWidth={t === 1 ? 0.8 : 1} strokeDasharray={t === 1 ? undefined : '2 3'} />
              <text className="chart-axis" x={x(t)} y={height - 8} textAnchor="middle">{`${t}×`}</text>
            </g>
          ))}
          {lines.map((l, i) => {
            if ('head' in l) {
              return <text key={l.head} className="chart-axis" x={0} y={ys[i] + 15} style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>{l.head}</text>;
            }
            const c = l[k];
            const cy = ys[i] + rowH / 2;
            const all = l.label === 'All';
            return (
              <g key={`${l.setting}-${l.label}`}>
                <text className="chart-label" x={0} y={cy + 4} style={all ? { fontWeight: 600 } : undefined}>
                  {all ? `All, ${l.n} tasks` : `${l.label}, ${l.n}`}
                </text>
                {c.dots.map((d, j) => (
                  <circle key={j} cx={x(clamp(d))} cy={cy + ((j % 5) - 2) * 2.2} r="2.4" fill="var(--series-mute)" opacity="0.55" />
                ))}
                <line x1={x(clamp(c.lo))} x2={x(clamp(c.hi))} y1={cy} y2={cy} stroke="var(--series-1)" strokeWidth="2.5" strokeLinecap="round" />
                <circle cx={x(clamp(c.v))} cy={cy} r={all ? 5.5 : 4.5} fill="var(--series-1)" stroke="var(--color-bg)" strokeWidth="1.5">
                  <title>{`${fmtRatio(c.v)} (95% CI ${fmtRatio(c.lo)} to ${fmtRatio(c.hi)})`}</title>
                </circle>
                <text className="chart-value" x={width - right + 8} y={cy + 4}>{fmtRatio(c.v)}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const TeamFigure: React.FC = () => (
  <div>
    <div className="ferret-charts two">
      <RatioStrip title="Time spent waiting for search" sub="Ferret / ripgrep per task, log scale" k="search" min={0.004} max={4} ticks={[0.01, 0.1, 1]} />
      <RatioStrip title="Episode wall time" sub="Ferret / ripgrep per task, log scale" k="wall" min={0.25} max={4} ticks={[0.25, 0.5, 1, 2, 4]} />
    </div>
    <div className="chart-legend">
      <span><i style={{ background: 'var(--series-mute)' }} />one task</span>
      <span><i style={{ background: 'var(--series-1)' }} />geometric mean, 95% CI</span>
    </div>
  </div>
);

/* ---------- Figure 8: Clean static break-even curve (Linux & Chromium) ---------- */

export const BreakEvenFigure: React.FC = () => {
  const { ref, width } = usePlotWidth();
  const ws = [1, 2, 3, 4, 5, 6, 7, 8];
  const linux = ws.map(w => 30.0 / (w * (2.2 - 0.016)));
  const chromium = ws.map(w => 117.0 / (w * (10.0 - 0.01)));
  const maxQ = 16;
  const h = 215;
  const left = 44;
  const right = 68;
  const top = 16;
  const bottom = 36;
  const px = (w: number) => left + ((w - 1) / 7) * (width - left - right);
  const py = (v: number) => top + (1 - v / maxQ) * (h - top - bottom);

  return (
    <div className="chart">
      <div className="chart-title">Searches needed to pay back index build time</div>
      <div className="chart-sub">Sharing one index across W concurrent worktrees divides break-even by W</div>
      <div className="chart-legend">
        <span><i style={{ background: 'var(--series-1)' }} />Linux (30 s build · 2.2 s vs. 16 ms)</span>
        <span><i style={{ background: 'var(--series-2)' }} />Chromium (117 s build · ~10 s vs. ~10 ms)</span>
      </div>
      <div ref={ref} className="chart-plot">
        <svg viewBox={`0 0 ${width} ${h}`} role="img" aria-label="Break-even searches against worktrees sharing the index for Linux and Chromium">
          {[0, 4, 8, 12, 16].map(t => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={py(t)} y2={py(t)} stroke="var(--series-grid)" strokeDasharray="2 3" />
              <text className="chart-axis" x={left - 8} y={py(t) + 3.5} textAnchor="end">{t}</text>
            </g>
          ))}
          {ws.map(w => (
            <text key={w} className="chart-axis" x={px(w)} y={h - 16} textAnchor="middle">{w}</text>
          ))}
          <text className="chart-axis chart-axis-title" x={left + (width - left - right) / 2} y={h - 1} textAnchor="middle">
            worktrees sharing one index (W)
          </text>

          {/* ~10 searches per task reference band */}
          <line x1={left} x2={width - right} y1={py(10)} y2={py(10)} stroke="var(--series-4)" strokeWidth="1.5" strokeDasharray="4 3" />
          <text className="chart-axis" x={width - right + 6} y={py(10) + 3.5} style={{ fill: 'var(--series-4)' }}>~10 / task</text>

          <polyline points={linux.map((v, i) => `${px(ws[i])},${py(v)}`).join(' ')} fill="none" stroke="var(--series-1)" strokeWidth="2.2" />
          <polyline points={chromium.map((v, i) => `${px(ws[i])},${py(v)}`).join(' ')} fill="none" stroke="var(--series-2)" strokeWidth="2.2" />
          {ws.map((w, i) => (
            <g key={w}>
              <circle cx={px(w)} cy={py(linux[i])} r="3.5" fill="var(--series-1)" />
              <circle cx={px(w)} cy={py(chromium[i])} r="3.5" fill="var(--series-2)" />
            </g>
          ))}
          <text className="chart-value" x={px(8) + 8} y={py(linux[7]) + 4}>{linux[7].toFixed(1)}</text>
          <text className="chart-value" x={px(8) + 8} y={py(chromium[7]) + 13}>{chromium[7].toFixed(1)}</text>
        </svg>
      </div>
    </div>
  );
};
