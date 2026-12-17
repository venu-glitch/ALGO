import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';

const distChrome = path.resolve('dist');
const distFirefox = path.resolve('dist-firefox');
const distSafari = path.resolve('dist-safari');

for (const dir of [distChrome, distFirefox, distSafari]) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

const isDevBuild = process.argv.includes('--dev') || process.env.ALGO_BUILD_MODE === 'dev';

const entryPoints = [
  'src/background.ts',
  'src/youtube-content.ts',
  'src/social-content.ts',
  'src/popup.ts',
  'src/manager.ts',
];
if (isDevBuild) {
  entryPoints.push('src/algo-bridge.ts');
}

await esbuild.build({
  entryPoints,
  bundle: true,
  format: 'iife',
  target: ['chrome114', 'firefox120', 'safari16'],
  outdir: distChrome,
  sourcemap: false,
});

const staticFiles = ['popup.html', 'manager.html', 'algo-theme.css'];
const baseManifest = JSON.parse(fs.readFileSync('public/manifest.json', 'utf8'));

if (isDevBuild) {
  baseManifest.host_permissions = Array.from(
    new Set([
      ...(baseManifest.host_permissions || []),
      'http://localhost:4000/*',
      'http://localhost:5173/*',
    ]),
  );
  baseManifest.content_scripts = [
    ...(baseManifest.content_scripts || []),
    {
      matches: ['http://localhost:5173/*'],
      js: ['algo-bridge.js'],
      run_at: 'document_idle',
    },
  ];
}

function copyCommonAssets(targetDir) {
  if (targetDir !== distChrome) {
    for (const file of fs.readdirSync(distChrome)) {
      if (file.endsWith('.js')) {
        fs.copyFileSync(path.join(distChrome, file), path.join(targetDir, file));
      }
    }
  }
  for (const asset of staticFiles) {
    fs.copyFileSync(path.join('public', asset), path.join(targetDir, asset));
  }
  if (fs.existsSync('public/icons')) {
    fs.cpSync('public/icons', path.join(targetDir, 'icons'), { recursive: true });
  }
}

// 1. Chrome / Edge / Brave / Kiwi Android target
copyCommonAssets(distChrome);
fs.writeFileSync(
  path.join(distChrome, 'manifest.json'),
  JSON.stringify(baseManifest, null, 2) + '\n',
);

// 2. Firefox Android & Desktop target (Gecko MV3)
copyCommonAssets(distFirefox);
const firefoxManifest = {
  ...baseManifest,
  background: {
    scripts: ['background.js'],
  },
  options_ui: {
    page: 'manager.html',
    open_in_tab: true,
  },
  browser_specific_settings: {
    gecko: {
      id: 'algo@yourfeed.app',
      strict_min_version: '120.0',
    },
    gecko_android: {
      strict_min_version: '120.0',
    },
  },
};
delete firefoxManifest.options_page;
fs.writeFileSync(
  path.join(distFirefox, 'manifest.json'),
  JSON.stringify(firefoxManifest, null, 2) + '\n',
);

// 3. iOS & macOS Safari Web Extension target
copyCommonAssets(distSafari);
const safariManifest = {
  ...baseManifest,
  background: {
    service_worker: 'background.js',
    persistent: false,
  },
  options_ui: {
    page: 'manager.html',
    open_in_tab: true,
  },
};
fs.writeFileSync(
  path.join(distSafari, 'manifest.json'),
  JSON.stringify(safariManifest, null, 2) + '\n',
);

console.log(
  `Built ALGO DETOX v${baseManifest.version} extensions (${isDevBuild ? 'development' : 'production'} manifest):`,
);
console.log('  - Chrome / Edge / Kiwi Android -> apps/extension/dist');
console.log('  - Firefox Android & Desktop    -> apps/extension/dist-firefox');
console.log('  - iOS / macOS Safari           -> apps/extension/dist-safari');
