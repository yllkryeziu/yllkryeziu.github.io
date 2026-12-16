import React from 'react';
import Article, { H2, H3, KeyStats, Note, Sidenote } from './post/Article';
import Figure from './post/Figure';
import Table from './post/Table';
import { M, Eq } from './post/Math';
import References, { makeCite } from './post/References';
import { GroupedBarChart } from './post/Charts';
import {
  TrigramFigure, PlanFigure, TopKFigure, WorktreeFigure, BarrierFigure, ExperimentFigure, TeamFigure, BreakEvenFigure,
} from './post/FerretFigures';
import { FERRET_REFS, FERRET_BIBTEX } from './post/refsFerret';
import { POST_BY_SLUG } from './post/posts';

const Cite = makeCite(FERRET_REFS);
const meta = POST_BY_SLUG.ferret;

const TOC = [
  { id: 'workload', label: 'The search bottleneck' },
  { id: 'trigrams', label: 'Indexing substrings' },
  { id: 'regex', label: 'Compiling regexes' },
  { id: 'topk', label: 'Exact top 20, early' },
  { id: 'worktrees', label: 'One index per repo' },
  { id: 'fresh', label: 'Seeing your own edits' },
  { id: 'agents', label: 'Do agents notice?' },
  { id: 'breakeven', label: 'Payback & limits' },
];

interface PostProps {
  onBack: () => void;
  isDark?: boolean;
  toggleTheme?: () => void;
}

const SearchResult: React.FC = () => (
  <div className="ferret-out" aria-label="A Ferret search result">
    <pre>
      <span className="call">search {'{"pattern": "tab hover card"}'}</span>{'\n'}
      {'35 matching lines in 23 files\n\n'}
      {'chrome/browser/ui/views/chrome_typography.h\n'}
      {'25-  CONTEXT_DIALOG_BODY_TEXT_SMALL = CHROME_TEXT_CONTEXT_START,\n26-\n'}
      <span className="hit">{'27:  // Text of the page title in the tab hover card.'}</span>{'\n'}
      {'28-  CONTEXT_TAB_HOVER_CARD_TITLE,\n29-\n\n'}
      {'chrome/browser/ui/thumbnails/thumbnail_tab_helper.h\n25-}\n26-\n'}
      <span className="hit">{'27:// Maintains the thumbnail image shown in e.g. tab hover cards. Owned by the'}</span>{'\n'}
      {"28-// tab's TabFeatures; only created when a feature that needs thumbnails is\n29-// enabled.\n"}
      <span className="more">…</span>
    </pre>
  </div>
);

const HintResult: React.FC = () => (
  <div className="ferret-out" aria-label="A Ferret search with a hint">
    <pre>
      <span className="call">{'search {"pattern": "navigateTo(route",\n        "path_glob": "chrome/browser/resources/settings/router.ts"}'}</span>{'\n'}
      {'No matches under path_glob "chrome/browser/resources/settings/router.ts";\n'}
      {'outside it: at least 172 matching lines in 81 files, first\n'}
      {'chrome/browser/resources/signin/profile_picker/navigation_mixin.ts, …'}
    </pre>
  </div>
);

const WidenResult: React.FC = () => (
  <div className="ferret-out" aria-label="A Ferret search that widened its scope">
    <pre>
      <span className="call">{'search {"pattern": "MediaStreamTrackProcessor",\n        "path_glob": "third_party/blink/renderer/modules/mediastream/**"}'}</span>{'\n'}
      {'No matches under path_glob "third_party/blink/renderer/modules/mediastream/**";\n'}
      {'these are the matches under "third_party/blink/renderer/modules" instead.\n'}
      {'82 matching lines in 5 files\n\n'}
      {'third_party/blink/renderer/modules/breakout_box/media_stream_track_processor.h\n'}
      {'19-class MediaStreamTrack;\n'}
      <span className="hit">{'20:class MediaStreamTrackProcessorInit;'}</span>{'\n'}
      {'21-class ReadableStream;\n'}
      <span className="more">…</span>
    </pre>
  </div>
);

const BlogFerret: React.FC<PostProps> = ({ onBack, isDark, toggleTheme }) => (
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
        { label: '4-agent search wait', value: '0.14×', sub: '18.8 s with ripgrep → 0.9 s with Ferret' },
        { label: '4-agent wall time', value: '0.85×', sub: '94 s → 80 s median per episode' },
        { label: 'Chromium p99', value: '~10 ms', sub: 'vs. 427 ms in Zoekt (preliminary)' },
        { label: 'Freshness floor', value: '12.3 ms', sub: 'edit-to-searchable on Linux via FSEvents' },
      ]}
    />

    <H2 id="workload">The search bottleneck</H2>
    <p>
      Drop a coding agent into Chromium—roughly 460,000 source files—and it cannot read the repository into
      context. It navigates the same way a new engineer does: search for a symbol from the bug report, open the
      best leads, trace callers, and repeat roughly ten times per task. Search is not merely a speed detail. In
      the localization benchmark below, the same model found the files to fix for <strong>14%</strong> of
      Chromium bugs without search, and roughly <strong>50%</strong> with it.
    </p>
    <p>
      Most agents search with <code>ripgrep</code>. It scans disk impressively fast, yet it starts from zero on
      every call: a median of 2.2 seconds on Linux (1,000 queries) and about 10 seconds on Chromium on my
      MacBook Air M3.
      <Sidenote n={1}>
        Interactive figures run on small synthetic corpora so you can step through each mechanism. Real
        repository numbers name their source; those marked <em>preliminary</em> come from development runs on a
        busy laptop and will be replaced by a quiet-machine benchmark.
      </Sidenote>
      {' '}Worse, agents increasingly work in parallel, each in its own git worktree. When four agents run{' '}
      <code>ripgrep</code> at once on the same machine, they fight over the same cores and disk cache: median
      search wait per task jumped from <strong>10 seconds</strong> alone to <strong>30 seconds</strong> under
      four-way concurrency.
    </p>
    <p>
      An index reads the repository once and answers queries from memory. Zoekt—Sourcegraph’s trigram engine—is
      fast <Cite ids={[2]} />, but it indexes <em>commits</em>: an uncommitted edit waits for a commit and
      rebuild, and every new branch triggers a full re-index. Coding agents live in the opposite world:
      uncommitted edits, four checkouts at once, and a strict appetite for only the first screen of results.
      Below is how I built <strong>Ferret</strong> for that workload—following a query from raw bytes to tool
      output—and what happened when real agents used it.
    </p>

    <H2 id="trigrams">Indexing substrings</H2>
    <p>
      A book’s back-of-the-book index maps each word to the pages where it appears. Search engines call the
      same structure an <strong>inverted index</strong>: every term owns a sorted list of document IDs called a{' '}
      <strong>posting list</strong>. Finding documents containing two terms means walking both sorted lists in
      lockstep and keeping the overlap—work proportional to the lists, not the repository.
    </p>
    <p>
      Whole words break down on source code. Agents search for partial identifiers (<code>parse_req</code>),
      punctuation (<code>{'->flags'}</code>), and regular expressions. Instead of words, a{' '}
      <strong>trigram index</strong> keys on every three-character window. The query <code>parse_request</code>{' '}
      splits into eleven trigrams: <code className="ferret-wrap">par ars rse se_ e_r _re req equ que ues est</code>.
      Every matching line contains all eleven, so intersecting their posting lists yields a small set of{' '}
      <strong>candidates</strong>. Because those trigrams could appear scattered across a chunk in the wrong
      order, Ferret verifies each candidate with the real matcher. False candidates cost a little CPU and never
      corrupt a result.
      <Sidenote n={2}>
        Why three characters? Bigrams occur almost everywhere and prune almost nothing; 4-grams inflate index
        size and fail on 3-character queries. Trigrams are the classic sweet spot Russ Cox popularized for
        Google Code Search <Cite ids={[1]} />. GitHub’s newer search uses variable-length grams instead <Cite ids={[4]} />.
      </Sidenote>
    </p>

    <Figure
      n={1}
      caption={
        <>
          Three tiny files, one trigram index. Switch queries to see why trigrams skip untouched files, how
          scattered substrings produce a harmless false candidate (<code>read_file</code>), and how 2-character
          queries fall back to a union of containing trigrams (<code>re</code>).
        </>
      }
    >
      <TrigramFigure />
    </Figure>

    <p>
      Ferret posts <strong>chunks</strong> of roughly 8 KiB, split only on line breaks so a line never straddles
      two chunks. Each posting is just a chunk ID; gaps between sorted IDs are bit-packed and intersected with
      ARM NEON vector instructions <Cite ids={[5]} />. Zoekt also stores every trigram’s byte offset so it can
      verify adjacency before reading text, which makes its index roughly 2.7× the raw source size. Ferret skips
      offsets and verifies candidates directly against the text—shrinking the Linux index to{' '}
      <strong>0.43× Zoekt’s size</strong> (preliminary).
    </p>
    <p>
      Because agents usually search case-insensitively, Ferret folds case once at index time.
      <Sidenote n={3}>
        Folding maps <code>A–Z</code> to <code>a–z</code>, plus two obscure Unicode letters that RE2 treats as
        ASCII case equivalents: <code>U+212A</code> Kelvin sign → <code>k</code> and <code>U+017F</code> long s →{' '}
        <code>s</code>. Each case-insensitive lookup hits one posting list instead of Zoekt’s up to eight
        case variants.
      </Sidenote>
    </p>

    <H2 id="regex">Compiling regexes</H2>
    <p>
      Agents reach for regexes constantly—often to probe several spellings in a single turn. A regex has no
      single string to slice into trigrams, yet its structure still dictates what every match <em>must</em>{' '}
      contain:
    </p>
    <ul>
      <li><code>foo|bar</code> requires the trigrams of <code>foo</code> <em>or</em> those of <code>bar</code>.</li>
      <li><code>get.*Value</code> requires both <code>get</code> <em>and</em> <code>value</code>, regardless of what sits between them.</li>
      <li><code>colou?r</code> requires <code>col</code> and <code>olo</code>, plus either <code>lor</code> or <code>our</code>.</li>
      <li><code>a.b</code> or <code>{'\\w+'}</code> fixes no three-character run, so every chunk becomes a candidate.</li>
    </ul>
    <p>
      Ferret derives a monotone AND/OR formula over trigrams by walking the exact syntax tree compiled by
      RE2 <Cite ids={[3]} />, guaranteeing that the planner and matcher never disagree on semantics. Each node
      tracks either its exact finite language or its possible prefixes and suffixes; concatenating two nodes
      pairs suffixes with prefixes to capture trigrams crossing the seam. The planner also extracts a guaranteed
      literal for a fast raw-byte prefilter—avoiding <code>k</code> and <code>s</code> because of their
      non-ASCII case twins, which is why <code>parse_request</code> yields <code>e_reque</code>.
      <Sidenote n={4}>
        A planner bug that misses a match is silent data loss. Ferret runs a property test pairing generated
        regexes and corpora against RE2 as the oracle, failing if RE2 matches too rarely to be meaningful and
        verifying that four intentionally planted planner bugs are each caught.
      </Sidenote>
    </p>

    <Figure
      n={2}
      caption="How regex structure compiles into a necessary AND/OR formula over trigrams. A chunk can match only if its trigrams satisfy the formula."
    >
      <PlanFigure />
    </Figure>

    <H2 id="topk">Exact top 20, early</H2>
    <p>
      <code>grep</code> prints matches in filesystem order. An agent acts on the first screen it sees, so
      putting source code ahead of vendored tests matters as much as raw speed. The naive way—verify every match
      in Chromium, score thousands of files, then sort—wastes almost all of its work when you only return 20
      files.
    </p>
    <p>
      Ferret assigns every file a static <strong>prior</strong> (tiering source ahead of tests, docs, vendored,
      and generated code, refined by path depth, size, and filename) and stores documents in each segment in
      descending prior order. At query time, a file can add at most <strong>20,480</strong> in dynamic boosts:
      8,192 for a whole-identifier match in code, 8,192 for a filename match, and up to 4,096 for match count.
    </p>
    <p>
      That ordering unlocks an <strong>exact early stop</strong>, like a sports table late in the season. Keep
      a min-heap of the best <M>K</M> files verified so far. Before opening the next candidate, add its prior to
      the maximum boost any remaining file could still earn. The moment that ceiling drops below the heap’s
      current worst score, no later candidate can mathematically enter the top <M>K</M>. Stop immediately—the
      result is bit-identical to an exhaustive scan.
    </p>
    <p>
      The basic ceiling assumes every file could win every boost. Proving cheaply that most files cannot pulls
      the stop dramatically earlier without changing a single score:
    </p>
    <ul>
      <li><strong>Name-aware bound:</strong> pack filenames contiguously per segment so one fast scan identifies which files can earn the filename boost.</li>
      <li><strong>Code-token bound:</strong> index a per-token file list using the verifier’s own lexer so only files containing the whole identifier can claim the identifier boost.</li>
      <li><strong>Count-only fallback:</strong> a file whose own ceiling falls below the heap still has its match count tallied for totals, skipping full formatting.</li>
    </ul>

    <Figure
      n={3}
      caption={
        <>
          Exact top 3 of 8 candidates for <code>parse_request</code>. Switch bounds to tighten each file’s
          hatched boost ceiling: the early-stop line climbs higher and fewer files are read, while the top 3
          never change.
        </>
      }
    >
      <TopKFigure />
    </Figure>

    <p>
      Across worker threads, the heap’s worst score lives in one atomic integer. Because that threshold only
      rises, any document a worker skips early would also have been skipped serially; tests confirm identical
      output across 1, 2, 4, and 8 threads.
    </p>

    <Table
      n={1}
      caption={
        <>
          Chromium query latency (4 threads, preliminary 200-query development set over per-query medians on a
          busy MacBook Air M3; Zoekt measured in an earlier run on the same queries). Every Ferret top-20 answer
          matches exhaustive search exactly.
        </>
      }
      columns={[
        { key: 'kind', label: 'Query class' },
        { key: 'count', label: 'Count', numeric: true },
        { key: 'zoekt', label: 'Zoekt', numeric: true },
        { key: 'ferret', label: 'Ferret', numeric: true },
      ]}
      rows={[
        { kind: 'Identifiers, p99', count: '80', zoekt: '25 ms', ferret: '7.6 ms' },
        { kind: 'Other literals, p99', count: '40', zoekt: '13 ms', ferret: '16 ms' },
        { kind: 'Regexes, p99', count: '40', zoekt: '1,064 ms', ferret: '6.5 ms' },
        { kind: 'Short queries, p99', count: '20', zoekt: '427 ms', ferret: '9.4 ms' },
        { kind: 'All, median', count: '200', zoekt: '2.1 ms', ferret: '~1.5 ms' },
        { kind: 'All, p99', count: '200', zoekt: '427 ms', ferret: '~10 ms', highlight: true },
      ]}
    />

    <p>
      Medians are close; the story is the tail, where stalled agents actually feel latency. Zoekt spikes on
      short queries (no trigrams) and complex regexes (it extracts only literal runs of 3+ characters), while
      Ferret unions containing trigrams for 2-character queries and executes full AST plans. Plain literals
      reveal the flip side of skipping trigram offsets: Zoekt jumps straight to matching byte offsets (13 ms
      p99) where Ferret scans candidate chunks (16 ms)—a modest price for a 2.3× smaller index.
      <Sidenote n={5}>
        Tail latency also exposed Ferret’s own worst bug: an alternation like{' '}
        <code>(?:WindowHandler|ConvertSettingsToDictionary)</code> has no single literal, so the name-aware
        bound ran the regex across all 461,767 Chromium filenames (37 ms for just 118 candidate chunks).
        Scanning per branch—and only across candidate files—dropped it to 2.45 ms.
      </Sidenote>
    </p>

    <H2 id="worktrees">One index per repo</H2>
    <p>
      Running four agents on Chromium in separate git worktrees creates four nearly identical copies of 460,000
      files. A path-keyed index stores and builds every copy four times over.
    </p>
    <p>
      Git already solved content sharing: every file version is named by the hash of its bytes, its{' '}
      <strong>blob ID</strong>. Ferret keys its index by blob ID rather than path. Blobs are immutable, so an
      edit appends one new blob to an in-memory table and flips one pointer in that worktree’s{' '}
      <strong>view</strong> (its path → blob map). Views are persistent data structures: publishing an edit
      copies only the modified path along the tree (~3 µs median at 500,000 files) while in-flight searches keep
      a consistent snapshot. Unreferenced blobs wait out a 10-minute grace period so active readers finish before
      compaction reclaims them.
    </p>

    <Figure
      n={4}
      caption="Three worktrees sharing one content-addressed index. Identical files share a single blob; editing one file appends only the new blob to the in-memory table and updates one pointer in that agent’s view."
    >
      <WorktreeFigure />
    </Figure>

    <p>
      On Linux (~96,000 files), registering the first worktree takes <strong>30.0 s</strong> (including the
      symbol table). Registering a second and third worktree at the same commit takes 2.2 s and 4.4 s—pure
      directory scan, zero new index bytes. A branch with 479 changed files adds ~3 s and 10 MiB, whereas Zoekt
      rebuilds the full index in 93–97 s per branch. On Chromium, the first worktree takes 117 s and each extra
      worktree takes 44 s, almost all of it walking the filesystem.
    </p>

    <H2 id="fresh">Seeing your own edits</H2>
    <p>
      Imagine an agent renames <code>parse_req</code> and immediately searches for lingering callers. If the
      index lags behind disk by even a few milliseconds, it reports the file the agent <em>just fixed</em> as
      still broken. With no way to tell the answer is stale, the agent trusts it and edits the file again.
      Ferret therefore guarantees <strong>read-your-writes</strong>: every search observes every write that
      completed before the search started.
    </p>
    <p>
      macOS streams filesystem edits over FSEvents <Cite ids={[6]} />, which delivers change notices shortly
      after writes land. The tricky part is knowing whether the stream has drained every prior edit when a query
      arrives. Following Watchman <Cite ids={[7]} />, Ferret uses a <strong>cookie barrier</strong>: before
      searching, it touches a tiny file inside an internal directory in the worktree and waits for that cookie’s
      notice. Because FSEvents delivers notices in order, once the cookie comes back, every earlier edit has
      already been indexed.
    </p>

    <Figure
      n={5}
      caption={
        <>
          Left: without a barrier, the search races ahead of macOS’s <code>fseventsd</code> notification and
          returns stale code. Right: writing a cookie file waits ~12 ms until every prior write has been indexed.
        </>
      }
    >
      <BarrierFigure />
    </Figure>

    <p>
      That delivery floor sets freshness latency: on Linux, an edit becomes searchable in{' '}
      <strong>12.3 ms</strong> median (12.6 ms p99), compared to <strong>256 ms</strong> median (319 ms p99)
      for Zoekt’s commit, delta build, and reload. If a cookie fails to return within one second, Ferret runs
      the search anyway and flags the response <code>stale</code> so the agent knows not to trust it.
      <Sidenote n={6}>
        That <code>stale</code> flag caught a subtle bug in the benchmark harness: <code>git clean</code>{' '}
        between tasks deleted Ferret’s cookie directory, forcing every search to time out for a full second and
        miss edits. Ferret now recreates the directory on demand and keeps a <code>.gitignore</code> inside it.
      </Sidenote>
    </p>

    <H2 id="agents">Do agents notice?</H2>
    <p>
      Ferret exposes three MCP tools <Cite ids={[8]} />—<code>search</code>, <code>find_symbol</code>, and{' '}
      <code>index_status</code>—returning ranked matches with ±2 lines of context, match totals, and a byte
      budget so no single call blows up the agent’s context window:
    </p>
    <SearchResult />

    <H3>Does result formatting actually help?</H3>
    <p>
      Ranking, context lines, and routing take real engineering, so I ran a pre-registered ablation before
      trusting my intuition. One model (<code>gpt-6-luna</code>, medium reasoning) localized files to fix across
      120 tasks—40 from small Python repos <Cite ids={[10]} />, 40 post-cutoff Linux commits, and 40 post-cutoff
      Chromium commits rewritten as symptom reports to avoid memorization <Cite ids={[11]} />—3 samples per arm
      (1,800 episodes total). Success meant listing every file of the real fix in the top five answers.
    </p>

    <Table
      n={2}
      caption="Pre-registered output-format ablation across 120 tasks × 3 runs (1,800 episodes). Contrasts use paired cluster bootstrap over tasks with Holm correction."
      columns={[
        { key: 'arm', label: 'Arm' },
        { key: 'returns', label: 'What search returns' },
        { key: 'success', label: 'Success', numeric: true },
        { key: 'tokens', label: 'Median tokens', numeric: true },
      ]}
      rows={[
        { arm: 'A0', returns: 'No tools: task text + top-level file list only', success: '45.0%', tokens: '1.4k' },
        { arm: 'A1 raw', returns: <><code>path:line:text</code> in disk order, like grep</>, success: '66.4%', tokens: '100.0k' },
        { arm: 'A2 line', returns: 'Matching lines, files ranked', success: '67.8%', tokens: '100.5k' },
        { arm: 'A3 context', returns: 'Ranked, ±2 lines context, totals, byte budget', success: '67.8%', tokens: '109.1k' },
        { arm: 'A4 route', returns: 'A3 + definitions first, then call sites for common symbols', success: '67.5%', tokens: '97.0k', highlight: true },
      ]}
    />

    <p>
      The result was humbling: <strong>ranking and context made no measurable difference</strong> to success,
      token spend, or how quickly the agent first saw a target file (confidence intervals rule out the 16%
      token reduction the study was powered to detect). Frontier models already parse raw <code>grep</code>{' '}
      output remarkably well. Only <strong>routing</strong> moved the needle: putting definitions before call
      sites cut tokens by <strong>8.4%</strong> vs. A3 (95% CI −14.2% to −2.1%, Holm-adjusted{' '}
      <M>p = 0.028</M>) with identical accuracy.
    </p>

    <Figure
      n={6}
      caption={
        <>
          Pre-registered contrasts (top) and repository breakdown (bottom). Search matters most on Chromium
          (14.2% without tools → ~50% with tools); small Python repos are already 70.8% solved from memory alone.
          Token contrasts are estimated on the log scale.
        </>
      }
    >
      <ExperimentFigure />
      <div style={{ marginTop: 28 }}>
        <GroupedBarChart
          title="Success by repository"
          sub="Percent of tasks solved: no tools vs. lowest and highest search arms"
          unit="%"
          groups={['Small Python repos', 'Linux', 'Chromium']}
          series={[
            { label: 'No tools', values: [70.8, 50.0, 14.2], displays: ['70.8', '50.0', '14.2'] },
            { label: 'Search, lowest arm', values: [85.0, 65.8, 48.3], displays: ['85.0', '65.8', '48.3'] },
            { label: 'Search, highest arm', values: [87.5, 69.2, 50.8], displays: ['87.5', '69.2', '50.8'] },
          ]}
        />
      </div>
    </Figure>

    <H3>Four agents at once</H3>
    <p>
      Next came the real end-to-end test: headless Codex CLI <Cite ids={[9]} /> (<code>gpt-6-luna</code>,
      medium effort) solving the Linux and Chromium tasks either with stock <code>ripgrep</code> (arm R) or a
      shared Ferret daemon over MCP (arm F, with the shell still available). In the <strong>team</strong>{' '}
      setting, four agents worked concurrently on 80 tasks across four worktrees; in the <strong>solo</strong>{' '}
      setting, one agent ran at a time on 40 of those tasks. Paired batches ran back to back to share API
      latency, with search wait and wall time pre-registered under Holm correction.
    </p>

    <Figure
      n={7}
      caption={
        <>
          Per-task F/R ratios (grey dots) and geometric-mean ratio with paired bootstrap 95% CI (blue). Search
          wait covers MCP calls plus shell <code>rg</code>/<code>grep</code>/<code>git grep</code> commands
          (compared as <M>1 + s</M> so zero-search episodes count). Repository rows are descriptive.
        </>
      }
    >
      <TeamFigure />
    </Figure>

    <Table
      n={3}
      caption="Medians per episode (means for search count). Success requires every file of the fix in the agent’s top five answers."
      columns={[
        { key: 'arm', label: 'Setting and arm' },
        { key: 'wait', label: 'Search wait', numeric: true },
        { key: 'wall', label: 'Wall time', numeric: true },
        { key: 'searches', label: 'Searches', numeric: true },
        { key: 'tokens', label: 'Tokens', numeric: true },
        { key: 'success', label: 'Success', numeric: true },
      ]}
      rows={[
        { arm: 'Four at once · ripgrep', wait: '18.8 s', wall: '94 s', searches: '11.4', tokens: '641k', success: '60.0%' },
        { arm: 'Four at once · Ferret', wait: '0.9 s', wall: '80 s', searches: '19.2', tokens: '841k', success: '56.2%', highlight: true },
        { arm: 'One at a time · ripgrep', wait: '9.7 s', wall: '76 s', searches: '9.2', tokens: '563k', success: '70.0%' },
        { arm: 'One at a time · Ferret', wait: '1.4 s', wall: '77 s', searches: '17.2', tokens: '736k', success: '57.5%' },
      ]}
    />

    <p>
      Under four-way concurrency, Ferret delivered exactly what it was built for: agents waited{' '}
      <strong>0.14×</strong> as long for search (95% CI 0.11–0.19, <M>{'p < 0.001'}</M>) and finished in{' '}
      <strong>0.85×</strong> the wall time (0.76–0.95, <M>p = 0.007</M>). Alone, search wait fell to 0.30×
      (0.21–0.43), yet wall time barely budged (0.96×, 0.83–1.11)—10 seconds of <code>ripgrep</code> is simply
      too small a slice of a 76-second episode. Across the 40 shared tasks, moving from one agent to four inflated{' '}
      <code>ripgrep</code>’s search wait by <strong>3.9×</strong> (9.7 s → 29.8 s; CI 2.6–6.0), while Ferret
      held flat at <strong>0.99×</strong> (0.86–1.14).
    </p>

    <Note label="The surprise: faster search cost more tokens">
      <p>
        Ferret did not improve accuracy (−4 pp in team, CI −12 to +5; −12 pp solo, CI −25 to 0; neither
        statistically significant) and it spent <strong>more tokens</strong>: 1.35× in team (1.18–1.55) and
        1.56× solo (1.29–1.90). Why? Because agents with Ferret made roughly <strong>8 extra searches per
        episode</strong>, and every extra tool call forces another model turn that re-reads the entire
        conversation.
      </p>
    </Note>

    <H3>Tool ergonomics: why agents over-searched</H3>
    <p>
      The execution logs made the cause unmistakable—and taught me that a tool’s schema and error messages are
      part of the search engine. Even after an earlier pilot fix that had cut empty calls and tokens on 8 tasks,
      <Sidenote n={7}>
        In the first 8-task pilot, Ferret agents searched one name at a time (23.5 calls/task, 49/188 empty,
        +27% tokens). Showing alternation syntax in the tool description, auto-retrying empty regex-like
        literals, and hinting where out-of-scope matches lived cut searches to 13.6, empties to 13, and tokens
        by 22% on those 8 tasks—yet wasn’t enough on the 80-task test set.
      </Sidenote>
      {' '}Codex still used <code>ripgrep</code> and Ferret very differently in the main run:
    </p>
    <ul>
      <li><strong>Single-name habits:</strong> two-thirds of <code>ripgrep</code> calls bundled multiple symbols with <code>|</code>, versus 38% of Ferret calls.</li>
      <li><strong>Over-narrow filters:</strong> 85% of Ferret calls set a <code>path_glob</code>—44% of those to a <em>single file</em> (6.9 single-file searches per episode vs. 4.0 with <code>ripgrep</code>).</li>
      <li><strong>Ignored hints:</strong> 18% of Ferret calls returned empty (vs. 2% for <code>ripgrep</code>). Every single one of those 235 empty path-filtered calls had matches elsewhere in the repo, and Ferret told the agent so—yet the agent widened or dropped the filter only 23% of the time:</li>
    </ul>
    <HintResult />
    <p>
      Rather than relying on the model to take a hint on the next turn, I changed the tool after the main run to
      accept a list of <code>patterns</code> in one pass, explicitly tell the model to read already-found files
      instead of searching inside them, and <strong>auto-widen</strong> empty path-filtered queries up parent
      directories until matches appear:
    </p>
    <WidenResult />
    <p>
      On the 8 pilot tasks, searches per task dropped from 13.6 to <strong>7.1</strong> (below{' '}
      <code>ripgrep</code>’s 8.1), single-file searches fell from 42 to 4, and empty results fell from 13 to{' '}
      <strong>0</strong>. Whether fewer turns also beats <code>ripgrep</code> on tokens requires a full-sized
      re-run—on just 8 tasks, even unchanged <code>ripgrep</code> swung by 0.71× between pilots.
      <Sidenote n={8}>
        Across the main run, 40 of Ferret’s 2,213 responses (1.8%) came back marked <code>stale</code>, mostly
        on a solo agent’s very first search. Accuracy was virtually identical on tasks with and without a stale
        reply.
      </Sidenote>
    </p>

    <H2 id="breakeven">Payback & limits</H2>
    <p>
      An index has to earn back its build time <M>B</M> before it saves a millisecond. With <M>W</M> worktrees
      sharing one index and per-search times <M>{'t_{\\text{rg}}'}</M> and <M>{'t_{\\text{idx}}'}</M>, the
      index breaks even after <M>{'Q^{*}'}</M> searches:
    </p>
    <Eq>{String.raw`Q^{*} = \frac{B}{W\,(t_{\text{rg}} - t_{\text{idx}})}`}</Eq>
    <p>
      Sharing is the multiplier: four agents on one index amortize the build four times faster. Because agents
      frequently pass path globs that speed up <code>ripgrep</code>, replaying their logged queries will give
      tighter numbers than the full-tree medians preloaded below.
    </p>

    <Figure
      n={8}
      caption="Full-tree break-even searches across 1–8 worktrees (MacBook Air M3). Linux uses final benchmarks (30.0 s build; 2.2 s vs. 16 ms over 1,000 queries); Chromium uses its final 117 s build with preliminary ~10 s / ~10 ms latencies. With 4 worktrees, both pay back well inside a single ~10-search task."
    >
      <BreakEvenFigure />
    </Figure>

    <H3>What this study does not settle</H3>
    <ul>
      <li><strong>Single model and harness:</strong> every run used <code>gpt-6-luna</code> (and Codex CLI for the team benchmark); other models and prompts may use search tools differently.</li>
      <li><strong>Localization only:</strong> tasks stopped at identifying files to edit, not writing and verifying patches; each task ran once per arm in the team benchmark.</li>
      <li><strong>No live Zoekt MCP arm:</strong> Zoekt lacked an MCP server in this setup, so it is compared on query latency rather than end-to-end agent wall time.</li>
      <li><strong>Network reachability:</strong> agents had internet access, and in 11 of 240 episodes (9 in ripgrep) an agent fetched upstream source or commits. Dropping those tasks shifts search and wall ratios by at most 0.01×, and team wall time still passes Holm correction.</li>
      <li><strong>Platform and preliminary status:</strong> Ferret currently targets macOS/ARM64 (FSEvents + NEON), and the Chromium latency table and index-size ratio await the quiet-machine 1,000-query run.</li>
    </ul>

    <References refs={FERRET_REFS} bibtex={FERRET_BIBTEX} />
  </Article>
);

export default BlogFerret;
