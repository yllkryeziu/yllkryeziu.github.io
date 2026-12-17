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
  { id: 'benchmarks', label: 'Linux 6.12 benchmarks and limits' },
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
fsym tcp_v4_do_rcv          # definition body + ranked callers in one call`;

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
      the Linux 6.12 kernel tree (85,319 files) on an Apple M3 it finishes a full-tree search in about 1.4
      seconds.
    </p>
    <p>
      Now run a swarm of four coding agents on the same repository, each working in its own linked git
      worktree. <code>ripgrep</code> still returns the right answers, so nothing breaks, yet the latency
      profile shifts sharply. Because each <code>rg</code> process is stateless and tries to saturate the whole
      machine, four concurrent searches launch 32 scanner threads across 8 cores, walk four separate copies of
      the kernel tree (341,276 files on disk), and contend on CPU caches and operating-system filesystem locks
      (<code>readdir</code>, <code>stat</code>, and <code>open</code>). On Linux 6.12, wall time jumps from
      ~1.4 seconds solo to 6.1 to 9.3 seconds when four agents search together.
      <Sidenote n={1}>
        On a tiny repository, that contention barely registers. On large codebases where a single{' '}
        <code>ripgrep</code> already takes a second or more, concurrent swarms turn routine lookups into
        multi-second stalls across every agent.
      </Sidenote>
    </p>
    <p>
      The mismatch is straightforward: stateless scanning does work proportional to <M>{'W \\times N'}</M> when{' '}
      <M>W</M> agents search <M>N</M> files, even though those worktrees share almost identical source text.
      Dedicated code search engines like Zoekt <Cite ids={[2]} /> avoid rescanning by building an index ahead
      of time, though they target committed snapshots and rebuild on branch changes. Agents edit uncommitted
      files across several worktrees simultaneously and rely on ordinary command-line tools.
    </p>
    <p>
      I built Ferret in Rust to see how fast concurrent search gets when you keep one shared index in memory
      per git repository. Every linked worktree points into the same daemon (<code>ferretd</code>), a thin shim
      (<code>ferret-rg</code>) lets agents keep running plain <code>rg</code> commands, and a companion CLI
      (<code>fsym</code>) returns full symbol definitions and call sites in one shot. The rest of this post
      walks through how each piece works and measures it on Linux 6.12.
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
      Two choices keep the index compact and fast in memory. First, Ferret slices files into chunks of roughly
      8 KiB (always breaking on newlines so no line splits across chunks) and stores only chunk IDs in posting
      lists, never per-trigram byte positions. Zoekt stores byte positions so it can check adjacency before
      reading text, which makes its index larger; Ferret skips positions and scans surviving 8 KiB chunks
      directly. Across all four linked worktrees of Linux 6.12 (~6 GiB of source on disk, 233,428 chunks), the
      running daemon settles at 548 MiB of resident memory. Chunk IDs are delta-encoded into 128-entry skip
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
      <li><code>k[0-9]z</code> expands its small character class into ten exact trigrams (<code>k0z OR k1z OR … OR k9z</code>), whereas <code>a.b</code> or <code>{'\\w+'}</code> guarantees no fixed three-character run and scans every chunk.</li>
    </ul>
    <p>
      Ferret compiles each regex into a monotone AND/OR tree of trigrams by walking the high-level syntax tree
      from Rust’s own <code>regex-syntax</code> crate <Cite ids={[3]} />. Because the query planner and the{' '}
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
      index stores documents by file path, it indexes every file four times and spends seconds re-reading disk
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
      caption="Three linked Linux 6.12 worktrees sharing one daemon. Unchanged files resolve to the same blob with zero duplicates; an uncommitted edit appends one new blob and swaps a single pointer in that worktree’s view."
    >
      <WorktreeFigure />
    </Figure>

    <p>
      Keying by blob ID also makes adding new worktrees fast. Instead of walking the filesystem to hash 85,000
      files that are already in memory, Ferret parses Git’s binary <code>.git/index</code> file (DIRC versions
      2, 3, and 4) directly <Cite ids={[7]} /> and checks each entry’s cached stat fields against the working
      tree, falling back to loose objects or packed <code>.idx</code>/<code>.pack</code> delta chains when
      needed. If a clean tracked file’s <code>BlobId</code> is already indexed, Ferret never reads or hashes
      its bytes at all.
    </p>
    <p>
      On Linux 6.12 (85,262 text files, 254 MiB packfile), cold indexing the first worktree takes 15.6 seconds
      (84,711 unique blobs). Adding worktrees #2, #3, and #4 takes 1.30 s, 2.73 s, and 2.24 s, reusing all
      84,711 blobs with zero duplicates. Restarting <code>ferretd</code> reloads persisted index segments from
      disk in 2.42 seconds daemon time (5.28 s CLI wall).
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
      on their old snapshot. An editor or agent hook can also call <code>ferret notify &lt;path&gt;</code>{' '}
      right after saving to mark paths dirty immediately without waiting on OS event coalescing. On Linux 6.12,
      editing 1 kernel C file and querying via <code>ferret notify</code> took 25.0 ms total (11.7 ms notify +
      13.3 ms query); editing 25 C files and querying took 23.0 ms total, while the other worktrees stayed
      isolated on their original snapshots.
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
      Parsing 85,000 files with tree-sitter on every lookup would defeat the point. Because <code>fsym</code>{' '}
      shares <code>ferretd</code>, repositories with more than 128 files run the trigram index first to narrow
      candidates to the handful of files that contain the identifier at all. Tree-sitter parses only those
      blobs and caches their symbol tables by <code>BlobId</code> in memory and on disk. On Linux 6.12,{' '}
      <code>fsym tcp_v4_do_rcv</code> returns in 32.4 ms cold and 2.58 ms warm (1 def, 12 refs),{' '}
      <code>schedule_hrtimeout</code> in 56.6 ms cold and 3.00 ms warm (1 def, 19 refs), and{' '}
      <code>kmem_cache_create</code> in 462 ms cold and 5.86 ms warm (2 defs, 398 refs).
    </p>

    <H2 id="benchmarks">Linux 6.12 benchmarks and limits</H2>
    <p>
      All numbers below were measured on an Apple M3 (16 GiB RAM) against <code>/opt/homebrew/bin/rg</code>{' '}
      15.2.0 on the real Linux 6.12 kernel tree (85,319 tracked files, 254 MiB git packfile, four linked
      worktrees totaling 341,276 files on disk). Every query verified exact byte-for-byte stdout parity and
      ran with the <code>exit 99</code> fallback sentinel so no query silently bypassed to <code>rg</code>.
      <Sidenote n={5}>
        Solo numbers are medians over 7 iterations (5 for the 2-character and short-regex follow-up);
        4-concurrent numbers are wall-time medians over 7 rounds of four processes querying all four linked
        worktrees simultaneously behind a barrier.
      </Sidenote>
    </p>

    <Figure
      n={6}
      caption="End-to-end CLI wall time for ripgrep 15.2.0 vs. ferret-rg on Linux 6.12 (top, log scale) and worktree registration times across four linked worktrees (bottom)."
    >
      <BenchFigure />
    </Figure>

    <Table
      n={1}
      caption="Steady-state release-mode medians on Linux 6.12 (85,319 files, 4 linked worktrees, Apple M3). Exact stdout parity verified on every query."
      columns={[
        { key: 'workload', label: 'Workload' },
        { key: 'hits', label: 'Hits', numeric: true },
        { key: 'rg', label: 'ripgrep', numeric: true },
        { key: 'ferret', label: 'Ferret', numeric: true },
        { key: 'speedup', label: 'Speedup', numeric: true },
      ]}
      rows={[
        { workload: 'tcp_v4_do_rcv (rare literal)', hits: '14', rg: '1,448 ms', ferret: '5.42 ms', speedup: '267×' },
        { workload: 'schedule_hrtimeout (medium literal)', hits: '47', rg: '1,430 ms', ferret: '6.74 ms', speedup: '212×' },
        { workload: 'tcp_v4_do_rcv|udp_v4_early_demux', hits: '18', rg: '1,354 ms', ferret: '5.96 ms', speedup: '227×' },
        { workload: '-i kmem_cache_create', hits: '531', rg: '1,360 ms', ferret: '11.09 ms', speedup: '123×' },
        { workload: '-t c bpf_prog_run', hits: '188', rg: '973 ms', ferret: '7.56 ms', speedup: '129×' },
        { workload: 'ext4_.*_inode (wildcard regex)', hits: '1,019', rg: '1,344 ms', ferret: '8.20 ms', speedup: '164×' },
        { workload: '-l k[0-9]z (class-expanded regex)', hits: '1', rg: '1,281 ms', ferret: '5.88 ms', speedup: '218×' },
        { workload: '-l mutex_lock\\( (broad files-only)', hits: '5,653', rg: '1,252 ms', ferret: '36.36 ms', speedup: '34.4×' },
        { workload: '-c mutex_lock\\( (broad counts)', hits: '5,653', rg: '1,338 ms', ferret: '83.45 ms', speedup: '16.0×' },
        { workload: 'mutex_lock\\( (broad lines)', hits: '24,692', rg: '1,327 ms', ferret: '95.94 ms', speedup: '13.8×' },
        { workload: 'return -ENOMEM (very broad lines)', hits: '34,534', rg: '1,604 ms', ferret: '168.42 ms', speedup: '9.5×' },
        { workload: '-l -- -> (2-char, 43% of repo)', hits: '36,859', rg: '1,476 ms', ferret: '130.86 ms', speedup: '11.3×' },
        { workload: 'folio_lock mm/ (scoped subdir)', hits: '76', rg: '6.94 ms', ferret: '3.33 ms', speedup: '2.1×' },
        { workload: 'tcp_rcv net/ipv4/ (scoped subdir)', hits: '45', rg: '6.95 ms', ferret: '3.01 ms', speedup: '2.3×' },
        { workload: 'mutex_lock\\( | head -n 20', hits: '20', rg: '6.44 ms', ferret: '9.68 ms', speedup: '0.67×' },
        { workload: '4× distinct realistic queries (4 worktrees)', hits: 'n/a', rg: '6,114 ms', ferret: '9.83 ms', speedup: '622×', highlight: true },
        { workload: '4× tcp_v4_do_rcv (4 worktrees)', hits: '56', rg: '8,788 ms', ferret: '23.01 ms', speedup: '382×', highlight: true },
        { workload: '4× -l mutex_lock\\( (4 worktrees)', hits: '22,612', rg: '8,769 ms', ferret: '53.45 ms', speedup: '164×', highlight: true },
        { workload: '4× mutex_lock\\( lines (4 worktrees)', hits: '98,768', rg: '9,257 ms', ferret: '115.28 ms', speedup: '80.3×', highlight: true },
      ]}
    />

    <H3>Paying back the cold build</H3>
    <p>
      The numbers in Table 1 are steady-state latencies after indexing. An index only saves time end-to-end once
      it earns back its build cost. On Linux 6.12, cold-indexing worktree #1 takes 15.6 seconds, and attaching
      worktrees #2 through #4 adds 6.3 seconds (21.9 seconds total across all four).
    </p>
    <p>
      For a single search on a fresh repo, building an index is obviously slower than running <code>rg</code>{' '}
      once (which is why <code>ferret-rg</code> runs real <code>rg</code> immediately and warms the index in
      the background). For a solo user running full-tree searches (~1.44 seconds saved per call), Ferret pays
      back the 15.6 s cold build after about 11 searches. For a four-agent swarm saving 6.1 to 9.1 seconds per
      concurrent round, all 21.9 seconds of four-worktree setup pay back in 3 to 4 rounds. After a warm daemon
      restart (2.42 s daemon / 5.28 s wall), payback drops to a single concurrent round.
    </p>

    <Code language="bash" note="Trying the shim and symbol CLI">
      {SETUP_SNIPPET}
    </Code>

    <H3>Where ripgrep wins, and open limits</H3>
    <ul>
      <li>
        On broad queries piped into <code>| head -n 20</code> (like <code>mutex_lock\(</code>, which matches
        5,653 files), <code>rg</code> wins at 6.44 ms vs. 9.68 ms. Scanning disk finds 20 hits in the first few
        files it opens and exits immediately on <code>SIGPIPE</code>, while Ferret first intersects posting
        lists across the whole index.
      </li>
      <li>
        Narrow subdirectory searches (<code>mm/</code>, <code>net/ipv4/</code>) are only about 2× faster
        (6.9 ms vs. 3.0 to 3.3 ms), and on small repositories plain <code>rg</code> is already fast enough that
        running a daemon buys very little.
      </li>
      <li>
        Peak resident memory during initial bulk indexing on Linux 6.12 hit 3.23 GiB before settling to 548 MiB
        after reloading persisted segments. Indexing a ~460,000-file repository like Chromium on a 16 GiB
        laptop will likely need streaming segment flushes during bulk build to avoid swap.
      </li>
      <li>
        The 4-concurrent test fires all four processes simultaneously behind a barrier, measuring peak
        contention rather than average swarm overlap when agents spend most of their time waiting on LLM
        tokens.
      </li>
      <li>
        Unsupported flags (<code>-P</code>, <code>-v</code>, <code>-o</code>, <code>--no-ignore</code>) and
        non-git paths bypass directly to real <code>rg</code>, and without an editor or harness hook calling{' '}
        <code>ferret notify</code>, edits written milliseconds before a query still wait on OS watcher delivery
        (<code>FSEvents</code> or <code>inotify</code>).
      </li>
    </ul>

    <References refs={FERRET_REFS} bibtex={FERRET_BIBTEX} />
  </Article>
);

export default BlogFerret;
