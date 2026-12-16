import React from 'react';
import Article, { H2, H3, Note, Sidenote } from './post/Article';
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
  { id: 'boundary', label: 'The JNI boundary and its cost' },
  { id: 'honest', label: 'Making the benchmark honest' },
  { id: 'results', label: 'Throughput, zero-copy, and allocation' },
  { id: 'tail', label: 'Tail latency and a failed prediction' },
  { id: 'pipeline', label: 'Pipeline shares and scaling' },
  { id: 'limits', label: 'When JNI is worth it' },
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
    <H2 id="why-simd">Why scalar JSON parsers stall</H2>
    <p>
      At Porsche Informatik I worked on a Java platform ingesting vehicle data feeds across Volkswagen Group
      brands. Turning raw JSON bytes into objects spent enough CPU that we moved the parser into a C++ module
      called over JNI. Those internal numbers cannot be published, so I rebuilt the same bridge on public
      datasets and a reproducible JMH harness to measure what the JNI boundary costs directly.
    </p>
    <p>
      A standard JSON parser walks bytes one at a time, branching on each character and often allocating objects
      as it goes. Because the position of the next quote, comma, or colon comes from the input data, the CPU’s
      branch predictor has little to learn, and JSON triggers a branch every few bytes. Tree parsers also
      allocate a heap node for every value, creating sustained work for the garbage collector.
    </p>
    <p>
      <code>simdjson</code> restructures stage one into straight-line vector operations <Cite ids={[1]} />.
      Instead of testing bytes individually, it loads 32 or 64 bytes into a SIMD register and builds bitmasks for
      quotes and structural characters in parallel. A carry-less multiply computes a prefix-XOR over the quote
      bitmask to mark every byte inside a string, clearing structural characters that sit inside quotes without a
      single per-byte branch.
      <Sidenote n={1}>
        The same vector approach validates UTF-8 across the input in well under one instruction per byte{' '}
        <Cite ids={[2]} />.
      </Sidenote>
    </p>

    <Figure
      n={1}
      caption="Stage-1 SIMD byte classification. Prefix-XOR over the unescaped-quote mask identifies interior string bytes and strips structural characters inside quotes, producing the structural index with no per-byte branches."
    >
      <ClassificationFigure />
    </Figure>

    <H2 id="boundary">The JNI boundary and its cost</H2>
    <p>
      JNI gives Java two ways to pass bytes to native C++ code <Cite ids={[4]} />. Passing a managed{' '}
      <code>byte[]</code> through <code>GetByteArrayElements</code> allows the JVM to copy the whole array so the
      garbage collector remains free to relocate heap objects while native code runs. Allocating with{' '}
      <code>ByteBuffer.allocateDirect</code> places the bytes off-heap where the collector cannot move them, and{' '}
      <code>GetDirectBufferAddress</code> hands C++ that raw pointer directly.
    </p>

    <Figure
      n={2}
      caption="Off-heap direct buffer vs. managed byte[]. On this OpenJDK 21 runtime, GetByteArrayElements returned isCopy = true at every payload size tested from 16 B to 8 MiB."
    >
      <MemoryFigure />
    </Figure>

    <Code language="java" file="src/main/java/dev/yll/simdjsonjni/SimdJson.java">{JAVA_SIDE}</Code>
    <Code language="cpp" file="native/simdjson_jni.cpp">{NATIVE_SIDE}</Code>

    <H3>Cost model and call frequency</H3>
    <p>
      Let <M>n</M> be the payload size in bytes, <M>{'B_{\\text{java}}'}</M> and{' '}
      <M>{'B_{\\text{parse}}'}</M> the two parsers’ bandwidths, and <M>C</M> the fixed cost of a single JNI call:
    </p>
    <Eq>{String.raw`T_{\text{java}}(n) = \frac{n}{B_{\text{java}}} \qquad T_{\text{direct}}(n) = C + \frac{n}{B_{\text{parse}}} \qquad \Longrightarrow \qquad n^{*} = \frac{C}{\frac{1}{B_{\text{java}}} - \frac{1}{B_{\text{parse}}}}`}</Eq>
    <p>
      In JMH, an empty JNI call averages <M>{`${crossingNanos.toFixed(2)}\\ \\text{ns}`}</M> (against{' '}
      <M>{`${javaCallNanos.toFixed(2)}\\ \\text{ns}`}</M> for a plain Java call). Plugging in our measured
      aggregate bandwidths (<M>{`${mb(bestJvm)}`}</M> and <M>{`${mb(bestNative)}\\ \\text{MB/s}`}</M>) yields a
      break-even payload around {breakEvenBytes.toFixed(0)} bytes. For any realistic document, a single crossing
      costs almost nothing.
    </p>
    <p>
      Call frequency is what makes JNI expensive. Entering native code once per 4,096-record batch spends{' '}
      {pct(amortization.crossing_share_of_pipeline_batch_api, 4)} of total pipeline time on the boundary.
      Entering native code once per extracted field ({num(amortization.crossings_per_batch_if_one_per_field)}{' '}
      crossings) spends {amortization.crossing_overhead_micros_if_one_per_field.toFixed(0)} µs, or{' '}
      {pct(amortization.crossing_share_of_pipeline_if_one_per_field)} of the entire pipeline, just crossing back
      and forth:
    </p>

    <Figure
      n={3}
      caption="JNI overhead across four API granularities on the 4,096-record EPA vehicle pipeline (10.15 ns per crossing, 4.59 ms full pipeline)."
    >
      <AmortizationFigure />
    </Figure>

    <Note label="API shape over JNI overhead">
      <p>
        At {crossingNanos.toFixed(1)} ns per call, crossing into native code once per request or once per batch
        is negligible, while crossing once per field adds up quickly. The design constraint sits in how the API
        batches work across the boundary.
      </p>
    </Note>

    <H2 id="honest">Making the benchmark honest</H2>
    <p>
      <code>simdjson</code>’s On Demand API parses lazily: handing it a buffer without reading values skips most
      of the work and inflates reported throughput. To force all four engines to do identical work, the harness
      requires every engine to compute the same 64-bit FNV-1a checksum in document order over every container
      boundary, key and unescaped string UTF-8 length, <code>int64</code> integer bits, raw IEEE-754 double bits,
      booleans, and nulls.
    </p>
    <p>
      Before any timing begins, all four engines must match bit-for-bit across all {EQ.datasets.length} datasets,
      including <code>canada.json</code> (several megabytes of floating-point coordinates where float parsers
      often disagree). Every dataset matched with {EQ.mismatches} mismatches.
      <Sidenote n={2}>
        Hardware and toolchain: {ENV.toolchain['cpu.brand']} ({ENV.toolchain['cpu.logical']} logical cores),
        OpenJDK {ENV.jvm['java.runtime.version']} (<code>{ENV.toolchain['jvm.flags']}</code>), Jackson{' '}
        {ENV.toolchain['jackson.version']}, and simdjson {ENV.simdjson.version} running its{' '}
        {ENV.simdjson.active_implementation} AVX-512 kernel compiled with{' '}
        <code>{ENV.toolchain['native.tuning_flag']}</code>. JMH {ENV.toolchain['jmh.version']} ran 3 forks, 5
        warmup iterations, and 10 measurement iterations; ± values are 99.9% confidence half-widths.
      </Sidenote>
      {' '}The benchmark combines the standard <code>simdjson-data</code> corpus <Cite ids={[8]} /> with a live
      NHTSA vPIC API response and a {num((69781988 / 1e6) | 0)} MB NDJSON vehicle feed built from EPA data{' '}
      <Cite ids={[9]} />.
    </p>

    <H2 id="results">Throughput, zero-copy, and allocation</H2>
    <p>
      Weighted by total bytes divided by total time across the corpus, zero-copy <code>simdjson</code> reaches{' '}
      {mb(bestNative)} MB/s compared with {mb(bestJvm)} MB/s for Jackson streaming, a factor of{' '}
      {aggregateSpeedup.toFixed(2)}. Per-file speedups span from {minSpeedup.toFixed(2)}× on{' '}
      <code>{minSpeedupDataset.replace('.json', '')}</code> (dense escape sequences push simdjson off its fast
      string path) to {maxSpeedup.toFixed(2)}× on <code>{maxSpeedupDataset.replace('.json', '')}</code> (heavy
      floating-point numbers where simdjson’s float parser pulls far ahead).
    </p>

    <Table
      n={1}
      caption="Single-threaded parse throughput (MB/s, ± 99.9% CI). Speedup compares zero-copy native against the faster JVM engine on each document (Jackson streaming in every case)."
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

    <H3>What zero-copy contributes</H3>
    <p>
      Direct buffers are often credited as the main reason native bridges are fast. Comparing the zero-copy
      bridge directly against the copying bridge shows a smaller effect: +{pct(zeroCopy[zeroCopy.length - 1].gain)}{' '}
      to +{pct(zeroCopy[0].gain)}. Since <code>memcpy</code> runs at tens of GB/s while JSON parsing runs at
      1–4 GB/s, the copy is a small fraction of parse time on most payloads and grows only on the fastest-parsing
      files. Direct buffers are cheap to adopt and worth using, though the bulk of the{' '}
      {aggregateSpeedup.toFixed(1)}× speedup comes from SIMD parsing itself.
    </p>

    <Figure
      n={4}
      caption="Throughput gain of GetDirectBufferAddress over GetByteArrayElements on identical documents."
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

    <H3>Heap allocation</H3>
    <p>
      Allocation separates the engines far more sharply than throughput. Averaged over the corpus, Jackson’s tree
      parser allocates {(allocationMean('jackson-tree', 'alloc_bytes_per_op') / 1e6).toFixed(1)} MB of Java heap
      per parse ({allocationMean('jackson-tree', 'alloc_bytes_per_input_byte').toFixed(1)} bytes per input byte),
      causing {allocationMean('jackson-tree', 'gc_count').toFixed(0)} garbage collections during measurement.
      Zero-copy <code>simdjson</code> allocates{' '}
      {allocationMean('simdjson-jni-direct', 'alloc_bytes_per_op').toFixed(0)} bytes per parse (a fixed handle
      regardless of payload size) and zero garbage collections, roughly a{' '}
      {num(Math.round(allocationMean('jackson-tree', 'alloc_bytes_per_op') / allocationMean('simdjson-jni-direct', 'alloc_bytes_per_op') / 1000) * 1000)}
      :1 drop in heap traffic.
    </p>

    <Table
      n={2}
      caption="Java heap allocated per parse (JMH gc profiler, averaged across the corpus)."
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

    <H2 id="tail">Tail latency and a failed prediction</H2>
    <p>
      Over a fixed 256-record NDJSON batch of EPA vehicle entries (hundreds of thousands of JMH{' '}
      <code>SampleTime</code> samples), p99 drops from {latency['jackson-stream'].p99_micros.toFixed(0)} µs to{' '}
      {latency['simdjson-jni-direct'].p99_micros.toFixed(0)} µs, a{' '}
      {(latency['jackson-stream'].p99_micros / latency['simdjson-jni-direct'].p99_micros).toFixed(1)}×
      reduction, with p99.9 falling by a similar factor.
    </p>

    <Table
      n={3}
      caption="Per-batch parse latency in microseconds over 256 EPA vehicle NDJSON records (JMH SampleTime)."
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

    <Note label="A prediction that did not hold">
      <p>
        I expected zero allocation to tighten the shape of the latency distribution as well as shifting it down,
        since no collection can interrupt a parse mid-flight. The p99/p50 ratios say otherwise:{' '}
        {(latency['jackson-stream'].p99_micros / latency['jackson-stream'].p50_micros).toFixed(2)}× for Jackson
        streaming against{' '}
        {(latency['simdjson-jni-direct'].p99_micros / latency['simdjson-jni-direct'].p50_micros).toFixed(2)}×
        for zero-copy native. Everything sped up in proportion, leaving scheduling, frequency scaling, and cache
        effects as the likely sources of the remaining variance.
      </p>
    </Note>

    <H2 id="pipeline">Pipeline shares and scaling</H2>
    <p>
      To see whether parsing stopped being the bottleneck downstream, the harness benchmarks three nested stages
      over the {num(SUM.E_pipeline_share.batch_records)}-record vehicle batch (scan only, scan plus mapping into
      typed records, and full validation) and differences them:
    </p>

    <Table
      n={4}
      caption="Stage shares across a 4,096-record EPA vehicle pipeline. Jackson tokenizes before extraction while simdjson On Demand fuses scanning and field reads, so full-pipeline totals are the directly comparable column."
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
      With Jackson tree, parsing accounts for {pct(pipeline['jackson-tree'].stage_share_of_full.parse_scan, 0)}{' '}
      of the pipeline. Moving to zero-copy <code>simdjson</code> raises full-pipeline throughput from{' '}
      {mb(pipeline['jackson-tree'].full_pipeline_mb_per_second)} MB/s to{' '}
      {mb(pipeline['simdjson-jni-direct'].full_pipeline_mb_per_second)} MB/s, drops parsing to{' '}
      {pct(pipeline['simdjson-jni-direct'].stage_share_of_full.parse_scan, 0)}, and makes mapping into typed Java
      records ({pct(pipeline['simdjson-jni-direct'].stage_share_of_full.map_to_listing, 0)}) the largest stage.
    </p>

    <Figure
      n={5}
      caption={`Multi-threaded scaling on the 256-record NDJSON batch (${ENV.toolchain['cpu.logical']} logical cores). Thread-local native parsers avoid shared locks: zero-copy reaches ${(scaling['simdjson-jni-direct']['16'].mb_per_second / 1000).toFixed(1)} GB/s at 16 threads (${scaling['simdjson-jni-direct']['16'].scaling_vs_1_thread.toFixed(1)}×) against ${(scaling['jackson-stream']['16'].mb_per_second / 1000).toFixed(1)} GB/s (${scaling['jackson-stream']['16'].scaling_vs_1_thread.toFixed(1)}×) for Jackson streaming.`}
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

    <H2 id="limits">When JNI is worth it</H2>
    <p>
      These runs come from one machine ({ENV.toolchain['cpu.brand']}) exercising simdjson’s{' '}
      {ENV.simdjson.active_implementation} kernel built with <code>-march=native</code>, an advantage the JVM
      does not share. An ARM64 host takes the NEON path and will shift both overall speedup and the zero-copy
      premium.
    </p>
    <p>
      The bridge also performs flat field extraction rather than returning nested Java object graphs across JNI,
      where per-node crossing overhead and allocation would come back quickly. JNI also adds operational
      overhead: shipping per-architecture native binaries, converting native parse errors into Java exceptions
      rather than segfaults, and managing off-heap lifetimes. When parsing is{' '}
      {pct(pipeline['jackson-tree'].stage_share_of_full.parse_scan, 0)} of your pipeline, that trade is
      straightforward. When parsing is five percent of it, stay in Java.
    </p>

    <References refs={SIMD_REFS} bibtex={SIMD_BIBTEX} />
  </Article>
);

export default BlogSimdjson;
