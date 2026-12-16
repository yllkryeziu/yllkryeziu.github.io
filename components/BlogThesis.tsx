import React from 'react';
import Article, { H2, Note, PullQuote, Sidenote } from './post/Article';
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
  { id: 'problem', label: 'Wasted reasoning tokens' },
  { id: 'rewrite', label: 'Letting the model rewrite itself' },
  { id: 'distill', label: 'On-policy self-distillation' },
  { id: 'results', label: 'What transfers into the weights' },
  { id: 'limits', label: 'Open questions' },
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
    <H2 id="problem">Wasted reasoning tokens</H2>
    <p>
      Reasoning models gain accuracy by generating long chains of thought before answering <Cite ids={[1, 2, 3]} />.
      The downside is overthinking <Cite ids={[4]} />: on simple math problems, a model often reaches the right
      answer early and then spends several thousand more tokens re-deriving it, checking trivial arithmetic, and
      second-guessing itself.
      <Sidenote n={1}>
        This post summarizes my bachelor’s thesis at the Technical University of Munich, supervised by Prof. Dr.
        Stefan Bauer.
      </Sidenote>
    </p>
    <p>
      Every redundant token adds latency and inference cost without helping accuracy. Imposing a short fixed token
      cap is no solution because hard problems genuinely need room to explore. What you want is reasoning length
      that adapts to the difficulty of each problem even though difficulty is unknown ahead of time.
    </p>
    <PullQuote>
      The goal is reasoning whose length fits the problem in front of it, which sometimes means trimming heavily
      and sometimes means thinking longer.
    </PullQuote>
    <p>
      Most approaches to adaptive compute bring in an external signal: a difficulty classifier, a verifier, a
      reward model, or traces distilled from a stronger teacher <Cite ids={[5]} />. Here I tested how far a
      self-contained loop gets using only one frozen model, the problem statement, and the model’s own reasoning
      trace.
    </p>

    <H2 id="rewrite">Letting the model rewrite itself</H2>
    <p>
      First, can a model edit its own reasoning <Cite ids={[6]} />? Given a math problem and its raw trace, I
      prompt the same weights to judge whether the trace overthought an easy problem or underthought a hard one
      and rewrite it accordingly. The rewrite has to stay in distribution, reading like an ordinary solution
      inside <code>&lt;think&gt;…&lt;/think&gt;</code> tags rather than commentary about the edit, so it can
      serve as a token-level training signal later.
    </p>

    <Figure
      n={1}
      caption="Illustrative example of the adaptive rewrite prompt on easy and hard problems. One prompt trims redundant checks on simple math while adding missing case work on harder questions."
    >
      <SelfRefinementExplorer />
    </Figure>

    <Code language="markdown" file="rewrite_instruction.txt (excerpt)">
      {REWRITE_PROMPT}
    </Code>

    <p>
      Measuring token counts alone misses bad shortcuts: a model can shrink length by skipping thinking
      altogether (trace dropout) or deleting load-bearing steps (over-compression).
      <Sidenote n={2}>
        The benchmark tracks five rewrite failure modes (trace dropout, parroting, meta-text contamination,
        answer drift, and over-compression), using DeepSeek-V3.2 as a judge against up to three reference
        solution paths per problem.
      </Sidenote>
      {' '}To measure quality alongside compression, I evaluated <code>Qwen3-1.7B</code> through <code>14B</code>{' '}
      <Cite ids={[7]} /> on a fixed 1,500-problem math subset of OpenThoughts-114k <Cite ids={[8]} /> across
      final-answer accuracy, token reduction, structural efficiency, reflection quality, and step-level recall
      against reference key steps:
    </p>

    <Figure
      n={2}
      caption="Average trace length before and after same-model self-refinement across 1,500 OpenThoughts-114k math problems (temperature 0.6, max 16,384 tokens)."
    >
      <RewriteBenchmarkChart />
    </Figure>

    <Table
      n={1}
      caption="Self-refinement results on 1,500 OpenThoughts-114k math problems. Efficiency and accuracy rise across all four sizes, while the slight dip in step recall flags occasional omission of key intermediate steps."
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
      Same-model rewriting cuts traces from roughly 6–8k tokens down to 1.2–1.4k (78–83% shorter) while raising
      final-answer accuracy by +1.0 to +6.0 points across every size. Step recall stays high, though it drops
      consistently across all four models (<M>{'0.84\\text{–}0.93 \\to 0.76\\text{–}0.87'}</M>), showing that
      heavy compression sometimes drops an intermediate step that harder problems rely on.
    </p>

    <H2 id="distill">On-policy self-distillation</H2>
    <p>
      Rewriting at test time still requires generating the long trace first, so you pay twice. To fold
      conciseness into single-pass generation, I use token-level on-policy distillation <Cite ids={[9, 10]} />.
    </p>
    <p>
      Student and teacher start from identical weights; the teacher remains frozen while the student updates.
      Before training starts, the initial model generates one offline baseline trace <M>{'t_{\\text{static}}(x)'}</M>{' '}
      for each training problem <M>x</M>. During training, the student sees only the bare problem and samples a
      live completion <M>y</M>. The teacher never generates a rewrite; instead, it receives the rewrite prompt
      together with <M>{'t_{\\text{static}}(x)'}</M> and scores the student’s own tokens <M>y</M> in a single
      forward pass (implicit rewriting).
    </p>

    <Figure
      n={3}
      caption="The on-policy self-distillation loop. Because the teacher conditions on extra context the student never sees at inference time, this presses a context-conditioned teacher into a bare-prompt student."
    >
      <DistillLoopDiagram />
    </Figure>

    <p>
      At each token position <M>t</M> along the student’s rollout, we minimize reverse KL divergence from the
      student <M>{'\\pi_\\theta'}</M> to the rewrite-conditioned teacher <M>{'\\pi_{\\text{teach}}'}</M>:
    </p>

    <Eq>{String.raw`\mathcal{L}(\theta) = \mathbb{E}_{y \sim \pi_\theta(\cdot \mid x)}\!\left[\sum_{t=1}^{|y|} D_{\mathrm{KL}}\!\Big(\pi_\theta(\cdot \mid x, y_{<t}) \;\big\|\; \pi_{\mathrm{teach}}\big(\cdot \mid p_{\mathrm{rewrite}}(x, t_{\mathrm{static}}), y_{<t}\big)\Big)\right]`}</Eq>

    <p>
      Because the teacher grades the student’s live prefixes, every token receives a dense directional update on
      states the student visits during inference, without any ground-truth answer or reward model{' '}
      <Cite ids={[11]} />. Reverse KL is mode-seeking, which suits rewriting: many valid shorter phrasings exist,
      and committing to one consistent concise continuation works better than spreading probability across all of
      them.
      <Sidenote n={3}>
        Reverse KL is computed over the teacher’s top 512 logits per position (zeroing the tail before softmax)
        to save memory and keep gradients focused on plausible tokens. Each model trained for 100 steps with
        AdamW (<M>{'\\text{lr} = 10^{-5}'}</M>, global batch size 64).
      </Sidenote>
    </p>

    <Code language="python" file="train_loop.py (sketch)">
      {TRAIN_LOOP}
    </Code>

    <H2 id="results">What transfers into the weights</H2>
    <p>
      After 100 training steps, the shorter style moves into single-pass generation. On a 128-problem held-out
      OpenThoughts validation split, distilled checkpoints use 40–60% fewer tokens with no accuracy drop.
    </p>
    <p>
      Downstream math benchmarks (MATH500 and AIME2025, evaluated at Avg@4 with a 16,384-token limit) show a
      mixed transfer: trace length drops reliably everywhere (28–46% fewer tokens), while accuracy slips on both
      benchmarks, slightly on MATH500 and noticeably on the harder AIME2025 problems.
    </p>

    <Figure
      n={4}
      caption="Baseline to distilled shift across Qwen3 sizes (Avg@4). On MATH500, Qwen3-14B moves nearly straight left (−34.5% tokens for −0.9 pp). On AIME2025 every model loses accuracy, though larger models lose less."
    >
      <DistillationTradeoffFigure />
    </Figure>

    <Table
      n={2}
      caption="Baseline vs. distilled checkpoints on MATH500 and AIME2025 (Avg@4, 16,384-token limit). Larger models compress somewhat less aggressively and keep more accuracy."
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

    <Note label="How scale changes the trade-off">
      <p>
        From 1.7B to 14B, the accuracy gap narrows from −5.6 to −0.9 points on MATH500 and from −13.5 to −8.3
        points on AIME2025. Larger models appear to help in two ways: the rewrite-conditioned teacher produces
        better token-level guidance, and larger students compress less aggressively (−28.4% on AIME at 14B vs.
        −43.5% at 1.7B), keeping more of the checking steps hard problems need.
      </p>
    </Note>

    <H2 id="limits">Open questions</H2>
    <p>
      The gap between MATH500 (−0.9 pp at 14B) and AIME2025 (−8.3 pp at 14B) points to the main limitation of
      this 100-step setup: the student mostly learns a uniformly shorter default style rather than deciding
      problem by problem when to keep exploring. That matches the modest step-recall drop already visible in
      Table 1.
    </p>
    <p>
      Three follow-ups look worth testing next. Training on harder and more varied problems beyond OpenThoughts
      math would give the rewrite teacher more instances where it expands reasoning rather than mostly trimming
      it. Refreshing <M>{'t_{\\text{static}}(x)'}</M> during training could stop the teacher from pushing an
      already-concise student even shorter. Finally, tracking step-level recall alongside token length during
      training would make it easier to tell adaptive compression apart from blind shortening before downstream
      accuracy drops.
    </p>

    <References refs={THESIS_REFS} bibtex={THESIS_BIBTEX} />
  </Article>
);

export default BlogThesis;
