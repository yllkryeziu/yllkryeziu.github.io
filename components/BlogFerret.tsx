import React from 'react';
import Article, { H2, H3, Note, Sidenote } from './post/Article';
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
  { id: 'workload', label: 'Why agents search' },
  { id: 'trigrams', label: 'An index for substrings' },
  { id: 'regex', label: 'Compiling regexes' },
  { id: 'topk', label: 'Stopping early on top 20' },
  { id: 'worktrees', label: 'Sharing one index' },
  { id: 'fresh', label: 'Seeing your own edits' },
  { id: 'agents', label: 'Testing with real agents' },
  { id: 'breakeven', label: 'Payback and limits' },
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
    <H2 id="workload">Why agents search</H2>
    <p>
      Chromium contains about 460,000 source files, far more text than fits in any language model’s context
      window. A coding agent therefore finds its way around the same way a new engineer does: search for a symbol
      from the bug report, open the matching files, trace their callers, and repeat roughly ten times per task.
      In the localization benchmark later in this post, the same model found the right files for 14% of Chromium
      bugs without search and for about half of them with it.
    </p>
    <p>
      Most agents search with <code>ripgrep</code>. It scans disk quickly, but it keeps no state between calls,
      so every query reads the repository from scratch: a median of 2.2 seconds on Linux (1,000 queries) and
      roughly 10 seconds on Chromium on my MacBook Air M3.
      <Sidenote n={1}>
        The small interactive figures use synthetic snippets so each mechanism is easy to follow. Repository
        numbers name their source; values marked <em>preliminary</em> come from development runs on a busy laptop
        and will be replaced by a quiet-machine run.
      </Sidenote>
      {' '}When several agents run concurrently, each in its own git worktree, their <code>ripgrep</code>{' '}
      processes compete for the same cores and disk cache. Across the shared tasks in my concurrency benchmark,
      median search wait per episode grew from 9.7 seconds with one agent to 29.8 seconds with four.
    </p>
    <p>
      An index reads the repository once ahead of time and answers queries from memory. Zoekt, Sourcegraph’s
      trigram engine, does this well <Cite ids={[2]} />, though it indexes commits: edits become searchable
      after a commit and rebuild, and each new branch requires re-indexing. Coding agents edit uncommitted files
      in multiple worktrees at once and usually read only the first screen of matches. I built Ferret for that
      workload, and the rest of this post walks through its pieces before testing how Codex agents behave on it.
    </p>

    <H2 id="trigrams">An index for substrings</H2>
    <p>
      Like the index at the back of a book, an inverted index maps each term to a sorted list of document IDs
      called a posting list. Finding files that contain two terms means walking both sorted lists together and
      keeping IDs present in both, taking time proportional to those lists rather than the whole corpus.
    </p>
    <p>
      Word indexes fail on source code because agents search for partial identifiers (<code>parse_req</code>),
      punctuation (<code>{'->flags'}</code>), and regular expressions. A trigram index keys on every
      three-character window instead. Splitting <code>parse_request</code> produces eleven trigrams:{' '}
      <code className="ferret-wrap">par ars rse se_ e_r _re req equ que ues est</code>. Any line containing{' '}
      <code>parse_request</code> contains all eleven, so intersecting their posting lists gives a small set of
      candidate chunks. Because all eleven trigrams can also appear scattered across a chunk in the wrong order,
      Ferret still runs the real matcher on every candidate. False candidates cost a bit of CPU and never change
      the final answer.
      <Sidenote n={2}>
        Bigrams match so much of a codebase that they prune almost nothing, while 4-grams bloat the index and
        cannot help 3-character queries. Three characters is the standard compromise Russ Cox described for
        Google Code Search <Cite ids={[1]} />; GitHub’s newer search indexes variable-length grams <Cite ids={[4]} />.
      </Sidenote>
    </p>

    <Figure
      n={1}
      caption={
        <>
          Three files, one trigram index. <code>parse_request</code> narrows immediately to file 0;{' '}
          <code>read_file</code> triggers a false candidate in file 1 because its trigrams appear across two
          other identifiers; <code>re</code> is too short for a trigram, so Ferret unions every indexed trigram
          containing it.
        </>
      }
    >
      <TrigramFigure />
    </Figure>

    <p>
      Ferret indexes chunks of about 8 KiB, broken only at newlines so a line never spans two chunks. Each
      posting stores only a chunk ID; gaps between sorted IDs are bit-packed and intersected with ARM NEON
      instructions <Cite ids={[5]} />. Zoekt also stores every trigram’s byte position so it can check adjacency
      before reading source text, which makes its index about 2.7× the size of the text. Ferret skips positions
      and verifies candidates directly against stored text, bringing its Linux index down to 0.43× Zoekt’s size
      (preliminary).
    </p>
    <p>
      Since agents mostly run case-insensitive searches, Ferret folds case once at index time.
      <Sidenote n={3}>
        Case folding maps <code>A–Z</code> to <code>a–z</code>, along with two non-ASCII characters RE2 treats as
        ASCII case equivalents: <code>U+212A</code> (Kelvin sign) to <code>k</code> and <code>U+017F</code> (long
        s) to <code>s</code>. Each lookup then reads one posting list instead of Zoekt’s up to eight case
        variants.
      </Sidenote>
    </p>

    <H2 id="regex">Compiling regexes</H2>
    <p>
      Agents use regular expressions often, usually to search for several spellings of a symbol in one call. A
      regex has no single string to break into trigrams, yet its syntax tree still implies a set of trigrams
      every match must contain:
    </p>
    <ul>
      <li><code>foo|bar</code> requires the trigrams of <code>foo</code> or those of <code>bar</code>.</li>
      <li><code>get.*Value</code> requires both <code>get</code> and <code>value</code>, whatever sits between them.</li>
      <li><code>colou?r</code> requires <code>col</code> and <code>olo</code>, plus either <code>lor</code> or <code>our</code>.</li>
      <li><code>a.b</code> or <code>{'\\w+'}</code> fixes no three-character run, so every chunk becomes a candidate.</li>
    </ul>
    <p>
      Ferret derives a monotone AND/OR formula over trigrams by walking RE2’s compiled syntax tree directly{' '}
      <Cite ids={[3]} />, so the planner and matcher always agree on what a pattern means. Each AST node tracks
      either its exact finite set of strings (when small) or its possible prefixes and suffixes; concatenating
      two nodes pairs left suffixes with right prefixes to recover trigrams spanning the boundary. The planner
      also extracts one required literal for a fast byte prefilter before running RE2, avoiding <code>k</code>{' '}
      and <code>s</code> because of their non-ASCII case twins (so <code>parse_request</code> yields{' '}
      <code>e_reque</code>).
      <Sidenote n={4}>
        A planner that drops a matching chunk returns wrong results silently. A property test checks generated
        patterns and texts against RE2 as the oracle, failing if RE2 matches too rarely to be informative and
        verifying that four planted planner bugs are each caught.
      </Sidenote>
    </p>

    <Figure
      n={2}
      caption="How regex syntax trees compile into necessary AND/OR trigram queries. Any chunk matching the regex must satisfy the formula."
    >
      <PlanFigure />
    </Figure>

    <H2 id="topk">Stopping early on top 20</H2>
    <p>
      <code>grep</code> prints hits in filesystem order. An agent acts on the first screen it sees, so ranking
      source code ahead of tests, docs, and vendored libraries matters. Scoring every matching file in Chromium
      and sorting afterward means reading thousands of files just to return twenty.
    </p>
    <p>
      Ferret assigns each file a static prior based on tier (source before tests, documentation, vendored, and
      generated code), path depth, size, and filename, and stores documents inside each segment in descending
      prior order. At query time, a file can add at most 20,480 points of boost: 8,192 if a match is a whole
      identifier in code, 8,192 if the filename matches, and up to 4,096 for match count.
    </p>
    <p>
      Because candidates stream out highest prior first, Ferret keeps a min-heap of the best <M>K</M> files
      verified so far (20 by default) and checks an upper bound before reading the next file. Take the highest
      score any remaining file could possibly reach (its prior plus the maximum boost it can still earn). Once
      that ceiling falls below the worst score already in the heap, no later file can enter the top <M>K</M>.
      The search stops and returns the exact same ranking as an exhaustive scan.
    </p>
    <p>
      The basic bound assumes every unread file could win all 20,480 boost points. Tightening that ceiling stops
      the scan much earlier without altering any scores. Packing all filenames contiguously in each segment lets
      one cheap scan prove which files can earn the filename boost (the name-aware bound). Indexing a per-token
      file list using the verifier’s own lexer proves which files contain the query as a whole identifier in code
      (the code-token bound). Files whose individual ceiling falls below the heap still have their match count
      tallied for the header totals, skipping line extraction.
    </p>

    <Figure
      n={3}
      caption={
        <>
          Finding the top 3 of 8 candidates for <code>parse_request</code>. Tightening the upper bound moves the
          stop line higher and skips more files while keeping the top 3 identical.
        </>
      }
    >
      <TopKFigure />
    </Figure>

    <p>
      When multiple worker threads run a query, they read the heap’s current worst score from a single atomic
      word and skip documents already excluded by it. Since that threshold only rises, any document skipped by a
      worker would also be skipped serially, and tests verify identical output across 1, 2, 4, and 8 threads.
    </p>

    <Table
      n={1}
      caption="Chromium query latency at 4 threads (preliminary 200-query development set over per-query medians on a busy MacBook Air M3; Zoekt measured in an earlier run on the same queries). Every Ferret top-20 answer matches exhaustive search."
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
      Medians are similar, while tail latency separates the two engines. Zoekt slows down on short queries
      without trigrams and on regexes (it narrows regexes only by literal runs of three or more characters).
      Ferret unions containing trigrams for 2-character queries and evaluates the full AST plan. On plain
      literals Zoekt is slightly faster at p99 (13 ms vs. 16 ms) because stored trigram positions jump directly
      to candidate offsets instead of scanning 8 KiB chunks.
      <Sidenote n={5}>
        Tail latency also exposed a bug in Ferret’s own name-aware bound. An alternation such as{' '}
        <code>(?:WindowHandler|ConvertSettingsToDictionary)</code> has no single literal, so the bound once
        evaluated the regex against all 461,767 Chromium filenames (37 ms for 118 candidate chunks). Scanning per
        branch and only across candidate files brought it down to 2.45 ms.
      </Sidenote>
    </p>

    <H2 id="worktrees">Sharing one index</H2>
    <p>
      Four agents working in separate git worktrees of Chromium hold four copies of almost the same 460,000
      files. Keying an index by file path stores every file four times and rebuilds from scratch for each
      checkout.
    </p>
    <p>
      Git already names every file version by the hash of its bytes, its blob ID. Ferret keys its index by blob
      ID instead of path. Because blobs are immutable, editing a file appends one new blob to an in-memory table
      and updates one entry in that worktree’s view (its map from paths to blob IDs). Views are persistent data
      structures: publishing an edit copies only the path touched along the tree (about 3 µs median at 500,000
      files in a micro-benchmark), and searches already in flight keep their original snapshot. When a blob’s
      reference count drops to zero, it waits out a 10-minute grace period so active readers finish before
      compaction removes it.
    </p>

    <Figure
      n={4}
      caption="Three worktrees sharing one content-addressed index. Unchanged files share a single blob; an edit appends one blob to the in-memory table and updates one pointer in that agent’s view."
    >
      <WorktreeFigure />
    </Figure>

    <p>
      On Linux (about 96,000 files), registering the first worktree takes 30.0 s, including the symbol table used
      by <code>find_symbol</code>. Registering a second and third worktree at the same commit takes 2.2 s and
      4.4 s, all of it directory scanning, adding zero index bytes. A worktree on another branch with 479 changed
      files takes about 3 s and adds 10 MiB, compared to Zoekt’s 93–97 s full rebuild per branch. On Chromium,
      the first worktree takes 117 s and each additional one 44 s, almost entirely walking the directory tree.
    </p>

    <H2 id="fresh">Seeing your own edits</H2>
    <p>
      Suppose an agent renames <code>parse_req</code> and immediately searches for the old name to find callers
      it missed. If the index has not processed that save yet, it reports the file the agent just edited as still
      containing the old name. Unable to tell that the reply is stale, the agent trusts it and edits the file
      again. Ferret therefore enforces read-your-writes: any search sees every write that finished before the
      search began.
    </p>
    <p>
      On macOS, file changes arrive asynchronously over FSEvents <Cite ids={[6]} />. Knowing when the event
      stream has caught up to all prior writes is the same problem Watchman solved with a cookie barrier{' '}
      <Cite ids={[7]} />. Before running a search, Ferret touches a tiny file in an internal directory inside the
      worktree and waits for that cookie’s event to come back. Since FSEvents delivers notices in order, once the
      cookie arrives every earlier write has been read and indexed.
    </p>

    <Figure
      n={5}
      caption={
        <>
          Left: without a barrier, the search finishes before macOS delivers the <code>fseventsd</code> notice
          and returns stale code. Right: writing a cookie delays the search by about 12 ms until prior edits are
          indexed.
        </>
      }
    >
      <BarrierFigure />
    </Figure>

    <p>
      The cost is the kernel delivery floor itself. On my laptop <code>fseventsd</code> delivered no notice
      faster than 10–12 ms regardless of stream latency settings. On Linux, an edit is searchable in 12.3 ms
      median (12.6 ms p99), against 256 ms median (319 ms p99) for Zoekt’s commit, delta build, and reload. If
      the cookie does not return within one second, Ferret runs the search anyway and flags the response{' '}
      <code>stale</code>.
      <Sidenote n={6}>
        That <code>stale</code> flag caught a real bug in my benchmark harness. Running <code>git clean</code>{' '}
        between tasks deleted Ferret’s cookie directory, making every search wait out the full one-second timeout
        and miss edits. Ferret now recreates the directory when missing and places a <code>.gitignore</code>{' '}
        inside it.
      </Sidenote>
    </p>

    <H2 id="agents">Testing with real agents</H2>
    <p>
      Agents call Ferret over MCP <Cite ids={[8]} /> using three tools: <code>search</code>,{' '}
      <code>find_symbol</code>, and <code>index_status</code>. Search returns ranked files with two lines of
      context around each match, total counts, and a byte cap so one call cannot flood the context window:
    </p>
    <SearchResult />

    <H3>Does result formatting matter?</H3>
    <p>
      Ranking, context lines, and routing take effort to build, so I ran a pre-registered ablation to test whether
      the model uses them. One model (<code>gpt-6-luna</code> at medium reasoning effort) localized the files to
      edit across 120 tasks: 40 from small Python repositories <Cite ids={[10]} />, 40 post-cutoff Linux fixes,
      and 40 post-cutoff Chromium fixes rewritten as symptom reports so the model could not recall answers from
      training <Cite ids={[11]} />. Each task ran three times per arm (1,800 episodes total). A run counted as
      successful if every file of the real fix appeared in the agent’s top five answers, with contrasts evaluated
      by paired cluster bootstrap and Holm correction.
    </p>

    <Table
      n={2}
      caption="Pre-registered output-format experiment across 120 tasks × 3 runs (1,800 episodes)."
      columns={[
        { key: 'arm', label: 'Arm' },
        { key: 'returns', label: 'Search output' },
        { key: 'success', label: 'Success', numeric: true },
        { key: 'tokens', label: 'Median tokens', numeric: true },
      ]}
      rows={[
        { arm: 'A0', returns: 'No tools: task text and top-level file listing only', success: '45.0%', tokens: '1.4k' },
        { arm: 'A1 raw', returns: <><code>path:line:text</code> in disk order, like grep</>, success: '66.4%', tokens: '100.0k' },
        { arm: 'A2 line', returns: 'Matching lines, files ranked', success: '67.8%', tokens: '100.5k' },
        { arm: 'A3 context', returns: 'Ranked, ±2 lines context, totals, byte budget', success: '67.8%', tokens: '109.1k' },
        { arm: 'A4 route', returns: 'A3 plus definitions first, then call sites for common symbols', success: '67.5%', tokens: '97.0k', highlight: true },
      ]}
    />

    <p>
      Ranking and context lines made no measurable difference to accuracy, token usage, or how soon the agent
      first saw a target file; confidence intervals rule out the 16% token reduction the run was sized to detect.
      The model read raw grep lines fine. Routing did help: putting definitions ahead of call sites reduced
      tokens by 8.4% relative to A3 (95% CI −14.2% to −2.1%, Holm-adjusted <M>p = 0.028</M>), with success
      unchanged.
    </p>

    <Figure
      n={6}
      caption="Pre-registered contrasts (top) and success by repository (bottom). Search matters most on Chromium (14.2% without tools vs. ~50% with tools); small Python repos are already 70.8% solved without search. Token contrasts are estimated on the log scale."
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
      To test Ferret inside a real agent loop, I ran headless Codex CLI <Cite ids={[9]} /> (<code>gpt-6-luna</code>,
      medium effort) on the Linux and Chromium tasks. In arm R, Codex ran unmodified and searched with{' '}
      <code>ripgrep</code> via its shell. In arm F, I attached Ferret’s MCP server and added one line to the
      prompt asking the agent to use it for search while leaving the shell enabled. In the team setting, four
      agents ran concurrently on 80 tasks in separate worktrees sharing one Ferret daemon; in the solo setting,
      one agent ran at a time on 40 of those tasks. Both arms ran each batch back to back to experience the same
      API latency, with search wait and episode wall time pre-registered under Holm correction.
    </p>

    <Figure
      n={7}
      caption={
        <>
          Per-task F/R ratios (grey dots) and geometric-mean ratio with paired bootstrap 95% CI (blue). Search
          wait counts MCP calls plus shell commands invoking <code>rg</code>, <code>grep</code>,{' '}
          <code>git grep</code>, <code>ag</code>, or <code>ack</code>, compared as <M>1 + s</M> so zero-search
          episodes remain defined. Repository rows are descriptive.
        </>
      }
    >
      <TeamFigure />
    </Figure>

    <Table
      n={3}
      caption="Medians per episode (means for search count). Success requires every file of the real fix in the agent’s top five answers."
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
      With four agents running together, F agents waited 0.14× as long for search (95% CI 0.11–0.19,{' '}
      <M>{'p < 0.001'}</M>) and finished in 0.85× the wall time (0.76–0.95, <M>p = 0.007</M>). Alone, search wait
      dropped to 0.30× (0.21–0.43), while wall time stayed flat (0.96×, 0.83–1.11) because 10 seconds of{' '}
      <code>ripgrep</code> is a small fraction of a 76-second run. On the 40 tasks run under both settings,
      moving from one agent to four multiplied <code>ripgrep</code>’s search time by 3.9× (9.7 s to 29.8 s; CI
      2.6–6.0), whereas Ferret stayed at 0.99× (0.86–1.14).
    </p>

    <Note label="Faster search, more tokens">
      <p>
        Accuracy did not improve (team −4 pp, CI −12 to +5; solo −12 pp, CI −25 to 0; neither statistically
        significant), and F agents spent more tokens: 1.35× R’s in the team run (1.18–1.55) and 1.56× solo
        (1.29–1.90). Table 3 shows why: F agents issued about 8 more searches per episode, and every tool call
        adds another model turn that re-reads the entire conversation history.
      </p>
    </Note>

    <H3>Why agents made more calls</H3>
    <p>
      Reading the tool logs showed how much the schema and error messages shape model behavior. Even after an
      earlier pilot adjustment on 8 tasks,
      <Sidenote n={7}>
        In the first 8-task pilot, Ferret agents searched one symbol at a time (23.5 searches/task, 49/188 empty,
        +27% tokens). Adding an alternation example to the description, auto-retrying empty regex-like literals,
        and hinting where out-of-scope matches lived lowered searches to 13.6, empties to 13, and tokens by 22%
        on those 8 tasks, though it did not carry over fully to the 80-task test set.
      </Sidenote>
      {' '}Codex still called <code>ripgrep</code> and Ferret differently during the main run. Two-thirds of R’s{' '}
      <code>rg</code> commands combined multiple names with <code>|</code>, compared with 38% of F’s calls. F
      agents restricted 85% of their calls with a <code>path_glob</code>, and 44% of those targeted a single
      file (6.9 single-file searches per episode vs. 4.0 with <code>ripgrep</code>). As a result, 18% of Ferret
      searches returned empty versus 2% for <code>ripgrep</code>. All 235 empty path-filtered calls had matches
      elsewhere in the repository, and Ferret printed a hint pointing there, yet the agent widened or dropped the
      filter on its next turn only 23% of the time:
    </p>
    <HintResult />
    <p>
      After the main run I changed the tool to accept a list of <code>patterns</code> in a single call, told the
      model in the description to read files it had already found rather than searching inside them, and made
      empty path-filtered queries widen automatically up parent directories until matches appear:
    </p>
    <WidenResult />
    <p>
      On the 8 pilot tasks, Ferret’s searches per task fell from 13.6 to 7.1 (below <code>ripgrep</code>’s 8.1),
      single-file searches dropped from 42 to 4, and empty replies went from 13 to 0, with the agents reading
      files twice as often instead. Tokens remained 1.38× R’s on those 8 tasks, though 8 tasks are too noisy to
      settle token spend (unchanged R shifted by 0.71× between the two pilots); confirming whether fewer turns
      lowers tokens needs another full-sized run.
      <Sidenote n={8}>
        Across all 2,213 Ferret replies in the main run, 40 (1.8%) came back marked <code>stale</code> after the
        one-second freshness timeout, mostly on a solo agent’s first search. Accuracy was nearly identical on
        tasks with and without a stale reply.
      </Sidenote>
    </p>

    <H2 id="breakeven">Payback and limits</H2>
    <p>
      An index has to earn back its build time <M>B</M> before it saves anything. With <M>W</M> worktrees sharing
      one index and per-search times <M>{'t_{\\text{rg}}'}</M> and <M>{'t_{\\text{idx}}'}</M>, break-even comes
      after <M>{'Q^{*}'}</M> searches:
    </p>
    <Eq>{String.raw`Q^{*} = \frac{B}{W\,(t_{\text{rg}} - t_{\text{idx}})}`}</Eq>
    <p>
      Sharing across worktrees divides the build cost by <M>W</M>. Because real agents often pass path globs that
      make <code>ripgrep</code> faster than a full-tree scan, replaying their logged queries will give tighter
      estimates than the full-tree medians plotted below.
    </p>

    <Figure
      n={8}
      caption="Full-tree break-even searches across 1–8 worktrees on a MacBook Air M3. Linux uses final benchmarks (30.0 s build; 2.2 s vs. 16 ms over 1,000 queries); Chromium uses its final 117 s build with preliminary ~10 s / ~10 ms latencies."
    >
      <BreakEvenFigure />
    </Figure>

    <H3>Limits</H3>
    <p>
      Every experiment used one model (<code>gpt-6-luna</code>) and, for the concurrency benchmark, one harness
      (Codex CLI) on localization tasks with a single episode per task and arm. Other models and harnesses may
      interact differently with MCP search tools. Zoekt had no MCP server in this setup, so it is compared on
      query latency rather than end-to-end episode time.
    </p>
    <p>
      Agents also had network access during the concurrency run. In 11 of 240 episodes (9 of them with{' '}
      <code>ripgrep</code>), an agent fetched upstream source or commit history. Excluding those tasks moves the
      search and wall-time ratios by at most 0.01×, and team wall time still passes Holm correction. Finally,
      Ferret currently runs only on macOS/ARM64 (FSEvents and NEON), and the Chromium latency table and index
      size ratio remain preliminary until the quiet-machine 1,000-query run finishes.
    </p>

    <References refs={FERRET_REFS} bibtex={FERRET_BIBTEX} />
  </Article>
);

export default BlogFerret;
