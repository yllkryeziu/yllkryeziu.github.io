import React from 'react';
import Article, { H2, H3, KeyStats, Note, PullQuote, Sidenote } from './post/Article';
import Figure from './post/Figure';
import Table from './post/Table';
import Code from './post/Code';
import { Eq, M } from './post/Math';
import References, { makeCite } from './post/References';
import {
  SelfRefinementExplorer,
  RewriteBenchmarkChart,
  DistillLoopDiagram,
  DistillationTradeoffFigure,
} from './post/ThesisFigures';
import { THESIS_REFS, THESIS_BIBTEX } from './post/refsThesis';
import { POST_BY_SLUG } from './post/posts';

const Cite = makeCite(THESIS_REFS);
const meta = POST_BY_SLUG.thesis;

const TOC = [
  { id: 'problem', label: 'The overthinking tax' },
  { id: 'rewrite', label: 'Self-refinement as compression' },
  { id: 'distill', label: 'Implicit on-policy distillation' },
  { id: 'results', label: 'What transfers into the weights' },
  { id: 'limits', label: 'Where conciseness still hurts' },
];

interface PostProps {
  onBack: () => void;
  isDark?: boolean;
  toggleTheme?: () => void;
}

const REWRITE_PROMPT = `### TASK
You will receive a problem statement and a reasoning trace.
Ask yourself: was this problem easy, moderate, or hard for a
careful human thinker? Decide whether the original reasoning
is underthinking or overthinking.

- easy + overthinking  → trim excess, keep the voice
- hard + underthinking → deepen it, add missing exploration

### THE ORIGINAL STYLE AND TONE MUST SURVIVE
Keep productive tangents and self-corrections. They are features.
DELETE only genuine redundancy that contributes nothing.
DO NOT summarize or compress unless the problem is clearly
overthought for its difficulty.`;

const TRAIN_LOOP = `# A. Offline, once: freeze one baseline trace per problem
t_static[x] = extract_think_trace(student0.sample(x))

for x in batch:
    # B. Live on-policy rollout from the current student
    y = student.sample(student_prompt(x))

    # C. Implicit rewrite: frozen teacher scores y in one pass
    prefix = rewrite_prompt(x, t_static[x])
    logp_t = teacher.score(prefix, y, top_k=512)

    # D. Pull student toward teacher via token-level reverse KL
    loss = reverse_kl(student.logprobs(x, y), logp_t)
    loss.backward()
    opt.step()`;

const BlogThesis: React.FC<PostProps> = ({ onBack, isDark, toggleTheme }) => (
  <Article
    onBack={onBack}
    isDark={isDark}
    toggleTheme={toggleTheme}
    title={meta.title}
    dek={meta.dek}
    date={meta.date}
    readingTime={meta.readingTime}
    repo={meta.repo}
    extraLinks={meta.extraLinks}
    toc={TOC}
  >
    <KeyStats
      items={[
        { label: 'Self-rewrite cut', value: '78–83%', sub: '~6–8k → ~1.3k tokens on OpenThoughts math' },
        { label: 'Rewrite accuracy', value: '+1 to +6 pp', sub: 'improved across all four Qwen3 sizes' },
        { label: 'Distilled length', value: '−28–46%', sub: 'single-pass generation, zero rewrite overhead' },
        { label: '14B MATH500 gap', value: '−0.9 pp', sub: 'for 34.5% fewer tokens (vs. −5.6 pp at 1.7B)' },
      ]}
    />

    <H2 id="problem">The overthinking tax</H2>
    <p>
      Modern reasoning models buy accuracy with test-time compute: train them with reinforcement learning to
      think before answering, and performance climbs with the length of their chain of thought <Cite ids={[1, 2, 3]} />.
      The side effect is <em>overthinking</em> <Cite ids={[4]} />. Ask a reasoning model a routine algebra
      question and it often solves the problem in the first paragraph, then spends three thousand more tokens
      second-guessing itself, re-deriving the same identity by a second method, and verifying arithmetic it
      already got right.
      <Sidenote n={1}>
        This post distills my bachelor’s thesis at the Technical University of Munich, supervised by Prof. Dr.
        Stefan Bauer.
      </Sidenote>
    </p>
    <p>
      Every wasted token adds latency and inference cost without buying accuracy. What we want is not a fixed
      shorter cap, which starves hard problems, but <em>adaptive</em> compute: terse on easy questions, thorough
      on hard ones—without knowing a problem’s difficulty in advance.
    </p>
    <PullQuote>
      The target is reasoning whose length matches the difficulty of the problem in front of it—which sometimes
      means trimming ruthlessly, and sometimes means thinking longer.
    </PullQuote>
    <p>
      Most work attacking this relies on an external signal: difficulty classifiers, ground-truth verifiers,
      separate reward models, or preference pairs from a larger teacher <Cite ids={[5]} />. I asked a narrower
      question: <strong>how far can a completely self-contained setup go</strong>—one frozen model, the problem,
      and the model’s own reasoning trace?
    </p>

    <H2 id="rewrite">Self-refinement as compression</H2>
    <p>
      The first half of the thesis tests whether a model can act as its own editor <Cite ids={[6]} />. Given a
      problem and its own raw trace, we ask the <em>same weights</em> to judge whether the trace overthought an
      easy problem or underthought a hard one, and rewrite it accordingly. Crucially, the rewrite must stay{' '}
      <strong>in distribution</strong>: it has to read like a natural solution inside{' '}
      <code>&lt;think&gt;…&lt;/think&gt;</code> tags—never meta-commentary (“Here is a cleaner version”)—so it
      can later serve as a token-level training target.
    </p>

    <Figure
      n={1}
      caption="Illustrative example of the adaptive rewrite operator on easy vs. hard problems. Toggle between Original and Self-rewritten to see how one prompt trims verification loops on easy math while inserting missing checks on trickier cases."
    >
      <SelfRefinementExplorer />
    </Figure>

    <Code language="markdown" file="rewrite_instruction.txt (excerpt)">
      {REWRITE_PROMPT}
    </Code>

    <p>
      Token counts alone are easy to game—a model can slash length by skipping thinking altogether (<em>trace
      dropout</em>) or deleting load-bearing steps (<em>over-compression</em>).
      <Sidenote n={2}>
        The thesis benchmark tracks five recurring rewrite failure modes: trace dropout, parroting (copying
        without trimming), meta-text contamination, answer drift, and over-compression—scoring every trace with
        DeepSeek-V3.2 against up to three reference solution paths.
      </Sidenote>
      {' '}To catch those failures, I evaluated <code>Qwen3-1.7B</code> through <code>14B</code> <Cite ids={[7]} />{' '}
      on a fixed 1,500-problem mathematics slice of OpenThoughts-114k <Cite ids={[8]} /> across final-answer
      accuracy, token compression, structural efficiency, reflection quality, and step-level recall against
      reference key steps:
    </p>

    <Figure
      n={2}
      caption="Average trace length before and after same-model self-refinement across 1,500 OpenThoughts-114k math problems (temperature 0.6, max 16,384 tokens). Every model cuts roughly four-fifths of its trace while improving accuracy."
    >
      <RewriteBenchmarkChart />
    </Figure>

    <Table
      n={1}
      caption="Full self-refinement benchmark on 1,500 OpenThoughts-114k math problems. Efficiency rises sharply and accuracy climbs at every size, but the small consistent dip in step recall already hints at over-compression risk."
      columns={[
        { key: 'model', label: 'Model' },
        { key: 'acc', label: 'Accuracy', numeric: true },
        { key: 'tok', label: 'Avg tokens', numeric: true },
        { key: 'eff', label: 'Efficiency', numeric: true },
        { key: 'rec', label: 'Step recall', numeric: true },
        { key: 'ref', label: 'Reflection', numeric: true },
      ]}
      rows={[
        { model: 'Qwen3-1.7B (orig → rew)', acc: '53.3% → 57.3%', tok: '7,638 → 1,405', eff: '0.651 → 0.802', rec: '0.841 → 0.764', ref: '0.667 → 0.668' },
        { model: 'Qwen3-4B (orig → rew)', acc: '58.0% → 63.3%', tok: '7,355 → 1,250', eff: '0.600 → 0.799', rec: '0.890 → 0.857', ref: '0.765 → 0.777' },
        { model: 'Qwen3-8B (orig → rew)', acc: '60.0% → 66.0%', tok: '7,579 → 1,421', eff: '0.614 → 0.796', rec: '0.901 → 0.864', ref: '0.814 → 0.797' },
        { model: 'Qwen3-14B (orig → rew)', acc: '65.3% → 66.3%', tok: '6,233 → 1,340', eff: '0.611 → 0.792', rec: '0.928 → 0.870', ref: '0.818 → 0.806', highlight: true },
      ]}
    />

    <p>
      Self-refinement is a surprisingly strong test-time compressor: every model drops from roughly 6–8k tokens
      to 1.2–1.4k (<strong>78–83% shorter</strong>) while final accuracy rises by <strong>+1.0 to +6.0
      points</strong>. Look closely at the step-recall column, though: recall slips modestly across all four
      sizes (<M>{'0.84\\text{–}0.93 \\to 0.76\\text{–}0.87'}</M>), flagging that even clean rewrites occasionally
      drop a key intermediate check.
    </p>

    <H2 id="distill">Implicit on-policy distillation</H2>
    <p>
      Rewriting at inference time still runs the model twice—paying the full overthinking bill before trimming
      it. To get conciseness on the <em>first pass</em>, we distill the rewrite behavior back into the student’s
      weights using token-level <strong>on-policy distillation</strong> <Cite ids={[9, 10]} />.
    </p>
    <p>
      The trick is <strong>implicit rewriting</strong>. Teacher and student start as the exact same model; the
      teacher stays frozen while the student updates. For each training problem <M>x</M>, we precompute one
      offline baseline trace <M>{'t_{\\text{static}}(x)'}</M>. During training, the student generates a live
      rollout <M>y</M> seeing only the bare problem. We never sample a rewrite from the teacher—instead, we feed
      the teacher the rewrite prompt plus <M>{'t_{\\text{static}}(x)'}</M> and ask it to <em>score</em> the
      student’s own tokens <M>y</M> in a single forward pass.
    </p>

    <Figure
      n={3}
      caption="The implicit on-policy self-distillation loop. Because the teacher conditions on extra context the student never sees at inference time, this is context distillation pressed directly into the student’s default weights."
    >
      <DistillLoopDiagram />
    </Figure>

    <p>
      At every token position <M>t</M> along the student’s live prefix, we minimize the reverse-KL divergence
      from the student <M>{'\\pi_\\theta'}</M> to the rewrite-conditioned teacher{' '}
      <M>{'\\pi_{\\text{teach}}'}</M>:
    </p>

    <Eq>{String.raw`\mathcal{L}(\theta) = \mathbb{E}_{y \sim \pi_\theta(\cdot \mid x)}\!\left[\sum_{t=1}^{|y|} D_{\mathrm{KL}}\!\Big(\pi_\theta(\cdot \mid x, y_{<t}) \;\big\|\; \pi_{\mathrm{teach}}\big(\cdot \mid p_{\mathrm{rewrite}}(x, t_{\mathrm{static}}), y_{<t}\big)\Big)\right]`}</Eq>

    <p>
      Staying on-policy guarantees that the student gets dense, token-level feedback on the exact prefixes it
      actually produces—avoiding the exposure bias of offline fine-tuning—while requiring no ground-truth
      answers and no separate reward model <Cite ids={[11]} />.
      <Sidenote n={3}>
        In practice, reverse KL is computed over the teacher’s <code>top-k = 512</code> logits per position
        (zeroing the tail before softmax) to cut memory and focus gradients on plausible continuations. All four
        models trained for 100 steps with AdamW (<M>{'\\text{lr} = 10^{-5}'}</M>, global batch 64).
      </Sidenote>
    </p>

    <Code language="python" file="train_loop.py (sketch)">
      {TRAIN_LOOP}
    </Code>

    <H2 id="results">What transfers into the weights</H2>
    <p>
      After 100 training steps, conciseness clearly moves into the weights. On a 128-problem held-out
      OpenThoughts validation split, token usage falls by <strong>40–60%</strong> with no accuracy drop.
    </p>
    <p>
      Evaluating out-of-distribution on <strong>MATH500</strong> and competition-hard <strong>AIME2025</strong>{' '}
      (Avg@4, 16,384-token limit) reveals a sharper, more honest picture: <em>length transfers cleanly, but
      adaptivity transfers only partway.</em>
    </p>

    <Figure
      n={4}
      caption="Baseline → distilled shift across Qwen3 sizes (Avg@4). On MATH500, the 14B arrow moves nearly horizontally left (−34.5% tokens for −0.9 pp). On harder AIME2025, every model loses accuracy, though scale steadily flattens the drop."
    >
      <DistillationTradeoffFigure />
    </Figure>

    <Table
      n={2}
      caption="Baseline vs. distilled checkpoints on MATH500 and AIME2025 (Avg@4, max 16,384 tokens). Larger models compress slightly less aggressively—and preserve markedly more accuracy."
      columns={[
        { key: 'model', label: 'Model' },
        { key: 'mAcc', label: 'MATH500 acc', numeric: true },
        { key: 'mTok', label: 'MATH500 Δtok', numeric: true },
        { key: 'aAcc', label: 'AIME2025 acc', numeric: true },
        { key: 'aTok', label: 'AIME2025 Δtok', numeric: true },
      ]}
      rows={[
        { model: 'Qwen3-1.7B', mAcc: '90.9% → 85.3% (−5.6)', mTok: '−43.5%', aAcc: '35.8% → 22.3% (−13.5)', aTok: '−43.5%' },
        { model: 'Qwen3-4B', mAcc: '95.5% → 92.8% (−2.7)', mTok: '−46.2%', aAcc: '52.4% → 40.4% (−12.0)', aTok: '−32.2%' },
        { model: 'Qwen3-8B', mAcc: '96.1% → 94.2% (−1.9)', mTok: '−45.6%', aAcc: '54.2% → 43.7% (−10.5)', aTok: '−31.8%' },
        { model: 'Qwen3-14B', mAcc: '96.2% → 95.3% (−0.9)', mTok: '−34.5%', aAcc: '60.0% → 51.7% (−8.3)', aTok: '−28.4%', highlight: true },
      ]}
    />

    <Note label="Scale fixes two things at once">
      <p>
        As model size grows from 1.7B to 14B, the accuracy drop shrinks by 6× on MATH500 (−5.6 → −0.9 pp) and
        by nearly 40% on AIME2025 (−13.5 → −8.3 pp). Two forces work together: larger models are better
        self-editors—producing cleaner teacher log-probabilities—and they compress <em>less recklessly</em>{' '}
        (−28.4% on AIME at 14B vs. −43.5% at 1.7B), keeping more of the verification budget hard problems need.
      </p>
    </Note>

    <H2 id="limits">Where conciseness still hurts</H2>
    <p>
      The split between MATH500 (−0.9 pp at 14B) and AIME2025 (−8.3 pp at 14B) pinpoints the exact remaining
      challenge. In this 100-step setup, the student mostly learns a uniformly terser default voice rather than
      knowing when to stop compressing and dig deeper. That echoes the slight step-recall drop already visible
      in Table 1.
    </p>
    <ul>
      <li><strong>Training distribution:</strong> training on harder, more diverse problems—not just OpenThoughts math—should expose the student to cases where the rewrite teacher actually <em>expands</em> traces rather than always trimming them.</li>
      <li><strong>Static teacher context:</strong> refreshing <M>{'t_{\\text{static}}(x)'}</M> during training (rather than keeping one initial frozen rollout) could prevent the teacher from over-penalizing useful exploration once the student is already terse.</li>
      <li><strong>Closing the loop with diagnostics:</strong> monitoring step-level recall alongside token length during training can separate genuinely adaptive compression from blind shortening before downstream accuracy erodes.</li>
    </ul>

    <References refs={THESIS_REFS} bibtex={THESIS_BIBTEX} />
  </Article>
);

export default BlogThesis;
