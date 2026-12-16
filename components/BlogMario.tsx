import React from 'react';
import Article, { H2, H3, Note, Sidenote } from './post/Article';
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
  { id: 'experiment', label: 'The experiment' },
  { id: 'rewards', label: 'Which rewards worked' },
  { id: 'silence', label: 'Learning from only a landing reward' },
  { id: 'mistakes', label: 'Three bugs in the setup' },
  { id: 'validation', label: 'Checking the physics' },
  { id: 'limits', label: 'What this shows' },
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
    return `Warped back at ${signed(velocity, 1)} (faster than band width)`;
  }
  return `Warped back at ${signed(velocity, 1)}`;
};

const CHAPTERS = [
  { frame: 0, label: 'Spawn' },
  ...escape.warps.map(warp => ({ frame: warp.frame, label: warpLabel(warp.velocity) })),
  { frame: escape.chain.start, label: 'Chain starts compounding' },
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
    <H2 id="crowd">Sixty-four untrained Marios</H2>
    <p>
      These sixty-four Marios share a randomly initialized neural network that has not taken a single gradient
      step. They spend most of their time ground-pounding, stumble into the occasional long jump, and get nowhere
      near the top of the stairs. The cyan band halfway up marks the trigger triangles that make Peach’s
      staircase endless below seventy stars.
    </p>

    <Clip
      n={1}
      src={MEDIA.untrained}
      loop
      wide
      caption="Sixty-four copies of the untrained landing-only policy (seed 2). The cyan band marks the trigger surfaces that send Mario back down the stairs."
    />

    <p>
      Speedrunners pass this barrier using the backwards long jump (BLJ). I wanted to see how much reward
      guidance standard reinforcement learning needs to find the same exploit. I trained 24 PPO agents across
      four reward functions. All six agents rewarded for backward speed reached the landing; none of the six
      rewarded for height did; and one agent found the exploit with only a reward for standing on the top
      landing.
    </p>

    <H2 id="exploit">The bug in mario.c</H2>
    <p>
      Walking up the endless staircase hits the cyan trigger band, which shifts Mario back down the steps
      indefinitely. Getting past it without seventy stars requires moving backward fast enough to skip the entire
      band between two consecutive frames.
    </p>
    <p>
      That is possible because of three lines in <em>Super Mario 64</em>’s long-jump launch code <Cite ids={[2]} />.
      Every long jump multiplies Mario’s velocity by 1.5 and caps positive forward speed at 48. Backward movement
      has a negative <code>forwardVel</code>, so the check never triggers:
    </p>

    <Code language="c" file="src/game/mario.c (set_mario_action_airborne, ACT_LONG_JUMP)">
      {LAUNCH_CODE}
    </Code>

    <p>
      Repeating the jump compounds backward speed as long as Mario lands and jumps again before drag removes the
      gain. Stairs help because each rising step catches Mario almost immediately, cutting air time to a single
      frame so he can release and press <code>A</code> every two frames.
      <Sidenote n={1}>
        Holding <code>A</code> does not jump again; the game checks for a fresh press. That detail ended up
        breaking every run I tried with frame-skipping action repeat.
      </Sidenote>
    </p>
    <p>
      Speed alone does not guarantee a crossing. The trigger band is {escape.band.depth} units deep (
      <M>{`z \\in [${escape.band.zLow}, ${escape.band.zHigh}]`}</M>), and the game checks the floor triangle
      under Mario once per frame. If a sampled frame falls inside that band, Mario gets sent back down even at a
      backward velocity of <M>-176</M>:
    </p>

    <Figure
      n={2}
      caption={`Per-frame position checks over the ${escape.band.depth}-unit trigger band. Drag starting position z₀ at −176 u/frame to see how the same speed warps on frame 214 of the hero run below or clears cleanly.`}
    >
      <BljPhysicsFigure />
    </Figure>

    <Hero
      n={3}
      caption={
        <>
          A trained policy reaching the landing in {(escape.frames / results.media.frameRate).toFixed(1)} seconds
          after {escape.warpCount} warps. Clicking a chapter mark seeks to that recorded frame. On frame{' '}
          {escape.inPhase!.frame}, Mario warps at {signed(escape.inPhase!.velocity, 1)} despite moving faster
          than the band is wide.
        </>
      }
    />

    <H2 id="experiment">The experiment</H2>
    <p>
      Every agent uses PPO <Cite ids={[5, 6]} /> with a 256×256 MLP inside a Gymnasium environment <Cite ids={[12]} />{' '}
      backed by <code>libsm64</code> <Cite ids={[3]} />, a shared library built from the 1996 decompilation. Each
      run gets 20 million frames at one decision per frame. The network observes 24 normalized values (including
      the previous frame’s buttons so it can distinguish a fresh press from a held button) and chooses among 36
      discrete actions (9 stick settings times 4 <code>A</code>/<code>Z</code> combinations). Episodes end at the
      top landing or after 3,000 frames.
    </p>
    <p>
      All four reward variants pay 1.0 for reaching the top landing. Two optional shaping terms pay for setting a
      new episode record in height climbed on foot or in backward speed (up to the {results.escapeSpeed}-unit
      band width), each capped at 0.25 per episode so shaping can never outweigh finishing.
      <Sidenote n={2}>
        Paying only for new episode records prevents an agent from collecting the same height bonus repeatedly
        every time the staircase warps it back down.
      </Sidenote>
    </p>

    <Table
      n={1}
      caption="Four rewards × six seeds, 20M frames each. A seed counts as solved if it reached the top landing at least once; fastest discovery is the earliest success among that condition’s six seeds."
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
      Training uses deterministic physics and a fixed spawn, so seeds differ only in weight initialization and
      action sampling. The crowd clips below show 64 copies of a single checkpoint sampling actions independently
      from spread-out starting spots for visibility; the six independent training runs per reward carry the
      comparison.
    </p>

    <H2 id="rewards">Which rewards worked</H2>
    <p>
      {discovered.length} of the 24 runs reached the landing. Even within speed shaping, where all six succeeded,
      first discovery ranged from {millions(earliest)} to {millions(latest)} timesteps, a {spread.toFixed(1)}×
      spread across seeds <Cite ids={[10]} />:
    </p>

    <Figure
      n={4}
      caption="First success for each training run. Grey bars marked * did not reach the landing within 20M steps; their endpoints show the budget cutoff rather than discovery times."
    >
      <BarChart
        title="First success per run"
        sub="24 runs · 4 rewards × 6 seeds · * no success by 20M timesteps"
        unit="timesteps"
        data={DISCOVERY_BARS}
        labelWidth={154}
      />
    </Figure>

    <H3 id="helpful">Height rewarded climbing into the barrier</H3>
    <p>
      Height looked like a natural shaping term because the landing sits at the top of the stairs. The policies
      learned to climb right away. Across all {num(heightEpisodes)} episodes of the six height-only runs, none
      ever finished. Five of the six policies ended up running straight into the trigger band over and over,
      averaging {heightWarpLo.toFixed(0)}–{heightWarpHi.toFixed(0)} warps per episode over their last 1,000
      episodes, while the sixth never reached the barrier.
    </p>

    <SwarmRow
      n={5}
      rung="height"
      caption={
        <>
          Height reward at 1M, 5M, 10M, and 20M frames (64 copies per panel). Zero escapes occur in these{' '}
          {results.swarm.seconds}-second captures; the fastest backward speed across all four panels is{' '}
          <M>{signed(swarmPeak('height'))}</M>.
        </>
      }
    />

    <p>
      Ordinary walking pays out the height bonus immediately, while crouching backward near the bottom of the
      stairs pays nothing. Once Mario hits the band on his first climb, the height cap is already spent, yet the
      policy stays stuck facing up the stairs rather than discovering a backward jump chain.
    </p>

    <H3 id="mechanism">Backward speed paid for intermediate progress</H3>
    <p>
      Rewarding record backward speed gives feedback before Mario ever clears the band: even two chained backward
      jumps earn part of the 0.25 bonus. Scrubbing through the checkpoints below shows one speed-shaped policy
      going from random inputs to consistent 2-frame jump chains:
    </p>

    <SpeedEvolution />

    <p>
      Speed shaping alone solved 6 of 6 seeds. Combining height with speed dropped solves to 3 of 6, suggesting
      that the climbing reward competes with learning the backward chain, though six seeds leave wide uncertainty
      on the size of that effect.
      <Sidenote n={3}>
        I compare conditions by landing events rather than episode return. Because each reward adds different
        shaping bonuses, height-only agents earn nonzero return without ever escaping, and taking a median over
        landing-only runs would hide its lone successful seed.
      </Sidenote>
    </p>

    <SwarmRow
      n={7}
      rung="height_speed"
      caption={
        <>
          Height and speed together on a seed that succeeded ({solvedAt('height_speed').join(', ')} escapes
          across the four panels). Three of this condition’s six seeds reached the landing.
        </>
      }
    />

    <H2 id="silence">Learning from only a landing reward</H2>
    <p>
      In the landing-only condition, seed {terminalSolver.seed} reached the top at{' '}
      {millions(terminalSolver.firstSuccess)} timesteps. Until that frame, every training episode had returned
      0.0. Once the terminal reward appeared, the policy quickly locked onto the BLJ:
    </p>

    <SwarmRow
      n={8}
      rung="terminal"
      caption={
        <>
          The successful landing-only run (seed {terminalSolver.seed}). No escapes appear at 1M or 5M; the 10M
          and 20M captures record {solvedAt('terminal')[2]} and {solvedAt('terminal')[3]} escapes.
        </>
      }
    />

    <p>
      Evaluating saved checkpoints shows how much the policy drifted before ever seeing a nonzero reward. At{' '}
      {ckpt(rising.steps)} steps it spent {rising.longJump.mean.toFixed(1)}% of frames long-jumping with zero
      escapes. At {ckpt(relapse.steps)}, right before discovery, it had slipped back to{' '}
      {relapse.groundPound.mean.toFixed(1)}% ground-pounding. By {ckpt(breakthrough.steps)}, evaluation rollouts
      recorded {breakthrough.successes} completed episodes.
    </p>

    <Figure
      n={9}
      caption={`Action occupancy at ${occupancy.checkpoints.length} checkpoints of landing-only seed ${terminalSolver.seed} (${occupancy.rollouts} rollouts × ${num(occupancy.frames)} frames). First training success happened at ${millions(terminalSolver.firstSuccess)} steps.`}
    >
      <LineChart
        title="Actions before and after the first reward"
        sub={`landing-only seed ${terminalSolver.seed} · % of frames spent ground-pounding vs. long-jumping`}
        xLabel="timesteps"
        yLabel="% of frames"
        xTicks={X_TICKS}
        series={OCCUPANCY_SERIES}
        unit="%"
      />
    </Figure>

    <p>
      PPO still updates weights during zero-reward episodes through value-estimate noise, its entropy bonus, and
      bootstrapping at the 3,000-frame timeout. I did not ablate those terms individually, so this plot records
      the drift without isolating which piece triggered the breakthrough. One solved seed shows that unguided
      discovery is possible in this setup, while five failures show it is unreliable.
    </p>

    <H2 id="mistakes">Three bugs in the setup</H2>
    <p>
      Before running the four-way comparison, I fixed three setup bugs that each made PPO look unable to solve
      the stairs.
    </p>

    <H3>Controller stick values scaled 64× too high</H3>
    <p>
      My first scripted sweep could not sustain a backward chain, which initially made the exploit look too
      precise for RL. I had been passing stick values of <M>{`\\pm 64`}</M> into <code>libsm64</code>, which
      expects <M>[-1, 1]</M> and multiplies by 64 internally <Cite ids={[3]} />:
    </p>
    <Code language="c" file="src/libsm64.c:241">{STICK_CODE}</Code>
    <p>
      That tested neutral input and an effective stick magnitude of 4,096 (enough to eject Mario out of the level
      in a single frame), skipping the valid range entirely.
    </p>

    <H3>Uncapped speed bonuses outpaying the goal</H3>
    <p>
      The first speed reward paid 0.01 per unit of record backward speed with no cap. At a velocity of{' '}
      <M>-6000</M>, that paid about 60 reward against 1.0 for reaching the landing, producing{' '}
      <em>CoastRunners</em>-style reward farming <Cite ids={[8, 9]} /> where agents chased speed without
      finishing (2 of 3 preliminary seeds solved). Capping the speed bonus at 0.25 kept the landing worth four
      times any shaping reward and raised solves to 6 of 6.
    </p>

    <H3>Holding actions across multiple frames</H3>
    <p>
      Because holding <code>A</code> does not trigger repeated jumps, an action repeat of <M>k</M> frames forces
      at least <M>2k</M> frames between launches. In a scripted timing sweep, a 2-frame cycle reached{' '}
      <M>-715</M>, a 4-frame cycle stalled at <M>-31.6</M>, and a 6-frame cycle stalled at <M>-20.8</M> because
      friction erased the gain between presses. Nine training runs with action repeats of 2, 4, and 6 produced
      zero escapes, so the main benchmark allows one action per frame.
    </p>

    <H2 id="validation">Checking the physics</H2>
    <p>
      Training runs headless in <code>libsm64</code>, and a locally patched native <code>sm64-port</code>{' '}
      <Cite ids={[4]} /> renders the videos directly from recorded per-frame states so visuals never depend on
      re-simulating the policy.
    </p>

    <Figure
      n={10}
      caption={`Training and rendering paths. On an ${speed.machine.cores}-core ${speed.machine.machine} machine, one environment runs at ${num(speed.single)} frames/s; ${speed.envs} environments plus PPO run at ${num(speed.loop)} timesteps/s.`}
    >
      <Pipeline />
    </Figure>

    <Note label="How closely libsm64 matches the game">
      <p>
        Against the longest castle-area-1 jump chain from TASVideos movie 2016M <Cite ids={[1]} /> (with
        camera-relative stick direction aligned each frame), position and velocity match bit-for-bit in{' '}
        {results.validation.framesBitExact} of {results.validation.framesCompared} frames, hitting the exact same
        peak velocity (<M>{results.validation.peakLibsm64.toFixed(1)}</M>). Because <code>libsm64</code> omits
        doors and instant warps, the staircase warp check is implemented from the level’s collision triangles{' '}
        <Cite ids={[13]} />.
      </p>
    </Note>

    <Clip
      n={11}
      src={MEDIA.escape}
      wide
      caption={
        <>
          Two excerpts at 1/8 speed without audio. The first contrasts frame {escape.inPhase!.frame} (warped at{' '}
          <M>{signed(escape.inPhase!.velocity, 2)}</M>, <M>{`z = ${escape.inPhase!.from[1]}`}</M>) against frame{' '}
          {escape.clears!.frame} (stepping from <M>{`z = ${escape.clears!.from}`}</M> to{' '}
          <M>{`z = ${escape.clears!.to}`}</M> and clearing the band). The second shows the final chain crossing at
          frame {escape.chain.escapeFrame} and peaking afterward at <M>{signed(escape.peak)}</M> on frame{' '}
          {escape.chain.peakFrame}.
        </>
      }
    />

    <H2 id="limits">What this shows</H2>
    <p>
      Within this setup and 20M-frame budget, rewarding backward speed solved 6 of 6 seeds while rewarding upward
      height solved 0 of 6. The single landing-only success confirms that shaping is not strictly required for
      every seed, though six sparse seeds say little about how reliably unguided PPO would find the exploit.
    </p>
    <p>
      These are specific capped record bonuses rather than potential-based shaping <Cite ids={[7]} />. An earlier
      curriculum that explicitly rewarded each stage of the jump recipe solved 2 of 3 seeds around 300k steps; I
      excluded it from the four-way comparison because it supplied the exploit directly. A clean negative control
      is also missing: running the trained policies against the patched revision of the game that removes
      backward speed on landing, which did not build with this project’s <code>libsm64</code>. Finally, this
      tests vanilla PPO on one staircase rather than dedicated exploration algorithms such as Go-Explore{' '}
      <Cite ids={[11]} />.
    </p>

    <References refs={BLJ_REFS} bibtex={BLJ_BIBTEX} />
  </Article>
);

export default BlogMario;
