import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';

const distDir = path.resolve('dist');
fs.mkdirSync(distDir, { recursive: true });

await esbuild.build({
  entryPoints: [
    'src/background.ts',
    'src/youtube-content.ts',
    'src/social-content.ts',
    'src/algo-bridge.ts',
    'src/popup.ts',
  ],
  bundle: true,
  format: 'iife',
  target: 'chrome114',
  outdir: distDir,
  sourcemap: false,
});

fs.copyFileSync('public/manifest.json', path.join(distDir, 'manifest.json'));
fs.copyFileSync('public/popup.html', path.join(distDir, 'popup.html'));
if (fs.existsSync('public/icons')) {
  fs.cpSync('public/icons', path.join(distDir, 'icons'), { recursive: true });
}
console.log('ALGO Chrome/Edge MV3 extension built to apps/extension/dist');
