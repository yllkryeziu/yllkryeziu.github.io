import React from 'react';
import Article, { H2, H3, Sidenote } from './post/Article';
import Figure from './post/Figure';
import Table from './post/Table';
import Code from './post/Code';
import { M } from './post/Math';
import References, { makeCite } from './post/References';
import {
  TrigramFigure,
  PlanFigure,
  WorktreeFigure,
  FreshnessFigure,
  RouterFigure,
  BenchFigure,
} from './post/FerretFigures';
import { FERRET_REFS, FERRET_BIBTEX } from './post/refsFerret';
import { POST_BY_SLUG } from './post/posts';

const Cite = makeCite(FERRET_REFS);
const meta = POST_BY_SLUG.ferret;

const TOC = [
  { id: 'concurrency', label: 'Four agents searching at once' },
  { id: 'trigrams', label: 'How a trigram index works' },
  { id: 'regex', label: 'Turning regexes into lookups' },
  { id: 'worktrees', label: 'Sharing one index across worktrees' },
  { id: 'interface', label: 'Hiding behind ripgrep, plus fsym' },
  { id: 'benchmarks', label: 'Benchmarks and limits' },
];

interface PostProps {
  onBack: () => void;
  isDark?: boolean;
  toggleTheme?: () => void;
}

const FsymSample: React.FC = () => (
  <div className="ferret-out" aria-label="Actual fsym output on Ferret's own repository">
    <pre>
      <span className="call">$ fsym plan_query --body-lines 14 --max-calls 6</span>{'\n'}
      <span className="hit">{'=== defs (1) ==='}</span>{'\n'}
      {'[fn] crates/ferret-index/src/planner.rs:434-549\n'}
      {'434 | pub fn plan_query(\n'}
      {'435 |     pattern: &str,\n'}
      {'436 |     extra_patterns: &[String],\n'}
      {'437 |     flags: &SearchFlags,\n'}
      {'438 | ) -> Result<QueryPlan, IndexError> {\n'}
      {'439 |     let raw_patterns: Vec<&str> = if pattern.is_empty() && !extra_patterns.is_empty() {\n'}
      {'440 |         extra_patterns.iter().map(|s| s.as_str()).collect()\n'}
      {'441 |     } else {\n'}
      {'442 |         let mut v = Vec::with_capacity(1 + extra_patterns.len());\n'}
      {'443 |         v.push(pattern);\n'}
      {'444 |         v.extend(extra_patterns.iter().map(|s| s.as_str()));\n'}
      {'445 |         v\n'}
      {'446 |     };\n'}
      <span className="more">{'    | ... (+102 lines)\n\n'}</span>
      <span className="hit">{'=== refs (6 of 14) ==='}</span>{'\n'}
      {'crates/ferret-index/src/rank.rs:\n'}
      {'  382 [call]: let plan = plan_query(pattern, extra_patterns, flags)?;\n'}
      {'  648 [call]: let plan = plan_query(pattern, extra_patterns, flags)?;\n'}
      {'crates/ferret-daemon/src/state.rs:\n'}
      {'  772 [call]: let plan = plan_query(ident, &[], &flags).ok()?;\n'}
      {'crates/ferret-index/src/search.rs:\n'}
      {'  64 [call]: let plan = plan_query(pattern, extra_patterns, flags)?;\n'}
      {'crates/ferret-index/src/planner.rs:\n'}
      {'  429 [call]: plan_query(pattern, &[], &flags)\n'}
      {'crates/ferret-index/tests/comprehensive.rs:\n'}
      {'  346 [call]: assert!(plan_query(r"foo\\S+", &[], &s_flags).unwrap().effective_case_insensitive);'}
    </pre>
  </div>
);

const SETUP_SNIPPET = `export PATH="/path/to/ferret/target/release:$PATH"
eval "$(ferret shim-dir)"   # puts ferret-rg ahead of rg on PATH as \`rg\`
ferret index /path/to/repo  # pre-index a repo or linked worktree
fsym plan_query             # definition body + ranked callers in one call`;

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
    <H2 id="concurrency">Four agents searching at once</H2>
    <p>
      <code>ripgrep</code> <Cite ids={[3]} /> is a remarkably good tool for one developer running one search at
      a time. By default it spawns a pool of threads matching your CPU cores, walks the directory tree in
      parallel, and scans every file with SIMD byte matchers. There is nothing to build ahead of time, and on
      a 10,000-file repository on an Apple M3 it finishes in about 70 ms.
    </p>
    <p>
      Now run a swarm of four coding agents on the same repository, each working in its own linked git
      worktree. <code>ripgrep</code> still returns the right answers, so nothing breaks, yet the performance
      profile shifts completely. Because each <code>rg</code> process is stateless and tries to use the whole
      machine, four concurrent searches launch 32 scanner threads across 8 cores, walk four separate copies of
      the directory tree (40,000 files instead of 10,000), and contend on CPU caches and operating-system
      filesystem locks (<code>readdir</code>, <code>stat</code>, and <code>open</code>). On my M3, wall time
      does not grow by 4×; it jumps more than 10×, from ~70 ms solo to 737 to 864 ms.
      <Sidenote n={1}>
        On a tiny repository, that overhead barely registers. On large codebases where a single{' '}
        <code>ripgrep</code> already takes seconds, multiplying search time by concurrency turns quick lookups
        into noticeable stalls across every agent in the swarm.
      </Sidenote>
    </p>
    <p>
      The mismatch is simple: stateless scanning does work proportional to{' '}
      <M>{'W \\times N'}</M> when <M>W</M> agents search <M>N</M> files, even though those worktrees share
      almost identical source text. Dedicated code search engines like Zoekt <Cite ids={[2]} /> avoid rescanning
      by building an index ahead of time, though they target committed snapshots and rebuild on branch changes.
      Agents edit uncommitted files across several worktrees simultaneously and rely on ordinary command-line
      tools.
    </p>
    <p>
      I built Ferret in Rust to see how fast concurrent search gets when you keep one shared index in memory
      per git repository. Every linked worktree points into the same daemon (<code>ferretd</code>), a thin shim
      (<code>ferret-rg</code>) lets agents keep running plain <code>rg</code> commands, and a companion CLI
      (<code>fsym</code>) returns full symbol definitions and call sites in one shot. The rest of this post
      walks through how each piece works.
    </p>

    <H2 id="trigrams">How a trigram index works</H2>
    <p>
      Start with the index at the back of a textbook. Instead of flipping through every page to find a topic,
      you look up a word and get a sorted list of page numbers. In search engines, that list is called a{' '}
      <em>posting list</em>. Finding pages that contain two words means walking both sorted lists together and
      keeping only the page numbers present in both, taking work proportional to those lists rather than the
      whole book.
    </p>
    <p>
      Plain word indexes break down on source code because searches rarely align with whole words. Engineers
      and agents search for partial identifiers (<code>parse_req</code>), punctuation (<code>{'->flags'}</code>),
      and regular expressions. The classic trick, popularized by Russ Cox for Google Code Search{' '}
      <Cite ids={[1]} />, is to index every overlapping three-character window instead, called a{' '}
      <em>trigram</em>.
    </p>
    <p>
      Splitting <code>parse_request</code> produces eleven trigrams:{' '}
      <code className="ferret-wrap">par ars rse se_ e_r _re req equ que ues est</code>. Any line containing{' '}
      <code>parse_request</code> must contain all eleven of them, so intersecting their eleven posting lists
      eliminates almost the entire repository in microseconds. One subtlety: all eleven trigrams can also show
      up scattered across unrelated identifiers in the same file. A trigram index is therefore a{' '}
      <em>candidate filter</em>, never the final answer. Ferret always runs the real matcher on every surviving
      candidate, so a false candidate costs a bit of CPU and never produces a wrong match.
      <Sidenote n={2}>
        Why three characters? Two-character bigrams appear in so many files that they barely narrow the search,
        while 4-grams bloat the index and cannot help 3-character queries. Three characters is the standard
        middle ground; GitHub’s newer search uses variable-length grams <Cite ids={[4]} />.
      </Sidenote>
    </p>

    <Figure
      n={1}
      caption={
        <>
          Three files, one trigram index. Try each query: <code>parse_request</code> narrows straight to file
          0; <code>read_file</code> triggers a false candidate in file 1 because its trigrams appear across two
          other names; <code>re</code> is shorter than three characters, so Ferret unions every trigram
          containing it.
        </>
      }
    >
      <TrigramFigure />
    </Figure>

    <p>
      Two design choices keep the index small and fast in memory. First, Ferret slices files into chunks of
      roughly 8 KiB (always breaking on newlines so no line splits across chunks) and stores only chunk IDs in
      posting lists, never per-trigram byte positions. Zoekt stores byte positions so it can check adjacency
      before reading text, which makes its index larger; Ferret skips positions and scans surviving 8 KiB
      chunks directly, keeping the entire 10,000-file index (29.6 MiB of source per worktree, 118.4 MiB across
      four worktrees) at 34.72 MiB total. Chunk IDs are stored as delta-encoded integers in 128-entry skip
      blocks, using ARM64 NEON instructions on Apple Silicon <Cite ids={[5]} /> (with a portable scalar path on
      x86_64 and Linux) to jump rapidly during list intersections.
    </p>
    <p>
      Second, Ferret folds case once at index time, mapping <code>A–Z</code> to <code>a–z</code> along with the
      two non-ASCII characters Unicode folds to ASCII (<code>U+212A</code> Kelvin sign to <code>k</code> and{' '}
      <code>U+017F</code> long s to <code>s</code>). That way a case-insensitive search reads one posting list
      per trigram rather than merging up to eight upper/lowercase combinations.
    </p>

    <H2 id="regex">Turning regexes into lookups</H2>
    <p>
      Literal strings have obvious trigrams, but regular expressions do not. Even so, a regex syntax tree still
      implies a set of trigrams that every matching line must contain:
    </p>
    <ul>
      <li><code>get.*Value</code> has a wildcard in the middle, yet any match must still contain <code>get</code> and all trigrams of <code>value</code>.</li>
      <li><code>colou?r</code> always starts with <code>col</code> and <code>olo</code>, then ends with either <code>lor</code> or <code>our</code>.</li>
      <li><code>handle_(read|write)</code> creates boundary trigrams across the seam between the prefix and each branch, such as <code>e_r</code> or <code>e_w</code>.</li>
      <li><code>a.b</code> or <code>{'\\w+'}</code> guarantees no fixed three-character run at all, so the index cannot prune and every chunk becomes a candidate.</li>
    </ul>
    <p>
      Ferret compiles each regex into a monotone AND/OR tree of trigrams by walking the high-level syntax tree
      from Rust’s own <code>regex-syntax</code> crate <Cite ids={[3]} />. Because the query planner and the
      <code>regex::bytes</code> verifier share the exact same parser, they can never disagree on what a pattern
      means. Each tree node tracks either its exact finite set of strings (when small) or its possible prefixes
      and suffixes; concatenating two nodes pairs left suffixes with right prefixes to recover seam trigrams,
      and trigrams shared by every branch of an alternation factor out into an AND.
      <Sidenote n={3}>
        A bug in the regex planner is dangerous: dropping a valid chunk causes silent false negatives. Over 400
        property tests compare compiled trigram plans against <code>regex::bytes</code> on generated patterns
        and texts with zero false negatives, plus four meta-tests with deliberately planted planner bugs to
        prove the suite catches mistakes.
      </Sidenote>
    </p>

    <Figure
      n={2}
      caption="How four regex shapes translate into necessary AND/OR trigram queries. Any chunk matching the regex must satisfy the formula."
    >
      <PlanFigure />
    </Figure>

    <H2 id="worktrees">Sharing one index across worktrees</H2>
    <p>
      When four agents work in four linked git worktrees, over 99% of their files have identical bytes. If an
      index stores documents by file path, it indexes every file four times and spends seconds walking disk
      every time a new worktree starts.
    </p>
    <p>
      Git already solves file identity for us: every unique file content has a 20-byte SHA-1 hash, its{' '}
      <code>BlobId</code>. Ferret keys both its trigram store and its tree-sitter symbol store by{' '}
      <code>BlobId</code> rather than path. Each worktree holds only a lightweight copy-on-write map from
      repository paths to blob IDs. One <code>ferretd</code> daemon serves every linked worktree sharing the
      same <code>.git</code> common directory.
    </p>

    <Figure
      n={3}
      caption="Three linked worktrees sharing one daemon. Unchanged files resolve to the same blob with zero duplicates; an uncommitted edit appends one new blob and swaps a single pointer in that worktree’s view."
    >
      <WorktreeFigure />
    </Figure>

    <p>
      Keying by blob ID also makes adding new worktrees fast. Instead of walking the filesystem to hash 10,000
      files that are already in memory, Ferret parses Git’s binary <code>.git/index</code> file (DIRC versions
      2, 3, and 4) directly <Cite ids={[7]} /> and checks each entry’s cached stat fields against the working
      tree, falling back to loose objects or packed <code>.idx</code>/<code>.pack</code> delta chains when
      needed. If a clean tracked file’s <code>BlobId</code> is already indexed, Ferret never reads or hashes
      its bytes at all.
    </p>
    <p>
      On the 10,000-file repository, indexing the first worktree takes 424 ms (10,000 new blobs). Adding
      worktrees #2, #3, and #4 takes 27 ms, 30 ms, and 21 ms (15.7× to 20.2× faster), reusing all 10,000 blobs
      with zero duplicates. Restarting <code>ferretd</code> reloads persisted index segments from disk in 260
      ms.
    </p>

    <H3>Keeping edits fresh without blocking readers</H3>
    <p>
      A shared daemon has two competing demands: eight agents searching at once should never block behind a
      global lock, yet an agent that edits a file and immediately greps for the old symbol name must see its
      own change.
    </p>
    <p>
      Ferret splits reads into a clean path and a dirty path. Before every query, <code>ferretd</code> checks
      one atomic dirty flag for that worktree and runs two <code>stat</code> calls on <code>HEAD</code> and{' '}
      <code>index</code> inside the worktree’s git directory (catching <code>git checkout</code>,{' '}
      <code>commit</code>, and <code>reset</code> right away). When nothing changed, the daemon hands back an{' '}
      <M>O(1)</M> immutable snapshot in microseconds with no write locks, letting concurrent searches run in
      parallel.
    </p>

    <Figure
      n={4}
      caption="Clean queries grab an immutable snapshot in microseconds with no write locks. When edits happen, only touched paths are re-hashed and swapped into that worktree’s view."
    >
      <FreshnessFigure />
    </Figure>

    <p>
      When files do change, a cross-platform <code>notify</code> watcher (FSEvents on macOS,{' '}
      <code>inotify</code> on Linux) adds only the modified paths to a per-worktree dirty set. The next query
      drains that set atomically before re-stating (so edits arriving mid-refresh re-queue safely), re-hashes
      just the touched files, appends any new blobs, and swaps the view pointer while in-flight readers finish
      on their old snapshot. If an editor or agent harness wants strict 0 ms read-your-writes without waiting
      for OS watcher coalescing, it can call <code>ferret notify &lt;path&gt;</code> after saving a file to
      mark that path dirty immediately.
    </p>

    <H2 id="interface">Hiding behind ripgrep, plus fsym</H2>
    <p>
      The easiest search engine to adopt is one you do not have to learn. Running{' '}
      <code>eval &quot;$(ferret shim-dir)&quot;</code> puts a symlink named <code>rg</code> (pointing to{' '}
      <code>ferret-rg</code>) ahead of the real binary on <code>PATH</code>. Every agent in a swarm keeps
      running the exact <code>rg</code> flags, regex alternations, and shell pipelines it already uses.
    </p>
    <p>
      An index is not always faster than reading disk directly, so knowing when to step aside is part of the
      design. Searching a single file or a tiny directory of four or fewer files is quicker by opening those
      files than by talking over a Unix socket. Piped stdin, <code>--no-ignore</code>, non-git paths, and
      specialized flags like PCRE2 lookarounds (<code>-P</code>), inverted matches (<code>-v</code>), or{' '}
      <code>--files</code> hand straight off to real <code>rg</code> via <code>exec</code> (guarded by an
      environment variable and inode check so the shim can never call itself in a loop). If{' '}
      <code>ferretd</code> is not running yet, <code>ferret-rg</code> kicks off background indexing and
      immediately runs real <code>rg</code>, so cold queries never stall waiting for an index build.
    </p>

    <Figure
      n={5}
      caption="How ferret-rg splits traffic between the shared daemon and real ripgrep. Cold repos never stall: the first query runs real rg immediately while ferretd warms up in the background."
    >
      <RouterFigure />
    </Figure>

    <p>
      Small Unix details keep scripts and pipelines happy: matching exit codes (<code>0</code> match,{' '}
      <code>1</code> no match, <code>2</code> error), TTY vs. pipe formatting, and silent broken pipes. When
      an agent runs <code>rg foo | head -n 5</code>, flushing output in 16-line batches lets{' '}
      <code>ferret-rg</code> notice <code>EPIPE</code> right away, close the socket so <code>ferretd</code>{' '}
      stops searching mid-stream, and exit <code>0</code> with nothing on stderr.
    </p>
    <p>
      To test parity honestly, the workspace runs 115 differential cases against{' '}
      <code>/opt/homebrew/bin/rg</code> 15.2.0 across six languages, nested <code>.gitignore</code> rules,
      binary and hidden files, CRLF endings, Unicode case folding, dirty edits, and <code>| head -n 5</code>.
      Every daemon-eligible case points <code>FERRET_REAL_RG</code> at a dummy script that exits{' '}
      <code>99</code>, ensuring tests actually pass through <code>ferretd</code> rather than silently falling
      back.
      <Sidenote n={4}>
        That sentinel caught a real bug on the first pass: negated globs like <code>-g &apos;!tests&apos;</code>{' '}
        and <code>-g &apos;!*test*&apos;</code> originally matched only file basenames inside{' '}
        <code>ferret-index</code>, missing ancestor directories like <code>tests/</code>. Pruning ancestor
        directories brought differential parity to 115/115.
      </Sidenote>
    </p>

    <H3>One-call symbol lookup with fsym</H3>
    <p>
      Text search still leaves a common three-step loop when navigating unfamiliar code: grep for a function
      name, open the file around the definition to read its body, then grep again for callers while filtering
      out comments and log strings.
    </p>
    <p>
      <code>fsym</code> folds those steps into one command. Using tree-sitter <Cite ids={[6]} /> for Rust,
      Python, TypeScript, TSX, JavaScript, Go, C, and C++, it prints full enclosing definition bodies first,
      followed by ranked call sites grouped by file, ignoring comments and string literals by syntax tree.
      Here is live output from Ferret’s own codebase:
    </p>

    <FsymSample />

    <p>
      Parsing 10,000 files with tree-sitter on every lookup would defeat the point. Because <code>fsym</code>{' '}
      shares <code>ferretd</code>, repositories with more than 128 files run the trigram index first to narrow
      candidates to the handful of files that contain the identifier at all. Tree-sitter parses only those
      blobs and caches their symbol tables by <code>BlobId</code> in memory and on disk, bringing warm{' '}
      <code>fsym</code> queries on 10,000 files down to 1.67 to 2.07 ms.
    </p>

    <H2 id="benchmarks">Benchmarks and limits</H2>
    <p>
      Everything below was measured with <code>target/release/ferret-bench</code> on an Apple M3 against{' '}
      <code>/opt/homebrew/bin/rg</code> 15.2.0. The main corpus is a generated 10,000-file multi-language git
      repository (4,000 Rust, 2,000 Python, 2,000 TypeScript, 1,000 C, 999 Go, plus <code>.gitignore</code>;
      29.6 MiB per worktree, 118.4 MiB across four linked worktrees). Every benchmark query verified exact
      stdout parity and zero fallback bypasses.
      <Sidenote n={5}>
        Solo CLI numbers are medians over 15 iterations; 4-concurrent numbers are wall-time medians over 10
        rounds of four processes querying all four linked worktrees simultaneously; direct IPC numbers are
        medians over 30 iterations.
      </Sidenote>
    </p>

    <Figure
      n={6}
      caption="End-to-end CLI wall time for ripgrep 15.2.0 vs. ferret-rg on a 10,000-file repo (top, log scale) and worktree registration times across four linked worktrees (bottom)."
    >
      <BenchFigure />
    </Figure>

    <Table
      n={1}
      caption="Release-mode medians on the 10,000-file multi-language repo (4 linked worktrees, Apple M3) and on Ferret’s own 72-file repository."
      columns={[
        { key: 'workload', label: 'Workload' },
        { key: 'rg', label: 'ripgrep', numeric: true },
        { key: 'ferret', label: 'Ferret', numeric: true },
        { key: 'speedup', label: 'Speedup', numeric: true },
      ]}
      rows={[
        { workload: 'Rare literal, 5 hits (solo CLI)', rg: '78.60 ms', ferret: '2.26 ms', speedup: '34.8×' },
        { workload: 'Medium literal, 60 hits (solo CLI)', rg: '69.40 ms', ferret: '2.30 ms', speedup: '30.2×' },
        { workload: 'Case-insensitive -i, 5 hits (solo CLI)', rg: '68.06 ms', ferret: '2.24 ms', speedup: '30.4×' },
        { workload: 'Regex alternation, 9 hits (solo CLI)', rg: '71.03 ms', ferret: '2.15 ms', speedup: '33.0×' },
        { workload: 'Files only -l, 60 hits (solo CLI)', rg: '68.00 ms', ferret: '2.11 ms', speedup: '32.2×' },
        { workload: 'Type filter -t rust, 50 hits (solo CLI)', rg: '29.62 ms', ferret: '2.16 ms', speedup: '13.7×' },
        { workload: 'Count -c, 60 hits (solo CLI)', rg: '69.86 ms', ferret: '2.21 ms', speedup: '31.6×' },
        { workload: '4-concurrent rare literal (4 worktrees)', rg: '754.09 ms', ferret: '2.57 ms', speedup: '293.2×', highlight: true },
        { workload: '4-concurrent medium literal (4 worktrees)', rg: '864.01 ms', ferret: '2.76 ms', speedup: '312.9×', highlight: true },
        { workload: '4-concurrent regex (4 worktrees)', rg: '737.28 ms', ferret: '2.94 ms', speedup: '251.1×', highlight: true },
        { workload: 'Direct daemon IPC (no process spawn)', rg: 'n/a', ferret: '35–208 µs', speedup: 'n/a' },
        { workload: 'fsym Rust symbol, 1 def / 16 refs (warm CLI)', rg: 'n/a', ferret: '2.07 ms', speedup: '37 µs IPC' },
        { workload: 'fsym Python symbol, 1 def / 12 refs (warm CLI)', rg: 'n/a', ferret: '1.67 ms', speedup: '19 µs IPC' },
        { workload: 'Self-repo, 72 files (TrigramIndex literal)', rg: '5.44 ms', ferret: '2.07 ms', speedup: '2.6×' },
      ]}
    />

    <p>
      Two details jump out from the table. First, concurrency is where sharing an index pays off most: solo
      queries drop from ~70 ms to ~2.2 ms (13.7× to 34.8×), while four concurrent queries drop from 737 to 864
      ms to 2.57 to 2.94 ms (251× to 313×) because readers share one in-memory index instead of thrashing CPU
      cores and filesystem locks. Second, direct Unix-socket IPC finishes in 35 to 208 microseconds, so roughly
      95% of <code>ferret-rg</code>’s 2.2 ms runtime is now macOS process spawn rather than searching. Even on
      Ferret’s own 72-file repo (1.37 MiB index, built in 24 ms), <code>ferret-rg</code> edges out{' '}
      <code>rg</code> at 2.07 ms vs. 5.44 ms, and <code>fsym TrigramIndex</code> answers in 1.96 ms warm (12.16
      ms cold).
    </p>

    <Code language="bash" note="Trying the shim and symbol CLI">
      {SETUP_SNIPPET}
    </Code>

    <H3>Where it stops helping</H3>
    <ul>
      <li>
        On small repositories or single-agent runs where LLM latency dominates, plain <code>ripgrep</code> is
        already fast enough that keeping a background daemon buys very little.
      </li>
      <li>
        The 10,000-file benchmark is a generated repository. Real monorepos like Linux and Chromium have skewed
        file sizes, vendored trees, and multi-gigabyte packfiles that still need quiet-machine measurements.
      </li>
      <li>
        Queries using unsupported flags (<code>-P</code>, <code>-v</code>, <code>-o</code>,{' '}
        <code>--no-ignore</code>) or non-git paths bypass directly to real <code>rg</code>.
      </li>
      <li>
        Without an editor or agent hook calling <code>ferret notify</code>, edits written milliseconds before a
        query still wait on OS watcher delivery (<code>FSEvents</code> or <code>inotify</code>).
      </li>
    </ul>

    <References refs={FERRET_REFS} bibtex={FERRET_BIBTEX} />
  </Article>
);

export default BlogFerret;
