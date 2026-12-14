import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const extRoot = path.resolve(__dirname, '..');

describe('mobile browser extension targets (v8.1)', () => {
  it('generates Chrome/Kiwi, Firefox Android, and iOS/macOS Safari manifests with mobile hosts and icons', () => {
    const targets = ['dist', 'dist-firefox', 'dist-safari'];
    for (const dir of targets) {
      const full = path.join(extRoot, dir);
      const manifest = JSON.parse(fs.readFileSync(path.join(full, 'manifest.json'), 'utf8'));

      expect(manifest.manifest_version).toBe(3);
      expect(manifest.host_permissions).toContain('https://m.youtube.com/*');
      expect(manifest.host_permissions).toContain('https://m.instagram.com/*');
      expect(manifest.host_permissions).toContain('https://m.facebook.com/*');
      expect(manifest.host_permissions).toContain('https://m.tiktok.com/*');

      expect(fs.existsSync(path.join(full, 'icons/icon16.png'))).toBe(true);
      expect(fs.existsSync(path.join(full, 'icons/icon48.png'))).toBe(true);
      expect(fs.existsSync(path.join(full, 'icons/icon128.png'))).toBe(true);
      expect(fs.existsSync(path.join(full, 'popup.js'))).toBe(true);
      expect(fs.existsSync(path.join(full, 'manager.js'))).toBe(true);
    }

    const ff = JSON.parse(fs.readFileSync(path.join(extRoot, 'dist-firefox/manifest.json'), 'utf8'));
    expect(ff.browser_specific_settings?.gecko?.id).toBe('algo@yourfeed.app');
    expect(ff.browser_specific_settings?.gecko_android?.strict_min_version).toBeTruthy();
    expect(ff.background?.scripts).toEqual(['background.js']);

    const safari = JSON.parse(fs.readFileSync(path.join(extRoot, 'dist-safari/manifest.json'), 'utf8'));
    expect(safari.background?.service_worker).toBe('background.js');
    expect(safari.background?.persistent).toBe(false);
  });
});
