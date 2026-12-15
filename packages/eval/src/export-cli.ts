import path from 'node:path';
import { exportBenchmarkArtifacts } from './index.js';

const outDir = path.resolve(process.cwd(), 'exports');
const res = exportBenchmarkArtifacts(outDir);
console.log(
  `Exported ${res.totalCandidates} labeled multilingual candidates to:\n  - ${res.candidatesFile}\n  - ${res.scenariosFile}\n  - ${res.reportFile}`,
);
