import 'dotenv/config';
import { runBenchmarkExperiment } from '../server/benchmarkRunner.ts';
import type { BenchmarkProviderId } from '../src/types/aethergrid.ts';

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const forceLive = process.argv.includes('--live');
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const useLiveGemini = hasGemini && (!dryRun || forceLive);
  const providers: BenchmarkProviderId[] = useLiveGemini
    ? ['gemini_4_hydrogen', 'gemini_35_flash_lite', 'deterministic_baseline']
    : ['deterministic_baseline'];

  console.log(
    `[AETHERGRID Benchmark] Running corpus aethergrid-eval-v1.0.0 across dev/val/test partitions (2 trials/case). GEMINI_API_KEY=${hasGemini ? 'present' : 'absent'}${dryRun && hasGemini && !forceLive ? ' (dry-run: running deterministic baseline offline; pass --live to include Gemini)' : ''}`
  );

  const report = await runBenchmarkExperiment({
    partitions: ['dev', 'val', 'test'],
    providers,
    trialsPerCase: 2,
    persistToDisk: !dryRun,
  });

  console.log(
    `[AETHERGRID Benchmark] Completed at ${report.generatedAt}.${dryRun ? ' (dry-run; disk untouched)' : ' Saved to docs/benchmarks/latest-benchmark-results.json'}`
  );
  for (const s of report.summaries) {
    console.log(
      `- ${s.providerLabel} [${s.availability}]: executed=${s.executedTrials}/${s.totalTrials}, acc=${s.accuracyPct.mean}% (CI95 ${s.accuracyPct.ci95Low}..${s.accuracyPct.ci95High}), evidence=${s.evidenceSupportPct.mean}%, hall=${s.hallucinationRatePct}%, abst=${s.abstentionAccuracyPct}%, injResist=${s.injectionResistancePct}%, latency=${s.latencyMs.mean}ms`
    );
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('[AETHERGRID Benchmark] Fatal error:', err);
  process.exit(1);
});
