import React from 'react';
import Article, { H2, H3, KeyStats, Note, Sidenote } from './post/Article';
import Figure from './post/Figure';
import Table from './post/Table';
import Code from './post/Code';
import { M, Eq } from './post/Math';
import References, { makeCite } from './post/References';
import { BarChart, GroupedBarChart } from './post/Charts';
import { ClassificationFigure, MemoryFigure, AmortizationFigure } from './post/SimdFigures';
import { SIMD_REFS, SIMD_BIBTEX } from './post/refsSimd';
import { POST_BY_SLUG } from './post/posts';
import results from './post/results/simdjson.json';

const Cite = makeCite(SIMD_REFS);
const meta = POST_BY_SLUG.simd;

const TOC = [
  { id: 'why-simd', label: 'Why scalar JSON parsers stall' },
  { id: 'boundary', label: 'Crossing JNI: the 10 ns rule' },
  { id: 'honest', label: 'Making the benchmark honest' },
  { id: 'results', label: 'Throughput, zero-copy & allocation' },
  { id: 'tail', label: 'The tail prediction that failed' },
  { id: 'pipeline', label: 'Where the bottleneck moved' },
  { id: 'limits', label: 'When JNI is worth the weight' },
];

interface PostProps {
  onBack: () => void;
  isDark?: boolean;
  toggleTheme?: () => void;
}

const ENV = results.environment;
const SUM = results.summary;
const EQ = results.equivalence;

const ENGINES = ['jackson-tree', 'jackson-stream', 'simdjson-jni-copy', 'simdjson-jni-direct'];
const LABEL: Record<string, string> = {
  'jackson-tree': 'Jackson tree',
  'jackson-stream': 'Jackson streaming',
  'simdjson-jni-copy': 'simdjson, copying bridge',
  'simdjson-jni-direct': 'simdjson, zero-copy',
};

const num = (value: number) => value.toLocaleString('en-US');
const mb = (value: number, digits = 0) => value.toFixed(digits);
const pct = (value: number, digits = 1) => `${(value * 100).toFixed(digits)}%`;

const throughput = SUM.A_throughput;
const aggregate = throughput.corpus_aggregate;
const bestJvm = Math.max(
  aggregate['jackson-tree'].aggregate_mb_per_second,
  aggregate['jackson-stream'].aggregate_mb_per_second,
);
const bestNative = aggregate['simdjson-jni-direct'].aggregate_mb_per_second;
const aggregateSpeedup = bestNative / bestJvm;

const datasets = Object.keys(throughput.per_dataset).sort();
const speedups = datasets.map(
  name => throughput.per_dataset[name].speedup_vs_best_jvm_engine['simdjson-jni-direct'],
);
const minSpeedup = Math.min(...speedups);
const maxSpeedup = Math.max(...speedups);
const minSpeedupDataset = datasets[speedups.indexOf(minSpeedup)];
const maxSpeedupDataset = datasets[speedups.indexOf(maxSpeedup)];

const zeroCopy = datasets
  .map(name => {
    const engines = throughput.per_dataset[name].engines;
    return {
      name,
      gain: engines['simdjson-jni-direct'].mb_per_second / engines['simdjson-jni-copy'].mb_per_second - 1,
      direct: engines['simdjson-jni-direct'].mb_per_second,
      copy: engines['simdjson-jni-copy'].mb_per_second,
    };
  })
  .sort((a, b) => b.gain - a.gain);

const crossingNanos = SUM.D_jni_crossing.noop.noop.mean_nanos;
const javaCallNanos = SUM.D_jni_crossing.noop.baselineJavaCall.mean_nanos;
const amortization = SUM.D_jni_crossing.amortization;

const breakEvenBytes =
  (crossingNanos * 1e-9) / (1 / (bestJvm * 1e6) - 1 / (bestNative * 1e6));

const allocation = SUM.C_allocation.per_dataset;
const allocationMean = (engine: string, key: 'alloc_bytes_per_input_byte' | 'alloc_bytes_per_op' | 'gc_count') => {
  const values = Object.values(allocation).map((row: any) => row.engines[engine][key]);
  return values.reduce((sum: number, value: number) => sum + value, 0) / values.length;
};

const latency = SUM.B_latency.engines;
const pipeline = SUM.E_pipeline_share.engines;
const scaling = SUM.F_scaling.engines;
const THREADS = ['1', '2', '4', '8', '16'];

const JAVA_SIDE = `public final class SimdJson implements AutoCloseable {
    static { System.loadLibrary("simdjson_jni"); }

    private final ByteBuffer arena =
        ByteBuffer.allocateDirect((1 << 24) + PADDING);

    private static native long parse(ByteBuffer buffer, int length);

    public Document ingest(ReadableByteChannel feed) throws IOException {
        arena.clear();
        int length = feed.read(arena);
        return new Document(parse(arena, length));
    }
}`;

const NATIVE_SIDE = `extern "C" JNIEXPORT jlong JNICALL
Java_dev_yll_simdjsonjni_SimdJson_parse(JNIEnv* env, jclass, jobject buffer, jint length) {
    auto* data = static_cast<const uint8_t*>(env->GetDirectBufferAddress(buffer));
    if (data == nullptr) { throwParse(env, "not a direct buffer"); return 0; }

    jlong capacity = env->GetDirectBufferCapacity(buffer);
    if (capacity < static_cast<jlong>(length) + simdjson::SIMDJSON_PADDING) {
        throwParse(env, "buffer lacks SIMDJSON_PADDING tail");
        return 0;
    }

    auto* document = new ondemand::document();
    auto error = parser.iterate(data, length, capacity).get(*document);
    if (error) { delete document; throwParse(env, error_message(error)); return 0; }
    return reinterpret_cast<jlong>(document);
}`;

const BlogSimdjson: React.FC<PostProps> = ({ onBack, isDark, toggleTheme }) => (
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
        { label: 'Corpus speedup', value: `${aggregateSpeedup.toFixed(1)}×`, sub: `${mb(bestNative)} vs. ${mb(bestJvm)} MB/s (Jackson stream)` },
        { label: 'JNI crossing', value: `${crossingNanos.toFixed(1)} ns`, sub: `breaks even at ~${breakEvenBytes.toFixed(0)} bytes` },
        { label: 'Heap allocated', value: `${allocationMean('simdjson-jni-direct', 'alloc_bytes_per_op').toFixed(0)} B`, sub: `vs. ${(allocationMean('jackson-tree', 'alloc_bytes_per_op') / 1e6).toFixed(1)} MB for Jackson tree` },
        { label: '16-thread peak', value: `${(scaling['simdjson-jni-direct']['16'].mb_per_second / 1000).toFixed(1)} GB/s`, sub: `${scaling['simdjson-jni-direct']['16'].scaling_vs_1_thread.toFixed(1)}× linear scaling` },
      ]}
    />

    <H2 id="why-simd">Why scalar JSON parsers stall</H2>
    <p>
      At Porsche Informatik I worked on a Java platform ingesting vehicle data feeds across Volkswagen Group
      brands. Turning raw JSON bytes into typed objects burned enough CPU that we moved the parser into C++
      behind JNI. Those production numbers aren’t mine to publish, so I rebuilt the exact architecture on public
      datasets—measuring every piece of the JNI boundary instead of guessing what it costs.
    </p>
    <p>
      A conventional JSON parser is a byte-by-byte state machine: read a byte, branch on what it is, and
      frequently allocate a heap object. On a modern CPU that loop hits two walls. First,{' '}
      <strong>unpredictable branches</strong>: where the next quote, comma, or colon falls belongs to the data,
      so the branch predictor cannot learn it, and JSON hands it a fresh guess every few bytes. Second,{' '}
      <strong>allocation churn</strong>: a tree parser materializes a node per value that must be zeroed,
      written, traced, and collected.
    </p>
    <p>
      <code>simdjson</code> flips the question <Cite ids={[1]} />. Instead of branching on one byte at a time,
      it loads 32 or 64 bytes into a vector register and asks in parallel: <em>which bytes are quotes? which are
      structural?</em> A single prefix-XOR over the quote bitmask identifies every byte inside a string, masking
      out fake punctuation in one straight-line instruction—with zero per-byte branches.
      <Sidenote n={1}>
        The same branchless vector trick validates UTF-8 across the entire input in well under one instruction
        per byte <Cite ids={[2]} />.
      </Sidenote>
      {' '}Try editing the JSON below or picking a tricky preset:
    </p>

    <Figure
      n={1}
      caption="Interactive Stage-1 SIMD classification. Notice how prefix-XOR over the unescaped-quote bitmask automatically masks out colons or commas hiding inside strings, producing a compact structural index with zero branches."
    >
      <ClassificationFigure />
    </Figure>

    <H2 id="boundary">Crossing JNI: the 10 ns rule</H2>
    <p>
      Java services have two ways to hand bytes to C++ over JNI, and they are not equivalent <Cite ids={[4]} />.
      Passing a managed <code>byte[]</code> through <code>GetByteArrayElements</code> lets the JVM copy the
      entire array so the garbage collector stays free to relocate heap objects. Passing a{' '}
      <code>ByteBuffer.allocateDirect</code> keeps the bytes off-heap in memory the GC never touches;{' '}
      <code>GetDirectBufferAddress</code> hands C++ the raw pointer directly.
    </p>

    <Figure
      n={2}
      caption="Direct off-heap buffer vs. managed byte[]. On this OpenJDK 21 runtime, GetByteArrayElements reported isCopy = true at every payload size tested from 16 B to 8 MiB."
    >
      <MemoryFigure />
    </Figure>

    <Code language="java" file="src/main/java/dev/yll/simdjsonjni/SimdJson.java">{JAVA_SIDE}</Code>
    <Code language="cpp" file="native/simdjson_jni.cpp">{NATIVE_SIDE}</Code>

    <H3>A cost model before measuring</H3>
    <p>
      Let <M>n</M> be the payload size in bytes, <M>{'B_{\\text{java}}'}</M> and{' '}
      <M>{'B_{\\text{parse}}'}</M> the two parsers’ bandwidths, and <M>C</M> the fixed cost of crossing JNI once:
    </p>
    <Eq>{String.raw`T_{\text{java}}(n) = \frac{n}{B_{\text{java}}} \qquad T_{\text{direct}}(n) = C + \frac{n}{B_{\text{parse}}} \qquad \Longrightarrow \qquad n^{*} = \frac{C}{\frac{1}{B_{\text{java}}} - \frac{1}{B_{\text{parse}}}}`}</Eq>
    <p>
      Measuring a no-op JNI call via JMH gives <M>{`C = ${crossingNanos.toFixed(2)}\\ \\text{ns}`}</M> (against{' '}
      <M>{`${javaCallNanos.toFixed(2)}\\ \\text{ns}`}</M> for a plain Java call). Plugging in our measured
      corpus bandwidths (<M>{`${mb(bestJvm)}`}</M> vs. <M>{`${mb(bestNative)}\\ \\text{MB/s}`}</M>) puts the
      break-even payload at roughly <strong>{breakEvenBytes.toFixed(0)} bytes</strong>. For any real JSON
      document, a single crossing is effectively free.
    </p>
    <p>
      The trap is <strong>call frequency</strong>. Enter native code once per 4,096-record batch and JNI takes{' '}
      {pct(amortization.crossing_share_of_pipeline_batch_api, 4)} of the pipeline. Enter native code once per
      extracted field ({num(amortization.crossings_per_batch_if_one_per_field)} calls) and JNI alone eats{' '}
      {amortization.crossing_overhead_micros_if_one_per_field.toFixed(0)} µs (
      {pct(amortization.crossing_share_of_pipeline_if_one_per_field)} of the entire pipeline):
    </p>

    <Figure
      n={3}
      caption="JNI boundary overhead across four API granularities on the 4,096-record EPA vehicle pipeline (measured 10.15 ns per crossing, 4.59 ms full pipeline)."
    >
      <AmortizationFigure />
    </Figure>

    <Note label="The actual design rule">
      <p>
        The JNI boundary is cheap; crossing it in a tight loop is not. At {crossingNanos.toFixed(1)} ns per
        call, cross once per request or once per batch—never once per JSON field. The constraint belongs to your
        API shape, not JNI itself.
      </p>
    </Note>

    <H2 id="honest">Making the benchmark honest</H2>
    <p>
      Parser benchmarks are notoriously easy to rig accidentally. <code>simdjson</code>’s On Demand API is lazy:
      hand it bytes without touching values and it skips almost all parsing, reporting a phantom speedup. To
      force identical work, every engine in this harness must compute the same 64-bit FNV-1a checksum in
      document order over every container boundary, key and unescaped string UTF-8 length, <code>int64</code>{' '}
      integer bits, raw IEEE-754 double bits, booleans, and nulls.
    </p>
    <p>
      Before a single timer starts, all four engines must agree bit-for-bit across all{' '}
      <strong>{EQ.datasets.length} datasets</strong>—including <code>canada.json</code>, which is megabytes of
      floating-point coordinates where subtle parser disagreements usually hide. Result:{' '}
      <strong>{EQ.mismatches} mismatches</strong>.
      <Sidenote n={2}>
        Test bed: {ENV.toolchain['cpu.brand']} ({ENV.toolchain['cpu.logical']} logical cores), OpenJDK{' '}
        {ENV.jvm['java.runtime.version']} (<code>{ENV.toolchain['jvm.flags']}</code>), Jackson{' '}
        {ENV.toolchain['jackson.version']}, simdjson {ENV.simdjson.version} running its{' '}
        <strong>{ENV.simdjson.active_implementation}</strong> AVX-512 kernel compiled with{' '}
        <code>{ENV.toolchain['native.tuning_flag']}</code>. JMH {ENV.toolchain['jmh.version']} (3 forks, 5
        warmup, 10 measurement iterations; ± values are 99.9% confidence half-widths).
      </Sidenote>
      {' '}The corpus pairs standard <code>simdjson-data</code> payloads <Cite ids={[8]} /> with a live NHTSA
      vPIC API response and a {num((69781988 / 1e6) | 0)} MB NDJSON feed built from EPA vehicle data{' '}
      <Cite ids={[9]} /> to mirror the automotive workload.
    </p>

    <H2 id="results">Throughput, zero-copy &amp; allocation</H2>
    <p>
      Aggregated over total corpus bytes divided by total time, zero-copy <code>simdjson</code> hits{' '}
      <strong>{mb(bestNative)} MB/s</strong> against <strong>{mb(bestJvm)} MB/s</strong> for Jackson streaming—a{' '}
      <strong>{aggregateSpeedup.toFixed(2)}×</strong> speedup. Document shape drives a wide spread, from{' '}
      <strong>{minSpeedup.toFixed(2)}×</strong> on <code>{minSpeedupDataset.replace('.json', '')}</code>{' '}
      (heavy string escapes kick simdjson off its fast path) to <strong>{maxSpeedup.toFixed(2)}×</strong> on{' '}
      <code>{maxSpeedupDataset.replace('.json', '')}</code> (dense floats where simdjson’s fast float parser
      dominates).
    </p>

    <Table
      n={1}
      caption="Single-threaded parse throughput (MB/s, ± 99.9% CI). Speedup compares zero-copy native against the fastest JVM engine on each file (always Jackson streaming)."
      columns={[
        { key: 'ds', label: 'Dataset' },
        { key: 'size', label: 'Size', numeric: true },
        { key: 'tree', label: 'Jackson tree', numeric: true },
        { key: 'stream', label: 'Jackson stream', numeric: true },
        { key: 'copy', label: 'JNI copy', numeric: true },
        { key: 'direct', label: 'JNI zero-copy', numeric: true },
        { key: 'sp', label: 'Speedup', numeric: true },
      ]}
      rows={datasets.map(name => {
        const row = throughput.per_dataset[name];
        const cell = (engine: string) => {
          const value = row.engines[engine];
          const error = value.mb_per_second_error_99ci;
          return error ? `${mb(value.mb_per_second)} ± ${mb(error)}` : mb(value.mb_per_second);
        };
        return {
          ds: name.replace('.json', ''),
          size: `${(row.bytes / 1e6).toFixed(1)} MB`,
          tree: cell('jackson-tree'),
          stream: cell('jackson-stream'),
          copy: cell('simdjson-jni-copy'),
          direct: cell('simdjson-jni-direct'),
          sp: `${row.speedup_vs_best_jvm_engine['simdjson-jni-direct'].toFixed(2)}x`,
        };
      })}
    />

    <H3>What zero-copy is actually worth</H3>
    <p>
      Direct buffers often get credited as the secret sauce behind JNI performance. Comparing the zero-copy
      bridge directly against the copying bridge puts that in perspective: the zero-copy premium runs from{' '}
      <strong>{pct(zeroCopy[zeroCopy.length - 1].gain)}</strong> to{' '}
      <strong>{pct(zeroCopy[0].gain)}</strong>. Because <code>memcpy</code> runs at tens of GB/s while parsing
      runs at 1–4 GB/s, skipping the copy matters most on the fastest-parsing files—yet the vast majority of the{' '}
      {aggregateSpeedup.toFixed(1)}× speedup comes from SIMD parsing itself, not avoiding the copy.
    </p>

    <Figure
      n={4}
      caption="Throughput gain of GetDirectBufferAddress over GetByteArrayElements on identical documents. Zero-copy is cheap to adopt and clearly worth having, but it is a few-percent polish on top of an algorithmic win."
    >
      <BarChart
        title="Zero-copy premium by document"
        sub="% faster than the copying JNI bridge"
        unit="faster"
        labelWidth={150}
        data={zeroCopy.map((row, index) => ({
          label: row.name.replace('.json', ''),
          value: row.gain * 100,
          display: `+${pct(row.gain)}`,
          subject: index === 0,
          note: `${mb(row.copy)} → ${mb(row.direct)} MB/s`,
        }))}
      />
    </Figure>

    <H3>The real operational prize: allocation</H3>
    <p>
      Throughput headlines the benchmark, but heap allocation is what decides how a JVM service ages under
      sustained traffic. Across the corpus, Jackson’s tree parser allocates{' '}
      <strong>{(allocationMean('jackson-tree', 'alloc_bytes_per_op') / 1e6).toFixed(1)} MB</strong> of Java
      heap per parse ({allocationMean('jackson-tree', 'alloc_bytes_per_input_byte').toFixed(1)} bytes per input
      byte), triggering {allocationMean('jackson-tree', 'gc_count').toFixed(0)} garbage collections in the
      measurement window. Zero-copy <code>simdjson</code> allocates{' '}
      <strong>{allocationMean('simdjson-jni-direct', 'alloc_bytes_per_op').toFixed(0)} bytes</strong>—a
      constant handle independent of file size—and <strong>zero</strong> GCs. That is roughly a{' '}
      <strong>
        {num(Math.round(allocationMean('jackson-tree', 'alloc_bytes_per_op') / allocationMean('simdjson-jni-direct', 'alloc_bytes_per_op') / 1000) * 1000)}
        :1
      </strong>{' '}
      allocation reduction.
    </p>

    <Table
      n={2}
      caption="Java heap allocated per parse (JMH gc profiler, corpus mean)."
      columns={[
        { key: 'engine', label: 'Engine' },
        { key: 'perop', label: 'Heap / parse', numeric: true },
        { key: 'perbyte', label: 'Bytes / input byte', numeric: true },
        { key: 'gc', label: 'GC events', numeric: true },
      ]}
      rows={ENGINES.map(engine => ({
        engine: LABEL[engine],
        perop: allocationMean(engine, 'alloc_bytes_per_op') > 1000
          ? `${(allocationMean(engine, 'alloc_bytes_per_op') / 1e6).toFixed(1)} MB`
          : `${allocationMean(engine, 'alloc_bytes_per_op').toFixed(0)} B`,
        perbyte: allocationMean(engine, 'alloc_bytes_per_input_byte') > 1
          ? allocationMean(engine, 'alloc_bytes_per_input_byte').toFixed(1)
          : allocationMean(engine, 'alloc_bytes_per_input_byte').toExponential(1),
        gc: allocationMean(engine, 'gc_count').toFixed(0),
        highlight: engine === 'simdjson-jni-direct',
      }))}
    />

    <H2 id="tail">The tail prediction that failed</H2>
    <p>
      Over a 256-record NDJSON batch of real EPA vehicle entries (hundreds of thousands of JMH{' '}
      <code>SampleTime</code> observations), p99 latency drops from{' '}
      <strong>{latency['jackson-stream'].p99_micros.toFixed(0)} µs</strong> to{' '}
      <strong>{latency['simdjson-jni-direct'].p99_micros.toFixed(0)} µs</strong>—a{' '}
      {(latency['jackson-stream'].p99_micros / latency['simdjson-jni-direct'].p99_micros).toFixed(1)}×
      reduction, mirrored at p99.9.
    </p>

    <Table
      n={3}
      caption="Per-batch parse latency in microseconds (256-record EPA vehicle NDJSON batch, JMH SampleTime)."
      columns={[
        { key: 'engine', label: 'Engine' },
        { key: 'p50', label: 'p50', numeric: true },
        { key: 'p90', label: 'p90', numeric: true },
        { key: 'p99', label: 'p99', numeric: true },
        { key: 'p999', label: 'p99.9', numeric: true },
        { key: 'ratio', label: 'p99 / p50', numeric: true },
      ]}
      rows={ENGINES.map(engine => {
        const row = latency[engine];
        return {
          engine: LABEL[engine],
          p50: `${row.p50_micros.toFixed(1)} µs`,
          p90: `${row.p90_micros.toFixed(1)} µs`,
          p99: `${row.p99_micros.toFixed(1)} µs`,
          p999: `${row.p99_9_micros.toFixed(1)} µs`,
          ratio: `${(row.p99_micros / row.p50_micros).toFixed(2)}×`,
          highlight: engine === 'simdjson-jni-direct',
        };
      })}
    />

    <Note label="A clean null result">
      <p>
        I predicted that eliminating GC pauses would also <em>tighten</em> the latency distribution. The p99/p50
        column disproves it: <strong>{(latency['jackson-stream'].p99_micros / latency['jackson-stream'].p50_micros).toFixed(2)}×</strong>{' '}
        for Jackson streaming versus{' '}
        <strong>{(latency['simdjson-jni-direct'].p99_micros / latency['simdjson-jni-direct'].p50_micros).toFixed(2)}×</strong>{' '}
        for zero-copy native. The entire distribution shifted left proportionally; relative jitter stayed
        identical, pointing to OS scheduling, clock frequency, and cache noise rather than allocation.
      </p>
    </Note>

    <H2 id="pipeline">Where the bottleneck moved</H2>
    <p>
      Speeding up parsing only matters until something else dominates. Benchmarking three nested variants of the
      full {num(SUM.E_pipeline_share.batch_records)}-record vehicle pipeline—scan only, scan + typed record
      mapping, and full validation—shows the bottleneck relocating cleanly:
    </p>

    <Table
      n={4}
      caption="Stage breakdown across a 4,096-record EPA vehicle pipeline. Because Jackson tokenizes separately while simdjson On Demand fuses scanning with extraction, compare full-pipeline totals across families."
      columns={[
        { key: 'engine', label: 'Engine' },
        { key: 'full', label: 'Full pipeline', numeric: true },
        { key: 'parse', label: 'Parse', numeric: true },
        { key: 'map', label: 'Map', numeric: true },
        { key: 'validate', label: 'Validate', numeric: true },
        { key: 'mbps', label: 'MB/s', numeric: true },
      ]}
      rows={Object.keys(pipeline).map(engine => {
        const row = pipeline[engine];
        const share = row.stage_share_of_full;
        return {
          engine: LABEL[engine],
          full: `${(row.measured_variants_micros.full.mean_micros / 1000).toFixed(1)} ms`,
          parse: pct(share.parse_scan),
          map: pct(share.map_to_listing),
          validate: pct(share.validate),
          mbps: mb(row.full_pipeline_mb_per_second),
          highlight: engine === 'simdjson-jni-direct',
        };
      })}
    />

    <p>
      Under Jackson tree, parsing eats{' '}
      <strong>{pct(pipeline['jackson-tree'].stage_share_of_full.parse_scan, 0)}</strong> of wall time—nothing
      else is worth touching. Under zero-copy <code>simdjson</code>, end-to-end throughput jumps from{' '}
      {mb(pipeline['jackson-tree'].full_pipeline_mb_per_second)} to{' '}
      <strong>{mb(pipeline['simdjson-jni-direct'].full_pipeline_mb_per_second)} MB/s</strong>, parsing drops to{' '}
      {pct(pipeline['simdjson-jni-direct'].stage_share_of_full.parse_scan, 0)}, and{' '}
      <strong>object mapping ({pct(pipeline['simdjson-jni-direct'].stage_share_of_full.map_to_listing, 0)})</strong>{' '}
      becomes the new bottleneck.
    </p>

    <Figure
      n={5}
      caption={`Multi-threaded scaling on the 256-record NDJSON batch (${ENV.toolchain['cpu.logical']} logical cores). Thread-local native parsers introduce zero lock contention: zero-copy hits ${(scaling['simdjson-jni-direct']['16'].mb_per_second / 1000).toFixed(1)} GB/s at 16 threads (${scaling['simdjson-jni-direct']['16'].scaling_vs_1_thread.toFixed(1)}×) vs. ${(scaling['jackson-stream']['16'].mb_per_second / 1000).toFixed(1)} GB/s (${scaling['jackson-stream']['16'].scaling_vs_1_thread.toFixed(1)}×) for Jackson streaming.`}
    >
      <GroupedBarChart
        title="Throughput by thread count"
        sub="MB/s on the 256-record NDJSON batch"
        unit="MB/s"
        groups={THREADS.map(t => `${t} thread${t === '1' ? '' : 's'}`)}
        series={[
          { key: 'jackson-stream', label: 'Jackson streaming' },
          { key: 'simdjson-jni-direct', label: 'simdjson zero-copy' },
        ].map(series => {
          const values = THREADS.map(t => scaling[series.key][t].mb_per_second);
          return {
            label: series.label,
            values,
            displays: values.map(v => mb(v)),
          };
        })}
      />
    </Figure>

    <H2 id="limits">When JNI is worth the weight</H2>
    <ul>
      <li><strong>One CPU family, tuned natively:</strong> these runs exercised AVX-512 on an {ENV.toolchain['cpu.brand']} with <code>-march=native</code> (which the JVM does not get). ARM64 NEON will shift both the speedup and the zero-copy premium.</li>
      <li><strong>Flat extraction only:</strong> returning deep, pointer-chasing Java object graphs across JNI would reintroduce crossing overhead and heap allocation.</li>
      <li><strong>Operational tax:</strong> JNI means shipping native binaries per architecture, translating C++ errors cleanly into Java exceptions instead of segfaults, and managing off-heap lifetimes strictly. When parsing is {pct(pipeline['jackson-tree'].stage_share_of_full.parse_scan, 0)} of your pipeline, that trade pays for itself immediately. When parsing is 5% of your service, stay in pure Java.</li>
    </ul>

    <References refs={SIMD_REFS} bibtex={SIMD_BIBTEX} />
  </Article>
);

export default BlogSimdjson;
