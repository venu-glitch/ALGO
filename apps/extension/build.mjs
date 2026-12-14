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
    'src/manager.ts',
  ],
  bundle: true,
  format: 'iife',
  target: 'chrome114',
  outdir: distDir,
  sourcemap: false,
});

fs.copyFileSync('public/manifest.json', path.join(distDir, 'manifest.json'));
fs.copyFileSync('public/popup.html', path.join(distDir, 'popup.html'));
fs.copyFileSync('public/manager.html', path.join(distDir, 'manager.html'));
fs.copyFileSync('public/algo-theme.css', path.join(distDir, 'algo-theme.css'));
if (fs.existsSync('public/icons')) {
  fs.cpSync('public/icons', path.join(distDir, 'icons'), { recursive: true });
}
console.log('ALGO Chrome/Edge MV3 extension built to apps/extension/dist');
