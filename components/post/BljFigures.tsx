import React, { useState } from 'react';
import results from './results/mario.json';
import './BljFigures.css';

const BAND = results.escape.band; // zLow: 905, zHigh: 1059, depth: 154

/**
 * Single focused interactive figure for the Mario BLJ post:
 * Drag backward speed or starting position z0 to see why escaping a 154-unit warp band
 * sampled once per frame depends on phase as well as velocity (illustrating frame 214 vs. frame 570).
 */
export const BljPhysicsFigure: React.FC = () => {
  const [speed, setSpeed] = useState(176); // real frame 214 speed
  const [startZ, setStartZ] = useState(1172); // lands at ~996 inside [905, 1059]

  const W = 620;
  const padL = 24;
  const padR = 24;
  const plotW = W - padL - padR;
  const pZMax = 1420;
  const pZMin = 620;
  const px = (z: number) => padL + ((pZMax - z) / (pZMax - pZMin)) * plotW;

  const samples: { frame: number; z: number; hit: boolean }[] = [];
  let z = startZ;
  let warped = false;
  for (let f = 0; f < 9 && z >= pZMin; f++) {
    const hit = z >= BAND.zLow && z <= BAND.zHigh;
    samples.push({ frame: f, z, hit });
    if (hit) {
      warped = true;
      break;
    }
    z -= speed;
  }
  const cleared = !warped && samples.some(s => s.z < BAND.zLow);

  return (
    <div className="distill-widget blj-fig">
      <div className="distill-controls">
        <span className="distill-hint">Presets</span>
        <button
          type="button"
          aria-pressed={speed === 176 && Math.abs(startZ - 1172) <= 2}
          onClick={() => { setSpeed(176); setStartZ(1172); }}
        >
          Frame 214: −176 u/f (warped)
        </button>
        <button
          type="button"
          aria-pressed={speed === 176 && Math.abs(startZ - 1072) <= 2}
          onClick={() => { setSpeed(176); setStartZ(1072); }}
        >
          Same −176 u/f, shifted phase (clears)
        </button>
        <button
          type="button"
          aria-pressed={speed === 348}
          onClick={() => { setSpeed(348); setStartZ(1226); }}
        >
          Frame 570: −348 u/f
        </button>
      </div>

      <div className="blj-sliders">
        <div className="blj-slider">
          <label htmlFor="blj-speed">Backward speed |v|</label>
          <output htmlFor="blj-speed">−{speed} u/frame</output>
          <input
            id="blj-speed"
            type="range"
            min={80}
            max={380}
            step={2}
            value={speed}
            onChange={e => setSpeed(Number(e.target.value))}
          />
        </div>
        <div className="blj-slider">
          <label htmlFor="blj-start">Starting position z₀</label>
          <output htmlFor="blj-start">z = {startZ}</output>
          <input
            id="blj-start"
            type="range"
            min={1064}
            max={1360}
            step={2}
            value={startZ}
            onChange={e => setStartZ(Number(e.target.value))}
          />
        </div>
      </div>

      <svg viewBox={`0 0 ${W} 118`} className="blj-svg" role="img" aria-label="Per-frame position checks relative to the 154-unit warp trigger band">
        <rect
          x={px(BAND.zHigh)}
          y={20}
          width={px(BAND.zLow) - px(BAND.zHigh)}
          height={60}
          className="blj-band"
        />
        <text
          x={(px(BAND.zHigh) + px(BAND.zLow)) / 2}
          y={13}
          textAnchor="middle"
          className="blj-band-lbl"
        >
          warp band: {BAND.depth}u [{BAND.zLow}–{BAND.zHigh}]
        </text>

        <line x1={padL} y1={52} x2={W - padR} y2={52} className="blj-axis" />

        {samples.map((s, i) => {
          if (i === 0) return null;
          const prev = samples[i - 1];
          const midX = (px(prev.z) + px(s.z)) / 2;
          return (
            <path
              key={s.frame}
              d={`M ${px(prev.z)} 52 Q ${midX} 22 ${px(s.z)} 52`}
              fill="none"
              className={`blj-hop${s.hit ? ' hit' : ''}`}
            />
          );
        })}

        {samples.map(s => (
          <g key={s.frame}>
            <circle
              cx={px(s.z)}
              cy={52}
              r={s.hit ? 6 : 4.5}
              className={`blj-sample${s.hit ? ' hit' : s.z < BAND.zLow ? ' clear' : ''}`}
            />
            <text x={px(s.z)} y={72} textAnchor="middle" className="blj-tick">
              f+{s.frame}
            </text>
          </g>
        ))}

        {[1400, 1200, 1059, 905, 700].map(zv => (
          <text key={zv} x={px(zv)} y={104} textAnchor="middle" className="blj-tick">
            z={zv}
          </text>
        ))}
      </svg>

      <p className="distill-readout" aria-live="polite">
        {warped ? (
          <>
            <strong className="blj-bad">Warped back down the stairs.</strong>{' '}
            {speed > BAND.depth
              ? `Even at −${speed} u/frame (faster than the ${BAND.depth}-unit band), frame f+${samples[samples.length - 1].frame} lands at z = ${samples[samples.length - 1].z}, right inside the trigger.`
              : `Below ${BAND.depth} u/frame, Mario cannot step across the band in a single frame.`}
          </>
        ) : cleared ? (
          <>
            <strong className="blj-good">Cleared the band.</strong> Every per-frame floor check lands outside [{BAND.zLow}, {BAND.zHigh}], so the warp never triggers.
          </>
        ) : (
          <>Adjust speed or starting position to cross the band.</>
        )}
      </p>
    </div>
  );
};
