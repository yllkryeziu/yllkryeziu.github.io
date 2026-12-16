import React, { useState } from 'react';
import results from './results/simdjson.json';
import './SimdFigures.css';

const TEXT = 'var(--color-text)';
const MUTED = 'var(--color-text-muted)';
const SUBTLE = 'var(--color-text-subtle)';
const BORDER = 'var(--color-border)';
const BG = 'var(--color-bg)';
const ACCENT = 'var(--series-2)';

const STRUCTURAL = new Set(['{', '}', '[', ']', ':', ',']);

const JSON_PRESETS = [
  { label: 'Simple object', text: '{"id":42,"make":"Ford"}' },
  { label: 'Colon inside string', text: '{"a":"x:y","b":[1,2]}' },
  { label: 'Escaped quote', text: '{"s":"hi \\"ok\\"","n":9}' },
];

/**
 * Interactive Stage-1 SIMD JSON bitmask explorer.
 * Genuinely useful interaction: edit JSON or click a tricky preset to watch prefix-XOR
 * mask out structural characters hiding inside quotes with zero per-byte branches.
 */
export const ClassificationFigure: React.FC = () => {
  const [raw, setRaw] = useState(JSON_PRESETS[1].text);
  const chars = raw.slice(0, 26).split('');

  const isQuote = chars.map((ch, i) => {
    if (ch !== '"') return false;
    let slashes = 0;
    for (let j = i - 1; j >= 0 && chars[j] === '\\'; j--) slashes++;
    return slashes % 2 === 0;
  });

  let inside = false;
  const inString = chars.map((_, i) => {
    if (isQuote[i]) inside = !inside;
    return inside && !isQuote[i];
  });

  const isRawStruct = chars.map(ch => STRUCTURAL.has(ch));
  const isStructural = chars.map((_, i) => isRawStruct[i] && !inString[i]);
  const offsets = isStructural
    .map((on, i) => (on ? { i, ch: chars[i] } : null))
    .filter((x): x is { i: number; ch: string } => x !== null);
  const ignoredCount = isRawStruct.filter((on, i) => on && inString[i]).length;

  return (
    <div className="distill-widget">
      <div className="distill-controls">
        <label htmlFor="simd-json-in" className="distill-hint">JSON</label>
        <input
          id="simd-json-in"
          type="text"
          value={raw}
          maxLength={26}
          spellCheck={false}
          autoComplete="off"
          style={{ width: '14rem', maxWidth: '100%' }}
          onChange={e => setRaw(e.target.value)}
        />
        {JSON_PRESETS.map(p => (
          <button
            key={p.label}
            type="button"
            aria-pressed={raw === p.text}
            onClick={() => setRaw(p.text)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="simd-lanes-wrap">
        <div className="simd-grid" role="img" aria-label="Live SIMD JSON bitmasks">
          <div className="simd-row">
            <span className="simd-row-lbl">input bytes</span>
            {chars.map((ch, i) => (
              <span key={i} className="simd-cell ch">{ch === ' ' ? '␣' : ch}</span>
            ))}
          </div>
          <div className="simd-row">
            <span className="simd-row-lbl">unescaped &quot;</span>
            {isQuote.map((on, i) => (
              <span key={i} className={`simd-cell${on ? ' on-quote' : ''}`}>{on ? '1' : '0'}</span>
            ))}
          </div>
          <div className="simd-row">
            <span className="simd-row-lbl">prefix-XOR str</span>
            {inString.map((on, i) => (
              <span key={i} className={`simd-cell${on ? ' on-str' : ''}`}>{on ? '1' : '0'}</span>
            ))}
          </div>
          <div className="simd-row">
            <span className="simd-row-lbl">raw structural</span>
            {isRawStruct.map((on, i) => (
              <span key={i} className={`simd-cell${on ? ' on-raw' : ''}`}>{on ? '1' : '0'}</span>
            ))}
          </div>
          <div className="simd-row">
            <span className="simd-row-lbl"><strong>index (raw &amp; ~str)</strong></span>
            {isStructural.map((on, i) => (
              <span key={i} className={`simd-cell${on ? ' on-idx' : ''}`}>{on ? '1' : '0'}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="simd-idx-strip">
        <span className="distill-hint">Stage-1 offsets ({offsets.length}):</span>
        {offsets.map(o => (
          <span key={o.i} className="simd-idx-pill">{o.i}:{o.ch}</span>
        ))}
      </div>

      <p className="distill-readout" aria-live="polite">
        All {chars.length} bytes are classified in parallel with <strong>0 per-byte branches</strong>.
        {ignoredCount > 0
          ? ` Prefix-XOR automatically masked out ${ignoredCount} structural character${ignoredCount === 1 ? '' : 's'} inside quotes.`
          : ' Try “Colon inside string” or “Escaped quote” to see prefix-XOR mask out interior punctuation.'}
      </p>
    </div>
  );
};

/* ---------- Figure 2: Clean static contrast of direct vs. copying JNI paths ---------- */

const Box: React.FC<{
  x: number; y: number; w: number; h: number;
  title: string; lines: string[];
  dashed?: boolean; tone?: 'plain' | 'accent' | 'warn';
}> = ({ x, y, w, h, title, lines, dashed, tone = 'plain' }) => {
  const stroke = tone === 'accent' ? 'var(--series-3)' : tone === 'warn' ? ACCENT : BORDER;
  const fill = tone === 'accent'
    ? 'color-mix(in srgb, var(--series-3) 8%, var(--color-bg))'
    : tone === 'warn'
      ? 'color-mix(in srgb, var(--series-2) 7%, var(--color-bg))'
      : BG;
  return (
    <g>
      <rect
        x={x} y={y} width={w} height={h} rx="7"
        fill={fill} stroke={stroke} strokeWidth="1.4"
        strokeDasharray={dashed ? '5 4' : undefined}
      />
      <text x={x + 14} y={y + 25} fontFamily="var(--font-sans)" fontSize="13" fontWeight="650" fill={TEXT}>{title}</text>
      {lines.map((line, i) => (
        <text key={i} x={x + 14} y={y + 44 + i * 15} fontFamily="var(--font-mono)" fontSize="10.5" fill={MUTED}>{line}</text>
      ))}
    </g>
  );
};

export const MemoryFigure: React.FC = () => (
  <svg viewBox="0 0 640 246" role="img" aria-label="Direct off-heap zero-copy vs managed byte array copying across JNI">
    <defs>
      <marker id="sj-arr-ok" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill="var(--series-3)" />
      </marker>
      <marker id="sj-arr-cp" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0 0L10 5L0 10z" fill={ACCENT} />
      </marker>
    </defs>

    <g fontFamily="var(--font-sans)" fontSize="10.5" fontWeight="650" fill={MUTED} letterSpacing="0.08em" textAnchor="middle">
      <text x={95} y={14}>JVM HEAP</text>
      <text x={320} y={14}>OFF-HEAP / NATIVE</text>
      <text x={545} y={14}>SIMDJSON</text>
    </g>

    <Box x={10} y={28} w={170} h={80} title="DirectByteBuffer" lines={['address + capacity', 'tiny Java handle']} />
    <Box x={225} y={28} w={190} h={80} title="off-heap arena" lines={['GC never relocates it', 'UTF-8 + 64B padding']} tone="accent" dashed />
    <Box x={460} y={28} w={170} h={80} title="ondemand::parser" lines={['reads in place', '0 bytes copied']} tone="accent" />

    <line x1="182" y1="68" x2="220" y2="68" stroke="var(--series-3)" strokeWidth="1.5" strokeDasharray="4 3" markerEnd="url(#sj-arr-ok)" />
    <line x1="417" y1="68" x2="455" y2="68" stroke="var(--series-3)" strokeWidth="2" markerEnd="url(#sj-arr-ok)" />

    <Box x={10} y={136} w={170} h={80} title="byte[] on heap" lines={['GC may move objects', 'GetByteArrayElements']} tone="warn" />
    <Box x={225} y={136} w={190} h={80} title="JNI temporary copy" lines={['isCopy = true (16B–8MB)', 'full memcpy per call']} tone="warn" dashed />

    <line x1="182" y1="176" x2="220" y2="176" stroke={ACCENT} strokeWidth="1.8" markerEnd="url(#sj-arr-cp)" />
    <path d="M 417 176 Q 455 176 498 112" fill="none" stroke={ACCENT} strokeWidth="1.6" strokeDasharray="4 3" markerEnd="url(#sj-arr-cp)" />

    <text x={320} y={238} textAnchor="middle" fontFamily="var(--font-sans)" fontSize="11.5" fill={SUBTLE}>
      Top: zero-copy pointer handoff. Bottom: what you actually pay when passing a managed byte[].
    </text>
  </svg>
);

/* ---------- Figure 3: Clean static JNI crossing amortization comparison ---------- */

const CROSSING_NS = results.summary.D_jni_crossing.noop.noop.mean_nanos;
const BATCH_RECORDS = results.summary.D_jni_crossing.amortization.batch_records;
const PIPELINE_US = results.summary.D_jni_crossing.amortization.measured_full_pipeline_micros;

const AMORT_ROWS = [
  { label: '1 / batch (batch API)', crossings: 1, highlight: false },
  { label: '1 / record (4,096 calls)', crossings: BATCH_RECORDS, highlight: false },
  { label: '1 / field (32,768 calls)', crossings: BATCH_RECORDS * 8, highlight: true },
  { label: '1 / scalar (250k calls)', crossings: 250000, highlight: true },
];

export const AmortizationFigure: React.FC = () => {
  const fmtUs = (u: number) =>
    u < 1 ? `${(u * 1000).toFixed(0)} ns` : u < 1000 ? `${u.toFixed(0)} µs` : `${(u / 1000).toFixed(2)} ms`;

  return (
    <div className="distill-widget">
      <div className="chart-title" style={{ marginBottom: 4 }}>
        JNI boundary tax across a 4,096-record batch ({(PIPELINE_US / 1000).toFixed(2)} ms pipeline)
      </div>
      <div className="chart-sub" style={{ marginBottom: 14 }}>
        At {CROSSING_NS.toFixed(2)} ns per crossing, API granularity decides whether JNI is invisible or expensive
      </div>
      <div style={{ display: 'grid', gap: 11 }}>
        {AMORT_ROWS.map(row => {
          const overheadUs = (row.crossings * CROSSING_NS) / 1000;
          const sharePct = (overheadUs / (PIPELINE_US + overheadUs)) * 100;
          return (
            <div key={row.label}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                <strong style={{ color: 'var(--color-text)', fontWeight: row.highlight ? 600 : 500 }}>{row.label}</strong>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: row.highlight ? 'var(--series-2)' : 'var(--color-text-subtle)' }}>
                  {fmtUs(overheadUs)} ({sharePct < 0.01 ? `${sharePct.toFixed(4)}%` : `${sharePct.toFixed(1)}%`})
                </span>
              </div>
              <div className="simd-bar-stack" style={{ margin: 0, height: 12 }}>
                <div className="simd-bar-work" style={{ width: `${100 - sharePct}%` }} />
                <div className="simd-bar-jni" style={{ width: `${Math.max(sharePct, 0.4)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="simd-bar-legend" style={{ marginTop: 12 }}>
        <span><i style={{ background: 'var(--series-1)' }} />Actual pipeline work</span>
        <span><i style={{ background: 'var(--series-2)' }} />JNI crossing overhead</span>
      </div>
    </div>
  );
};
