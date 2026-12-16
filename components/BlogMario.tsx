import React from 'react';
import Article, { H2, H3, KeyStats, Note, Sidenote } from './post/Article';
import Figure from './post/Figure';
import SpeedEvolution from './post/SpeedEvolution';
import { BljPhysicsFigure } from './post/BljFigures';
import Table from './post/Table';
import Code from './post/Code';
import { M } from './post/Math';
import References, { makeCite } from './post/References';
import { LineChart, BarChart } from './post/Charts';
import { BLJ_REFS, BLJ_BIBTEX } from './post/refsBlj';
import { POST_BY_SLUG } from './post/posts';
import results from './post/results/mario.json';

const Cite = makeCite(BLJ_REFS);
const meta = POST_BY_SLUG.blj;

const TOC = [
  { id: 'crowd', label: 'Sixty-four untrained Marios' },
  { id: 'exploit', label: 'The bug in mario.c' },
  { id: 'experiment', label: 'Four rewards, 24 runs' },
  { id: 'rewards', label: 'Why height failed & speed worked' },
  { id: 'silence', label: 'Zero reward for 6.3M frames' },
  { id: 'mistakes', label: 'Three setup bugs' },
  { id: 'validation', label: 'Checking the physics' },
  { id: 'limits', label: 'What this proves—and doesn’t' },
];

interface PostProps {
  onBack: () => void;
  isDark?: boolean;
  toggleTheme?: () => void;
}

const millions = (steps: number | null) =>
  steps === null ? 'never' : `${(steps / 1e6).toFixed(2)}M`;
const num = (value: number) => value.toLocaleString('en-US');
const signed = (value: number, digits = 1) => value.toFixed(digits);
const ckpt = (steps: number) => {
  const m = steps / 1e6;
  return `${Math.abs(m - Math.round(m)) < 0.05 ? Math.round(m) : m.toFixed(1)}M`;
};

const RUNG_LABEL: Record<string, string> = {
  terminal: 'Landing only',
  speed: 'Speed',
  height: 'Height',
  height_speed: 'Height + speed',
};

const rungByName = (name: string) => results.rungs.find(rung => rung.name === name)!;
const seedsOf = (name: string) =>
  results.seeds.filter(seed => seed.rung === name).slice().sort((a, b) => {
    if (a.firstSuccess === null) return 1;
    if (b.firstSuccess === null) return -1;
    return a.firstSuccess - b.firstSuccess;
  });
const solvedIn = (name: string) => seedsOf(name).filter(seed => seed.firstSuccess !== null);
const fastestIn = (name: string) => {
  const solved = solvedIn(name);
  return solved.length ? Math.min(...solved.map(seed => seed.firstSuccess!)) : null;
};

const escape = results.escape;
const speed = results.speed;
const occupancy = results.occupancy;

const speedDiscovered = solvedIn('speed');
const earliest = Math.min(...speedDiscovered.map(seed => seed.firstSuccess!));
const latest = Math.max(...speedDiscovered.map(seed => seed.firstSuccess!));
const spread = latest / earliest;
const terminalSolver = results.seeds.find(
  seed => seed.rung === 'terminal' && seed.firstSuccess !== null,
)!;
const discovered = results.seeds.filter(seed => seed.firstSuccess !== null);
const heightSeeds = seedsOf('height');
const heightEpisodes = heightSeeds.reduce((sum, seed) => sum + seed.episodes, 0);
const heightWarps = heightSeeds.map(seed => seed.warps).filter(warps => warps > 0);
const heightWarpLo = Math.min(...heightWarps);
const heightWarpHi = Math.max(...heightWarps);

const atStep = (target: number) =>
  occupancy.checkpoints.reduce((best, row) =>
    Math.abs(row.steps - target) < Math.abs(best.steps - target) ? row : best);
const rising = atStep(6e6);
const relapse = atStep(6.3e6);
const breakthrough = atStep(7e6);

const X_TICKS = [0, 5e6, 10e6, 15e6, 20e6].map(v => ({ v, label: `${v / 1e6}M` }));

const OCCUPANCY_SERIES = [
  {
    label: 'ground pound',
    points: occupancy.checkpoints.map(row => ({ x: row.steps, y: row.groundPound.mean })),
  },
  {
    label: 'long jump',
    points: occupancy.checkpoints.map(row => ({ x: row.steps, y: row.longJump.mean })),
  },
];

const DISCOVERY_BARS = results.seeds
  .slice()
  .sort((a, b) => {
    const av = a.firstSuccess ?? Infinity;
    const bv = b.firstSuccess ?? Infinity;
    if (av !== bv) return av - bv;
    return a.rung.localeCompare(b.rung);
  })
  .map(seed => ({
    label: `${RUNG_LABEL[seed.rung]} · s${seed.seed}${seed.firstSuccess === null ? ' *' : ''}`,
    value: seed.firstSuccess ?? results.totals.maxTimesteps,
    display: seed.firstSuccess === null ? '≥20M *' : millions(seed.firstSuccess),
    subject: seed.firstSuccess !== null,
    note: seed.firstSuccess === null
      ? `No success by 20M timesteps; peak backward velocity ${signed(seed.bestPeak)}`
      : undefined,
  }));

const LAUNCH_CODE = `//! (BLJ's) This properly handles long jumps from getting forward speed with
//  too much velocity, but misses backwards longs allowing high negative speeds.
if ((m->forwardVel *= 1.5f) > 48.0f) {
    m->forwardVel = 48.0f;
}`;

const STICK_CODE = `gController.stickX = -64.0f * inputs->stickX;
gController.stickY = 64.0f * inputs->stickY;`;

const SWARM_STEPS = ['1M', '5M', '10M', '20M'];
const MEDIA = {
  untrained: 'untrained.mp4',
  escape: 'escape.mp4',
  episode: 'episode.mp4',
  swarm: (rung: string, label: string) => `swarm-${rung.replace(/_/g, '-')}-${label}.mp4`,
};

const swarmManifest = results.swarm as {
  solved: Record<string, number[]>;
  rungs: Record<string, { label: string; peakBackward: number }[]>;
};
const solvedAt = (rung: string): number[] => swarmManifest.solved[rung];
const swarmPeak = (rung: string): number =>
  Math.min(...swarmManifest.rungs[rung].map(row => row.peakBackward));

function useAvailable(src: string): boolean | null {
  const [ok, setOk] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    let live = true;
    fetch(src, { method: 'HEAD' })
      .then(response => {
        const type = response.headers.get('content-type') ?? '';
        if (live) setOk(response.ok && !type.startsWith('text/html'));
      })
      .catch(() => { if (live) setOk(false); });
    return () => { live = false; };
  }, [src]);
  return ok;
}

const Missing: React.FC<{ src: string }> = ({ src }) => (
  <div className="post-clip-missing">
    <span>{src} is not in this build (run <code>npm run media:fetch</code>)</span>
  </div>
);

const Clip: React.FC<{
  src: string;
  caption: React.ReactNode;
  n: number;
  loop?: boolean;
  wide?: boolean;
}> = ({ src, caption, n, loop, wide }) => {
  const path = `blj/${src}`;
  const available = useAvailable(path);
  return (
    <Figure n={n} plain caption={caption}>
      {available === false ? (
        <Missing src={path} />
      ) : (
        <video
          src={path}
          poster={loop ? undefined : `blj/${src.replace(/\.mp4$/, '.jpg')}`}
          controls
          muted={loop}
          loop={loop}
          autoPlay={loop}
          playsInline
          preload={loop ? 'auto' : 'none'}
          style={{ width: '100%', maxWidth: wide ? '100%' : '640px', margin: '0 auto' }}
        />
      )}
    </Figure>
  );
};

const SwarmPanel: React.FC<{ path: string; muted: boolean }> = ({ path, muted }) => {
  const available = useAvailable(path);
  const video = React.useRef<HTMLVideoElement>(null);
  const [near, setNear] = React.useState(false);
  React.useEffect(() => {
    const element = video.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setNear(true);
            void element.play().catch(() => {});
          } else {
            element.pause();
          }
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [available]);
  if (available === false) return <Missing src={path} />;
  return (
    <video
      ref={video}
      src={near ? path : undefined}
      muted={muted}
      loop
      autoPlay
      playsInline
      preload="none"
      style={{ width: '100%' }}
    />
  );
};

const SwarmRow: React.FC<{ n: number; rung: string; caption: React.ReactNode }> = ({ n, rung, caption }) => {
  const [audible, setAudible] = React.useState<string | null>(null);
  const counts = solvedAt(rung);
  return (
    <Figure n={n} plain caption={<>{caption}{' '}Counts include the 1.5-second warmup before each clip.</>}>
      <div className="post-swarm">
        {SWARM_STEPS.map((label, i) => {
          const path = `blj/${MEDIA.swarm(rung, label)}`;
          const on = audible === label;
          return (
            <div key={label}>
              <SwarmPanel path={path} muted={!on} />
              <span className="cell-label">
                <span className="step">{label}</span>
                {counts[i]} solved
                <button
                  type="button"
                  className="post-unmute"
                  onClick={() => setAudible(on ? null : label)}
                  aria-pressed={on}
                >
                  {on ? 'mute' : 'unmute'}
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </Figure>
  );
};

const warpLabel = (velocity: number) => {
  if (velocity >= 0) return 'Warped back while walking';
  if (Math.abs(velocity) > results.escapeSpeed) {
    return `Warped back at ${signed(velocity, 1)} — faster than the band is wide`;
  }
  return `Warped back at ${signed(velocity, 1)}`;
};

const CHAPTERS = [
  { frame: 0, label: 'Spawn' },
  ...escape.warps.map(warp => ({ frame: warp.frame, label: warpLabel(warp.velocity) })),
  { frame: escape.chain.start, label: 'The chain starts compounding' },
  { frame: escape.chain.escapeFrame ?? escape.chain.peakFrame, label: 'Clears the band' },
  { frame: escape.chain.peakFrame, label: `Peak · ${signed(escape.peak, 1)}` },
  { frame: escape.chain.landingFrame ?? escape.frames - 1, label: 'Top landing' },
];

const Hero: React.FC<{ n: number; caption: React.ReactNode }> = ({ n, caption }) => {
  const path = `blj/${MEDIA.episode}`;
  const available = useAvailable(path);
  const video = React.useRef<HTMLVideoElement>(null);
  const seek = (frame: number) => {
    const element = video.current;
    if (!element) return;
    element.currentTime = frame / results.media.frameRate;
    void element.play();
  };
  return (
    <Figure n={n} plain caption={caption}>
      {available === false ? (
        <Missing src={path} />
      ) : (
        <video
          ref={video}
          src={path}
          poster={`blj/${MEDIA.episode.replace(/\.mp4$/, '.jpg')}`}
          controls
          playsInline
          preload="none"
          style={{ width: '100%' }}
        />
      )}
      <ol className="post-chapters">
        {CHAPTERS.map(chapter => (
          <li key={`${chapter.frame}-${chapter.label}`}>
            <button type="button" onClick={() => seek(chapter.frame)}>
              <span className="at">{(chapter.frame / results.media.frameRate).toFixed(1)}s</span>
              <span>{chapter.label}</span>
              <span className="frame">frame {chapter.frame}</span>
            </button>
          </li>
        ))}
      </ol>
    </Figure>
  );
};

const TEXT = 'var(--color-text)';
const MUTED = 'var(--color-text-muted)';
const SUBTLE = 'var(--color-text-subtle)';
const BORDER = 'var(--color-border)';
const SOFT = 'var(--color-border-light)';
const COOL = 'var(--series-1)';
const WARM = 'var(--series-2)';

const Pipeline: React.FC = () => {
  const box = (x: number, y: number, w: number, h: number, stroke: string) => (
    <rect x={x} y={y} width={w} height={h} rx="4" fill={SOFT} stroke={stroke} strokeWidth="1.2" />
  );
  const label = (x: number, y: number, text: string, weight = '650', size = 11.5, fill = TEXT) => (
    <text x={x} y={y} fontFamily="var(--font-sans)" fontSize={size} fontWeight={weight} fill={fill}>
      {text}
    </text>
  );
  const mono = (x: number, y: number, text: string, fill = MUTED) => (
    <text x={x} y={y} fontFamily="var(--font-mono)" fontSize="10.5" fill={fill}>{text}</text>
  );
  return (
    <svg viewBox="0 0 640 282" role="img" aria-label="The training and rendering pipeline">
      <defs>
        <marker id="blj-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" fill={MUTED} />
        </marker>
      </defs>

      {label(0, 12, 'TRAINING', '650', 10.5, MUTED)}

      {box(0, 24, 176, 62, COOL)}
      {label(14, 46, 'PPO')}
      {mono(14, 62, `256×256 MLP, ${speed.envs} envs`)}
      {mono(14, 76, `${num(speed.loop)} steps/s in loop`)}

      {box(232, 24, 176, 62, BORDER)}
      {label(246, 46, 'libsm64')}
      {mono(246, 62, 'decompiled Mario physics')}
      {mono(246, 76, 'sm64_mario_tick / frame')}

      <line x1="176" y1="44" x2="226" y2="44" stroke={MUTED} strokeWidth="1.2" markerEnd="url(#blj-arrow)" />
      <text x={201} y={38} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill={SUBTLE}>1 of 36</text>
      <line x1="226" y1="68" x2="180" y2="68" stroke={MUTED} strokeWidth="1.2" markerEnd="url(#blj-arrow)" />
      <text x={203} y={82} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill={SUBTLE}>24 floats</text>

      {box(444, 24, 196, 62, BORDER)}
      {label(458, 46, 'the staircase')}
      {mono(458, 62, '1,923 triangles, 12 of them')}
      {mono(458, 76, 'SURFACE_INSTANT_WARP_1B')}
      <line x1="408" y1="55" x2="438" y2="55" stroke={MUTED} strokeWidth="1.2" markerEnd="url(#blj-arrow)" />

      <line x1="320" y1="86" x2="320" y2="128" stroke={MUTED} strokeWidth="1.2" markerEnd="url(#blj-arrow)" />
      <text x={330} y={112} fontFamily="var(--font-mono)" fontSize="9.5" fill={SUBTLE}>
        recorded state, per frame
      </text>

      {label(0, 148, 'RENDERING', '650', 10.5, MUTED)}

      {box(232, 160, 176, 62, WARM)}
      {label(246, 182, 'sm64-port')}
      {mono(246, 198, 'real renderer, handed')}
      {mono(246, 212, 'recorded state directly')}

      {box(0, 160, 176, 62, BORDER)}
      {label(14, 182, '64 Marios')}
      {mono(14, 198, 'one GlobalState each,')}
      {mono(14, 212, 'shared collision mesh')}
      <line x1="176" y1="191" x2="226" y2="191" stroke={MUTED} strokeWidth="1.2" markerEnd="url(#blj-arrow)" />

      {box(444, 160, 196, 62, BORDER)}
      {label(458, 182, 'frames and audio')}
      {mono(458, 198, "game's own mixer, one")}
      {mono(458, 212, 'tick for the whole crowd')}
      <line x1="408" y1="191" x2="438" y2="191" stroke={MUTED} strokeWidth="1.2" markerEnd="url(#blj-arrow)" />

      <text x={0} y={250} fontFamily="var(--font-sans)" fontSize="11" fill={SUBTLE}>
        Same 1996 C source reached two ways. Nothing re-simulates the policy: the renderer draws the exact state measured.
      </text>
    </svg>
  );
};

const BlogMario: React.FC<PostProps> = ({ onBack, isDark, toggleTheme }) => (
  <Article
    onBack={onBack}
    isDark={isDark}
    toggleTheme={toggleTheme}
    title={meta.title}
    dek={meta.dek}
    date={meta.date}
    readingTime={meta.readingTime}
    repo={meta.repo}
    toc={TOC}
  >
    <KeyStats
      items={[
        { label: 'Speed reward', value: '6 / 6', sub: 'every seed solved (0.58M–17.2M steps)' },
        { label: 'Height + speed', value: '3 / 6', sub: 'height shaping interfered with half the runs' },
        { label: 'Landing only', value: '1 / 6', sub: 'seed 2 found BLJ after 6.32M silent steps' },
        { label: 'Height reward', value: '0 / 6', sub: '39,960 episodes, every one timed out' },
      ]}
    />

    <H2 id="crowd">Sixty-four untrained Marios</H2>
    <p>
      Start with zero training. All sixty-four Marios below share one randomly initialized neural network. They
      slam into the steps ground-pounding, stumble into the occasional long jump, and get nowhere near the top
      landing. The cyan band halfway up marks the invisible warp trigger that makes Peach’s staircase endless
      below seventy stars.
    </p>

    <Clip
      n={1}
      src={MEDIA.untrained}
      loop
      wide
      caption="Sixty-four copies of the untrained landing-only policy (seed 2). The cyan band marks the trigger triangles that teleport Mario back down the stairs."
    />

    <p>
      Speedrunners break this staircase with the <strong>backwards long jump (BLJ)</strong>—one of gaming’s
      most famous physics bugs. I wanted to know how much help standard reinforcement learning needs to
      rediscover it. I trained <strong>24 PPO agents</strong> across four reward functions. Rewarding backward
      speed solved 6 of 6 seeds; rewarding height solved 0 of 6; and one seed discovered the exploit with no
      shaping reward at all—only a payoff for standing on the top landing.
    </p>

    <H2 id="exploit">The bug in mario.c</H2>
    <p>
      Walk up the endless staircase and you hit the cyan trigger band, which seamlessly shifts Mario backward
      down the steps forever. To bypass it without seventy stars, you have to travel backward faster than the
      trigger band is deep—skipping straight over it between two consecutive frames.
    </p>
    <p>
      That is only possible because of three lines in <em>Super Mario 64</em>’s long-jump code <Cite ids={[2]} />.
      Every long jump multiplies Mario’s velocity by 1.5 and clamps forward speed at 48. Backward movement is
      stored as a <em>negative</em> <code>forwardVel</code>, so the cap never fires:
    </p>

    <Code language="c" file="src/game/mario.c — set_mario_action_airborne, ACT_LONG_JUMP">
      {LAUNCH_CODE}
    </Code>

    <p>
      Chaining backwards long jumps lets velocity compound exponentially—provided you land and jump again before
      friction bleeds off the gain. Stairs solve that timing problem because each step rises up to meet Mario
      mid-jump, cutting air time to a single frame so you can release and re-press <code>A</code> every two
      frames.
      <Sidenote n={1}>
        Holding <code>A</code> does nothing—Mario only jumps on a rising edge. That detail turned out to be
        decisive when we tested action repeat later.
      </Sidenote>
    </p>
    <p>
      Even huge speed does not guarantee an escape. The trigger band is <strong>{escape.band.depth} units</strong>{' '}
      deep (<M>{`z \\in [${escape.band.zLow}, ${escape.band.zHigh}]`}</M>), and the engine checks the floor
      triangle under Mario once per frame. If a sampled frame lands inside the band—even at backward speed{' '}
      <M>-176</M>—Mario gets teleported straight back down. Drag <em>z₀</em> below to see how phase decides
      whether a fast jump clears or warps:
    </p>

    <Figure
      n={2}
      caption={`Discrete per-frame position checks over the real ${escape.band.depth}-unit trigger band. Nudge starting position z₀ at −176 u/frame to flip between warped (frame 214 of the hero run below) and escaped.`}
    >
      <BljPhysicsFigure />
    </Figure>

    <Hero
      n={3}
      caption={
        <>
          A trained policy reaching the top landing in {(escape.frames / results.media.frameRate).toFixed(1)}{' '}
          seconds after {escape.warpCount} warps. Click any chapter mark to jump straight to that frame—notice
          frame {escape.inPhase!.frame}, warped back at {signed(escape.inPhase!.velocity, 1)} despite moving
          faster than the band’s width.
        </>
      }
    />

    <H2 id="experiment">Four rewards, 24 runs</H2>
    <p>
      Every agent is a 256×256 MLP trained with PPO <Cite ids={[5, 6]} /> in a Gymnasium wrapper <Cite ids={[12]} />{' '}
      around <code>libsm64</code> <Cite ids={[3]} />, a shared library built directly from the 1996
      decompilation. Each run gets 20 million frames (one action per frame), observes 24 normalized state values
      (including the previous frame’s buttons so the network can see button edges), and picks from 36 discrete
      actions (9 stick positions × 4 <code>A</code>/<code>Z</code> combinations). Episodes end on the top
      landing or after 3,000 frames.
    </p>
    <p>
      All four reward variants pay <strong>1.0</strong> for reaching the top landing. Two optional shaping terms
      pay for setting a <em>new episode record</em> in either height climbed on foot or backward speed (up to the
      band’s {results.escapeSpeed}-unit width), each capped at <strong>0.25</strong> so no shaping bonus can ever
      outweigh finishing.
      <Sidenote n={2}>
        Paying only for <em>new records</em> stops the agent from farming the same height bonus over and over
        every time the endless staircase teleports it back down.
      </Sidenote>
    </p>

    <Table
      n={1}
      caption="Four rewards × six seeds, 20M frames each. Solved means reaching the top landing at least once; fastest discovery is the earliest first success among a reward’s six seeds."
      columns={[
        { key: 'name', label: 'Reward' },
        { key: 'terms', label: 'Shaping beyond landing (1.0)' },
        { key: 'ceiling', label: 'Shaping cap', numeric: true },
        { key: 'solved', label: 'Seeds solved', numeric: true },
        { key: 'fastest', label: 'Fastest discovery', numeric: true },
      ]}
      rows={['speed', 'height_speed', 'terminal', 'height'].map(name => {
        const rung = rungByName(name);
        const fastest = fastestIn(name);
        return {
          name: RUNG_LABEL[name],
          terms:
            name === 'terminal'
              ? 'none'
              : name === 'speed'
                ? 'record backward speed'
                : name === 'height'
                  ? 'record height on foot'
                  : 'both records',
          ceiling: name === 'terminal' ? '0' : name === 'height_speed' ? '0.25 + 0.25' : '0.25',
          solved: `${rung.solved} / ${rung.total}`,
          fastest: fastest === null ? '—' : millions(fastest),
          highlight: name === 'speed',
        };
      })}
    />

    <p>
      Physics are deterministic and training always spawns in the same spot; seeds vary only weight initialization
      and action sampling. The swarm videos below show 64 copies of one checkpoint sampling actions independently
      from slightly spread spawns—a visual window into what one policy learned, while the six independent runs
      per reward carry the comparison.
    </p>

    <H2 id="rewards">Why height failed &amp; speed worked</H2>
    <p>
      Only {discovered.length} of the 24 runs ever reached the top landing. Even inside the 6/6 speed condition,
      first discovery spanned {millions(earliest)} to {millions(latest)} timesteps—a{' '}
      <strong>{spread.toFixed(1)}×</strong> spread across seeds, showing how much a single mean curve would
      hide <Cite ids={[10]} />:
    </p>

    <Figure
      n={4}
      caption="First landing across all 24 runs. Grey bars marked * never escaped within 20M steps (endpoints mark the budget cutoff, not discovery times)."
    >
      <BarChart
        title="First success per run"
        sub="24 runs · 4 rewards × 6 seeds · * no success by 20M timesteps"
        unit="timesteps"
        data={DISCOVERY_BARS}
        labelWidth={154}
      />
    </Figure>

    <H3 id="helpful">Height taught Mario to climb—right into a trap</H3>
    <p>
      Rewarding height sounds obvious: the landing is up the stairs, so reward going up. The agents obeyed
      literally. Across all {num(heightEpisodes)} episodes of the six height-only runs, not a single episode ever
      finished. Five of the six policies learned to march straight into the trigger band and loop there
      forever—averaging {heightWarpLo.toFixed(0)}–{heightWarpHi.toFixed(0)} warps per episode—while the sixth
      never even reached the barrier.
    </p>

    <SwarmRow
      n={5}
      rung="height"
      caption={
        <>
          Height-shaped policy at 1M, 5M, 10M, and 20M frames (64 copies per panel). Zero escapes in any{' '}
          {results.swarm.seconds}-second capture; peak backward velocity across all four panels is just{' '}
          <M>{signed(swarmPeak('height'))}</M>.
        </>
      }
    />

    <p>
      Because height pays immediately for ordinary walking and pays nothing for crouching backward at the bottom
      of the stairs, it locks the policy into a local optimum facing the wrong way. Once the policy touches the
      band on its first climb, the height cap is exhausted—yet walking up still keeps it away from the awkward
      backward-jump choreography needed to escape.
    </p>

    <H3 id="mechanism">Backward speed paid for the right intermediate skill</H3>
    <p>
      Rewarding record backward speed flips the gradient: even two sloppy backward jumps earn a slice of the
      0.25 bonus long before Mario crosses the band. Scrub the checkpoint slider below to watch one speed-shaped
      policy learn the exploit from scratch—from aimless flailing to relentless 2-frame jump chains:
    </p>

    <SpeedEvolution />

    <p>
      Speed shaping alone solved <strong>6 of 6</strong> seeds. Adding the height bonus alongside it dropped
      solves to <strong>3 of 6</strong>—suggesting that the climbing gradient actively competes with learning
      the backward chain, though six seeds leave wide uncertainty on the exact gap.
      <Sidenote n={3}>
        I compare conditions by <em>landing events</em>, never raw episode return. Each reward adds different
        shaping bonuses, so height-only runs earn healthy returns while solving zero episodes, and a median
        would erase the lone landing-only breakthrough completely.
      </Sidenote>
    </p>

    <SwarmRow
      n={7}
      rung="height_speed"
      caption={
        <>
          A successful height + speed run ({solvedAt('height_speed').join(', ')} escapes across the four
          panels). Three of this condition’s six seeds reached the landing.
        </>
      }
    />

    <H2 id="silence">Zero reward for 6.3M frames</H2>
    <p>
      The biggest surprise was seed {terminalSolver.seed} of the <strong>landing-only</strong> condition. For the
      first <strong>{millions(terminalSolver.firstSuccess)}</strong> frames, every single training episode
      returned exactly <code>0.0</code>. Then, out of total silence, it stumbled onto the top landing—and once
      the reward signal flickered on, it mastered the BLJ cleanly:
    </p>

    <SwarmRow
      n={8}
      rung="terminal"
      caption={
        <>
          The lone successful landing-only run (seed {terminalSolver.seed}). Silent at 1M and 5M, then{' '}
          {solvedAt('terminal')[2]} escapes at 10M and {solvedAt('terminal')[3]} at 20M.
        </>
      }
    />

    <p>
      How does a PPO policy change across six million frames of zero task reward? Evaluating saved checkpoints
      reveals wild drift rather than steady progress: at {ckpt(rising.steps)} frames it was long-jumping on{' '}
      {rising.longJump.mean.toFixed(1)}% of frames with zero escapes; at {ckpt(relapse.steps)}—moments before
      discovery—it had relapsed to {relapse.groundPound.mean.toFixed(1)}% ground-pounding; by{' '}
      {ckpt(breakthrough.steps)}, evaluation rollouts logged {breakthrough.successes} escapes.
    </p>

    <Figure
      n={9}
      caption={`Action occupancy across ${occupancy.checkpoints.length} checkpoints of landing-only seed ${terminalSolver.seed} (${occupancy.rollouts} × ${num(occupancy.frames)} frames each). First training success occurred at ${millions(terminalSolver.firstSuccess)} steps.`}
    >
      <LineChart
        title="Policy drift before and after the first reward"
        sub={`landing-only seed ${terminalSolver.seed} · % of frames spent ground-pounding vs. long-jumping`}
        xLabel="timesteps"
        yLabel="% of frames"
        xTicks={X_TICKS}
        series={OCCUPANCY_SERIES}
        unit="%"
      />
    </Figure>

    <p>
      Even at zero reward, PPO keeps moving weights—driven by its entropy bonus, value-function noise, and
      bootstrapping at the 3,000-frame timeout. Without isolating those terms in ablations, this plot documents
      the drift rather than proving which term drove the lucky stumble. One success in six proves the exploit is{' '}
      <em>discoverable</em> unguided; five failures prove landing-only PPO is far from reliable.
    </p>

    <H2 id="mistakes">Three setup bugs</H2>
    <p>
      Before trusting the four-way comparison, I ran into three bugs that each made PPO look incapable of
      solving the staircase—until I checked the physics and the reward math:
    </p>

    <H3>1. Feeding stick values 64× too large</H3>
    <p>
      My first scripted sweep couldn’t sustain a single BLJ chain, making the timing look impossibly tight. The
      culprit was a unit mismatch: I was passing <M>{`\\pm 64`}</M> into <code>libsm64</code>, which expects{' '}
      <M>[-1, 1]</M> and multiplies by 64 internally <Cite ids={[3]} />:
    </p>
    <Code language="c" file="src/libsm64.c:241">{STICK_CODE}</Code>
    <p>
      I had tested neutral stick and an absurd magnitude of 4,096—capable of launching Mario straight out of
      bounds in one frame—skipping every valid input in between.
    </p>

    <H3>2. Paying 60× more for speed than for finishing</H3>
    <p>
      My first speed reward paid <code>0.01</code> per unit of record backward speed with no cap. Reaching
      velocity <M>-6000</M> earned ~60 reward versus <code>1.0</code> for reaching the landing—classic{' '}
      <em>CoastRunners</em> reward hacking <Cite ids={[8, 9]} />. Policies farmed giant chains without bothering
      to finish (2 of 3 preliminary seeds solved). Capping the speed bonus at <code>0.25</code> kept the landing
      worth 4× more than any shaping bonus and jumped solves to 6 of 6.
    </p>

    <H3>3. Repeating actions across frames</H3>
    <p>
      Because holding <code>A</code> does not trigger repeat jumps, holding each action for <M>k</M> frames
      forces at least <M>2k</M> frames between launches. In a scripted timing sweep, a 2-frame cycle hit{' '}
      <M>-715</M>, a 4-frame cycle stalled at <M>-31.6</M>, and a 6-frame cycle stalled at <M>-20.8</M>—drag
      wins whenever launches fall apart by more than a couple of frames. Nine training runs with action repeats
      of 2, 4, and 6 produced zero escapes, so the main benchmark gives the policy fresh input every frame.
    </p>

    <H2 id="validation">Checking the physics</H2>
    <p>
      Training runs headless in <code>libsm64</code>; videos are rendered afterward by a patched native{' '}
      <code>sm64-port</code> <Cite ids={[4]} /> that places Mario at each recorded state rather than
      re-simulating inputs.
    </p>

    <Figure
      n={10}
      caption={`Training and rendering architecture. On an ${speed.machine.cores}-core ${speed.machine.machine} machine, one environment steps at ${num(speed.single)} frames/s; ${speed.envs} environments plus PPO run at ${num(speed.loop)} timesteps/s.`}
    >
      <Pipeline />
    </Figure>

    <Note label="How faithful is libsm64 to real N64 physics?">
      <p>
        Against the longest castle-area-1 BLJ chain in TASVideos movie 2016M <Cite ids={[1]} /> (with
        camera-relative inputs aligned per frame), position and velocity match <strong>bit-for-bit in{' '}
        {results.validation.framesBitExact} of {results.validation.framesCompared} frames</strong>, hitting the
        exact same peak speed (<M>{results.validation.peakLibsm64.toFixed(1)}</M>). Because{' '}
        <code>libsm64</code> omits level doors and instant warps, the staircase’s warp trigger is implemented
        explicitly from the level’s collision mesh <Cite ids={[13]} />.
      </p>
    </Note>

    <Clip
      n={11}
      src={MEDIA.escape}
      wide
      caption={
        <>
          Slow-motion check at 1/8 speed (no audio). Left: frame {escape.inPhase!.frame} warps at{' '}
          <M>{signed(escape.inPhase!.velocity, 2)}</M> (<M>{`z = ${escape.inPhase!.from[1]}`}</M>), whereas frame{' '}
          {escape.clears!.frame} steps from <M>{`z = ${escape.clears!.from}`}</M> to{' '}
          <M>{`z = ${escape.clears!.to}`}</M> and clears it. Right: the final chain clears on frame{' '}
          {escape.chain.escapeFrame} and peaks afterward at <M>{signed(escape.peak)}</M> on frame{' '}
          {escape.chain.peakFrame}.
        </>
      }
    />

    <H2 id="limits">What this proves—and doesn’t</H2>
    <ul>
      <li><strong>Mechanism-aligned shaping beats naive progress:</strong> rewarding backward velocity solved 6/6 seeds where rewarding upward height solved 0/6—a sharp reminder that “obvious” dense rewards can pull an agent away from non-obvious solutions.</li>
      <li><strong>Particular reward forms:</strong> I tested capped record bonuses, not potential-based shaping <Cite ids={[7]} />. An excluded staged curriculum that explicitly rewarded each step of the BLJ recipe solved 2/3 seeds around 300k steps—useful proof that heavier guidance accelerates learning, but excluded because it hands the agent the exploit.</li>
      <li><strong>Missing negative control:</strong> ideally we would also run these policies against the Shindou/patched revision of SM64 that strips backward speed on landing, which did not build with this project’s <code>libsm64</code>.</li>
      <li><strong>One algorithm, one staircase:</strong> six sparse seeds cannot pin down unguided discovery probability, and this tests vanilla PPO rather than dedicated hard-exploration methods like Go-Explore <Cite ids={[11]} />.</li>
    </ul>

    <References refs={BLJ_REFS} bibtex={BLJ_BIBTEX} />
  </Article>
);

export default BlogMario;
