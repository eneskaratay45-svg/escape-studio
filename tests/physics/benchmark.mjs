import { performance } from "node:perf_hooks";
import { simulate, sample } from "../../src/engine/physics/index.ts";

// node tests/physics/benchmark.mjs on Node 24+ (built-in TypeScript support).
const results = [];
for (const count of [100, 500, 1000, 2000, 3000]) {
  const elapsed = [];
  let line;
  for (let pass = 0; pass <= 20; pass++) {
    const start = performance.now();
    line = simulate({count, seed: 7319, targetDuration: 60});
    if (pass) elapsed.push(performance.now() - start);
  }
  elapsed.sort((a, b) => a - b);
  results.push({
    rings: count,
    medianMs: Number(((elapsed[9]+elapsed[10])/2).toFixed(2)),
    durationSeconds: Number(line.duration.toFixed(3)),
    remaining: sample(line, line.duration).remaining,
    bounces: line.events.filter(event => event.type === "bounce").length,
    attempts: line.attempts
  });
}
console.table(results);

