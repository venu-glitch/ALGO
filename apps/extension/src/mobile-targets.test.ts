import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const extRoot = path.resolve(__dirname, '..');

const FORBIDDEN_PROD_PATTERNS = [
  /localhost/i,
  /127\.0\.0\.1/,
  /preview\.devinapps\.com/i,
  /algo--/i,
];

const ALLOWED_PROD_YOUTUBE_HOSTS = [
  'https://www.youtube.com/*',
  'https://m.youtube.com/*',
];

describe('production extension manifests & minimal permissions (Stage 3)', () => {
  it('ships minimal YouTube-only host_permissions, removes tabs, and forbids localhost/preview hosts', () => {
    const targets = ['dist', 'dist-firefox', 'dist-safari'];
    for (const dir of targets) {
      const full = path.join(extRoot, dir);
      const rawManifest = fs.readFileSync(path.join(full, 'manifest.json'), 'utf8');
      const manifest = JSON.parse(rawManifest);

      expect(manifest.manifest_version).toBe(3);

      // Minimal permissions: no broad "tabs" permission
      expect(manifest.permissions).toEqual(['storage', 'alarms']);
      expect(manifest.permissions).not.toContain('tabs');

      // Production host_permissions limited strictly to Chrome + YouTube MVP
      expect(manifest.host_permissions).toEqual(ALLOWED_PROD_YOUTUBE_HOSTS);

      // Experimental platforms moved to optional_host_permissions
      expect(manifest.optional_host_permissions).toContain('https://www.instagram.com/*');
      expect(manifest.optional_host_permissions).toContain('https://www.facebook.com/*');
      expect(manifest.optional_host_permissions).toContain('https://www.tiktok.com/*');

      // Content scripts in production target YouTube only
      expect(manifest.content_scripts).toHaveLength(1);
      expect(manifest.content_scripts[0].matches).toEqual(ALLOWED_PROD_YOUTUBE_HOSTS);
      expect(manifest.content_scripts[0].js).toEqual(['youtube-content.js']);

      // Never allow localhost, 127.0.0.1, or preview domains in production bundles
      for (const pattern of FORBIDDEN_PROD_PATTERNS) {
        expect(rawManifest).not.toMatch(pattern);
      }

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
