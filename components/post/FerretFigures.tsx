import React, { useState } from 'react';
import { usePlotWidth } from './Charts';
import './FerretFigures.css';

/* ---------- Figure 1: Transparent ferret-rg routing & bypass ---------- */

export const RouterFigure: React.FC = () => (
  <div className="ferret-fig ft-router" role="img" aria-label="How ferret-rg routes between the shared ferretd daemon and real ripgrep">
    <div className="ft-router-entry">
      <span className="ft-router-cmd">rg &lt;args&gt;</span>
      <span className="ft-router-note">
        Symlinked to <code>ferret-rg</code> ahead of real <code>rg</code> on <code>PATH</code> via <code>eval &quot;$(ferret shim-dir)&quot;</code>
      </span>
    </div>

    <div className="ft-router-branches">
      <div className="ft-route-card fast">
        <div className="ft-route-head">
          <span className="ft-route-title">Serve from ferretd</span>
          <span className="ft-route-tag">5–11 ms on Linux 6.12</span>
        </div>
        <ul>
          <li>Target sits inside an indexed git repository or linked worktree.</li>
          <li>Standard flags: literals, regexes, <code>-i</code>, <code>-S</code>, <code>-F</code>, <code>-w</code>, <code>-l</code>, <code>-c</code>, <code>-C/-A/-B</code>, <code>-g</code>, <code>-t</code>, <code>-m</code>, <code>-e</code>.</li>
          <li>Streams <code>rg</code>-identical stdout, matches exit codes <code>0 / 1 / 2</code>, and cancels mid-stream on <code>SIGPIPE</code>.</li>
        </ul>
      </div>

      <div className="ft-route-card bypass">
        <div className="ft-route-head">
          <span className="ft-route-title">exec real rg directly</span>
          <span className="ft-route-tag">zero overhead fallback</span>
        </div>
        <ul>
          <li>Single file, leaf directory with at most 4 files, piped stdin, or non-git path.</li>
          <li>Unsupported flags such as <code>-P</code> (PCRE2), <code>-v</code>, <code>-o</code>, <code>--files</code>, or <code>--no-ignore</code>.</li>
          <li>Daemon not running yet: spawns background warmup and runs real <code>rg</code> immediately so cold calls never stall.</li>
        </ul>
      </div>
    </div>
  </div>
);

/* ---------- Figure 2: Minimal 3-file trigram lookup ---------- */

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
    explain: 'Intersecting all 11 trigrams narrows the search to file 0 without reading files 1 or 2.',
  },
  {
    query: 'read_file',
    label: 'read_file (false candidate)',
    explain: 'File 1 never contains "read_file", yet "spread_fields" and "copy_file" together supply every one of its 7 trigrams. The verifier checks the chunk and discards it.',
  },
  {
    query: 're',
    label: 're (too short for a trigram)',
    explain: 'A 2-character query has no trigram of its own, so Ferret unions every indexed trigram containing "re", still skipping chunks that never contain it.',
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
  const [idx, setIdx] = useState(1);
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

/* ---------- Figure 3: Static regex -> trigram query diagram ---------- */

export const PlanFigure: React.FC = () => (
  <div className="ferret-fig ft-plan-rows" role="img" aria-label="How four regex structures compile into trigram AND/OR queries">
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
        Wildcards contribute nothing, while both fixed literals must appear somewhere in the chunk.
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
        Shared trigrams factor out into an AND while differing endings stay inside the OR.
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
        Concatenating HIR nodes pairs left suffixes with right prefixes to recover seam trigrams like <code>e_r</code> and <code>e_w</code>.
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

/* ---------- Figure 4: Shared BlobId index & symbol store across worktrees ---------- */

export const WorktreeFigure: React.FC = () => (
  <svg viewBox="0 0 640 232" role="img" aria-label="Three linked git worktrees reading .git/index and sharing one content-addressed trigram and symbol store">
    <defs>
      <marker id="ft-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0L10 5L0 10z" fill="var(--color-text-muted)" />
      </marker>
      <marker id="ft-arr-acc" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0 0L10 5L0 10z" fill="var(--series-2)" />
      </marker>
    </defs>

    <text x={10} y={14} fontFamily="var(--font-sans)" fontSize="10.5" fontWeight="650" fill="var(--color-text-muted)" letterSpacing="0.08em">
      WORKTREE VIEWS (FROM .GIT/INDEX)
    </text>

    {[
      { y: 26, title: 'Agent 1 · wt1 (15.6 s cold)', parse: 'a1f', server: '3c9', edited: false },
      { y: 92, title: 'Agent 2 · wt2 edited (1.3 s)', parse: '9d4', server: '3c9', edited: true },
      { y: 158, title: 'Agent 3 · wt3 (2.7 s)', parse: 'a1f', server: '3c9', edited: false },
    ].map(w => (
      <g key={w.title}>
        <rect
          x={10} y={w.y} width={236} height={56} rx="5"
          fill="var(--color-bg)"
          stroke={w.edited ? 'var(--series-2)' : 'var(--color-border)'}
          strokeWidth="1.2"
        />
        <text x={20} y={w.y + 18} fontFamily="var(--font-sans)" fontSize="11.5" fontWeight="600" fill="var(--color-text)">
          {w.title}
        </text>
        <text x={20} y={w.y + 35} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text-subtle)">
          parse.rs → <tspan fill={w.edited ? 'var(--series-2)' : 'var(--series-1)'} fontWeight="600">{w.parse}</tspan>
        </text>
        <text x={20} y={w.y + 49} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text-subtle)">
          server.rs → <tspan fill="var(--series-3)" fontWeight="600">{w.server}</tspan>
        </text>
      </g>
    ))}

    <text x={346} y={14} fontFamily="var(--font-sans)" fontSize="10.5" fontWeight="650" fill="var(--color-text-muted)" letterSpacing="0.08em">
      ONE FERRETD PER REPO (KEYED BY BLOB ID)
    </text>

    <rect x={346} y={26} width={286} height={92} rx="6" fill="var(--color-bg)" stroke="var(--color-border)" strokeWidth="1.2" />
    <text x={360} y={45} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text-muted)">
      shared trigram + tree-sitter store
    </text>
    <rect x={360} y={56} width={126} height={24} rx="4" fill="color-mix(in srgb, var(--series-1) 16%, transparent)" stroke="var(--series-1)" />
    <text x={423} y={72} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text)">blob a1f · 2 refs</text>
    <rect x={494} y={56} width={126} height={24} rx="4" fill="color-mix(in srgb, var(--series-3) 16%, transparent)" stroke="var(--series-3)" />
    <text x={557} y={72} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text)">blob 3c9 · 3 refs</text>
    <text x={360} y={104} fontFamily="var(--font-sans)" fontSize="11" fill="var(--color-text-muted)">
      0 duplicate blobs across linked worktrees.
    </text>

    <rect x={346} y={132} width={286} height={82} rx="6" fill="var(--color-bg)" stroke="var(--series-2)" strokeWidth="1.2" strokeDasharray="4 3" />
    <text x={360} y={151} fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--series-2)">
      uncommitted edit (appended live)
    </text>
    <rect x={360} y={162} width={126} height={24} rx="4" fill="color-mix(in srgb, var(--series-2) 16%, transparent)" stroke="var(--series-2)" />
    <text x={423} y={178} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10.5" fill="var(--color-text)">blob 9d4 · 1 ref</text>
    <text x={360} y={202} fontFamily="var(--font-sans)" fontSize="11" fill="var(--color-text-muted)">
      Swaps one CoW view entry; readers stay lock-free.
    </text>

    <path d="M 246 54 C 294 54, 302 68, 342 68" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.2" markerEnd="url(#ft-arr)" />
    <path d="M 246 186 C 298 186, 304 82, 342 78" fill="none" stroke="var(--color-text-muted)" strokeWidth="1.2" markerEnd="url(#ft-arr)" />
    <path d="M 246 120 C 290 120, 300 174, 342 174" fill="none" stroke="var(--series-2)" strokeWidth="1.8" markerEnd="url(#ft-arr-acc)" />
  </svg>
);

/* ---------- Figure 5: Clean fast path vs incremental dirty refresh ---------- */

export const FreshnessFigure: React.FC = () => (
  <div className="ferret-fig ft-barrier-grid" role="img" aria-label="How ferretd handles clean queries lock-free and refreshes only modified paths on edits">
    <div className="ft-tl-card clean">
      <div className="ft-tl-title">Clean query path (lock-free)</div>
      <ol>
        <li><span className="ft-tl-t">step 1</span><span>Check one atomic dirty flag for the worktree.</span></li>
        <li><span className="ft-tl-t">step 2</span><span><code>stat</code> <code>HEAD</code> and <code>index</code> to catch branch switches or commits.</span></li>
        <li><span className="ft-tl-t">step 3</span><span className="good-txt">Grab an immutable <code>WorktreeSnapshot</code> in microseconds with no write lock.</span></li>
        <li><span className="ft-tl-t">step 4</span><span>Run trigram lookup and stream matches in parallel across readers.</span></li>
      </ol>
    </div>

    <div className="ft-tl-card dirty">
      <div className="ft-tl-title">After an edit (incremental refresh)</div>
      <ol>
        <li><span className="ft-tl-t">on edit</span><span>OS watcher or <code>ferret notify &lt;path&gt;</code> queues only touched paths.</span></li>
        <li><span className="ft-tl-t">drain</span><span>Next query drains the dirty set atomically before re-stating files.</span></li>
        <li><span className="ft-tl-t">index</span><span className="accent-txt">Re-hashes only dirty files and appends any new <code>BlobId</code>.</span></li>
        <li><span className="ft-tl-t">swap</span><span>Swaps the worktree’s view while concurrent readers finish safely.</span></li>
      </ol>
    </div>
  </div>
);

/* ---------- Figure 6: Real Linux 6.12 release benchmarks (Apple M3) ---------- */

interface BenchRow {
  label: string;
  shortLabel?: string;
  rg: number;
  ferret: number;
  speedup: string;
  rgWins?: boolean;
  group: 'solo' | 'team';
}

const BENCH_ROWS: BenchRow[] = [
  { group: 'solo', label: 'tcp_v4_do_rcv (14 hits)', shortLabel: 'tcp_v4_do_rcv', rg: 1448.3, ferret: 5.42, speedup: '267×' },
  { group: 'solo', label: 'ext4_.*_inode (1,019 hits)', shortLabel: 'ext4_.*_inode', rg: 1344.38, ferret: 8.2, speedup: '164×' },
  { group: 'solo', label: '-l mutex_lock\\( (5,653 files)', shortLabel: '-l mutex_lock', rg: 1251.74, ferret: 36.36, speedup: '34.4×' },
  { group: 'solo', label: 'return -ENOMEM (34,534 hits)', shortLabel: 'return -ENOMEM', rg: 1604.0, ferret: 168.42, speedup: '9.5×' },
  { group: 'solo', label: '-l -- -> (36,859 files)', shortLabel: '-l -- -> (2-char)', rg: 1475.97, ferret: 130.86, speedup: '11.3×' },
  { group: 'solo', label: 'folio_lock mm/ (scoped)', shortLabel: 'folio_lock mm/', rg: 6.94, ferret: 3.33, speedup: '2.1×' },
  { group: 'solo', label: 'mutex_lock | head -n 20', shortLabel: 'mutex_lock | head', rg: 6.44, ferret: 9.68, speedup: '0.67×', rgWins: true },
  { group: 'team', label: '4 distinct realistic queries', shortLabel: '4 distinct queries', rg: 6113.75, ferret: 9.83, speedup: '622×' },
  { group: 'team', label: '4× tcp_v4_do_rcv (rare)', shortLabel: '4× tcp_v4_do_rcv', rg: 8787.87, ferret: 23.01, speedup: '382×' },
  { group: 'team', label: '4× -l mutex_lock\\( (broad)', shortLabel: '4× -l mutex_lock', rg: 8769.38, ferret: 53.45, speedup: '164×' },
  { group: 'team', label: '4× mutex_lock\\( (~99k lines)', shortLabel: '4× mutex_lock', rg: 9256.85, ferret: 115.28, speedup: '80.3×' },
];

const REG_ROWS = [
  { label: 'Worktree #1 (cold)', shortLabel: 'wt #1 (cold)', sec: 15.61, note: '84,711 new blobs', shortNote: '84.7k new', primary: true },
  { label: 'Worktree #2 (shared)', shortLabel: 'wt #2', sec: 1.30, note: '0 new · 12.1× faster', shortNote: '12.1×', primary: false },
  { label: 'Worktree #3 (shared)', shortLabel: 'wt #3', sec: 2.73, note: '0 new · 5.7× faster', shortNote: '5.7×', primary: false },
  { label: 'Worktree #4 (shared)', shortLabel: 'wt #4', sec: 2.24, note: '0 new · 7.0× faster', shortNote: '7.0×', primary: false },
  { label: 'Warm restart (wt #1)', shortLabel: 'restart', sec: 2.42, note: '0 new · 548 MiB RSS', shortNote: '548 MiB', primary: false },
];

export const BenchFigure: React.FC = () => {
  const { ref, width } = usePlotWidth();
  const { ref: regRef, width: regWidth } = usePlotWidth();

  const narrow = width < 480;
  const left = narrow ? 124 : 186;
  const right = 58;
  const top = 12;
  const headH = 22;
  const rowH = 34;
  const bottom = 28;

  const lines: ({ head: string } | BenchRow)[] = [
    { head: 'Solo CLI on Linux 6.12 (7-iter median)' },
    ...BENCH_ROWS.filter(r => r.group === 'solo'),
    { head: '4 concurrent Linux 6.12 worktrees (7-round wall median)' },
    ...BENCH_ROWS.filter(r => r.group === 'team'),
  ];

  let y = top;
  const ys = lines.map(l => {
    const at = y;
    y += 'head' in l ? headH : rowH;
    return at;
  });
  const height = y + bottom;
  const minMs = 1;
  const maxMs = 12000;
  const x = (ms: number) => left + ((Math.log10(ms) - Math.log10(minMs)) / (Math.log10(maxMs) - Math.log10(minMs))) * (width - left - right);
  const ticks = [1, 3, 10, 30, 100, 300, 1000, 3000, 10000];

  const regNarrow = regWidth < 480;
  const regLeft = regNarrow ? 86 : 148;
  const regRight = regNarrow ? 110 : 186;
  const regRowH = 28;
  const regH = REG_ROWS.length * regRowH + 8;
  const regPlotW = Math.max(40, regWidth - regLeft - regRight);
  const regScale = (sec: number) => (sec / 16.5) * regPlotW;

  return (
    <div className="ft-bench-stack">
      <div className="chart">
        <div className="chart-title">Query latency on Linux 6.12 (85,319 files, log scale)</div>
        <div className="chart-sub">End-to-end CLI wall time in milliseconds, lower is faster (Apple M3, exact stdout parity verified)</div>
        <div className="chart-legend">
          <span><i style={{ background: 'var(--series-mute)' }} />ripgrep 15.2.0</span>
          <span><i style={{ background: 'var(--series-1)' }} />ferret-rg</span>
          <span><i style={{ background: 'var(--series-2)' }} />ripgrep faster (piped early exit)</span>
        </div>
        <div ref={ref} className="chart-plot">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Log-scale query latency on Linux 6.12 comparing ripgrep and ferret-rg solo and across 4 concurrent worktrees">
            {ticks.map(t => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={top} y2={height - bottom + 4} stroke="var(--series-grid)" strokeDasharray="2 3" />
                <text className="chart-axis" x={x(t)} y={height - 8} textAnchor="middle">{t >= 1000 ? `${t / 1000}s` : `${t}ms`}</text>
              </g>
            ))}
            {lines.map((l, i) => {
              if ('head' in l) {
                return (
                  <text key={l.head} className="chart-axis" x={0} y={ys[i] + 15} style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {l.head}
                  </text>
                );
              }
              const rowTop = ys[i] + 5;
              const barH = 10;
              return (
                <g key={l.label}>
                  <title>{`${l.label}: ripgrep ${l.rg.toFixed(2)} ms vs. ferret-rg ${l.ferret.toFixed(2)} ms (${l.speedup})`}</title>
                  <text className="chart-label" x={0} y={rowTop + 14}>{narrow && l.shortLabel ? l.shortLabel : l.label}</text>
                  <rect x={left} y={rowTop} width={Math.max(2, x(l.rg) - left)} height={barH} rx="1.5" fill="var(--series-mute)" />
                  <rect x={left} y={rowTop + barH + 2} width={Math.max(2, x(l.ferret) - left)} height={barH} rx="1.5" fill={l.rgWins ? 'var(--series-2)' : 'var(--series-1)'} />
                  <text
                    className={`chart-value${l.rgWins ? '' : ' on'}`}
                    style={l.rgWins ? { fill: 'var(--series-2)', fontWeight: 600 } : undefined}
                    x={width - right + 8}
                    y={rowTop + 15}
                  >
                    {l.speedup}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="chart">
        <div className="chart-title">Worktree registration on Linux 6.12 (85,262 text files per worktree)</div>
        <div className="chart-sub">Worktrees #2 to #4 read .git/index directly and reuse all 84,711 unique blobs (548 MiB steady-state RSS across all four)</div>
        <div ref={regRef} className="chart-plot">
          <svg viewBox={`0 0 ${regWidth} ${regH}`} role="img" aria-label="Registration time for four linked Linux 6.12 worktrees and warm restart">
            <line x1={regLeft} x2={regLeft} y1={2} y2={regH - 2} stroke="var(--color-text-subtle)" strokeWidth="0.8" />
            {REG_ROWS.map((r, i) => {
              const ry = i * regRowH + 5;
              const bw = Math.max(4, regScale(r.sec));
              return (
                <g key={r.label}>
                  <title>{`${r.label}: ${r.sec.toFixed(2)} s (${r.note})`}</title>
                  <text className="chart-label" x={regLeft - 10} y={ry + 13} textAnchor="end">
                    {regNarrow ? r.shortLabel : r.label}
                  </text>
                  <rect x={regLeft} y={ry} width={bw} height={18} rx="2" fill={r.primary ? 'var(--series-mute)' : 'var(--series-3)'} />
                  <text className={`chart-value${r.primary ? '' : ' on'}`} x={regLeft + bw + 8} y={ry + 13}>
                    {r.sec.toFixed(2)} s · {regNarrow ? r.shortNote : r.note}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
