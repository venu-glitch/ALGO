import { formatBenchmarkMarkdown, runBenchmark } from './index.js';

const report = runBenchmark();
console.log(formatBenchmarkMarkdown(report));
