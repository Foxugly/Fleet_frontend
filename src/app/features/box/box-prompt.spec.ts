import { BoxData } from '../../shared/fleet/source-data';
import { buildBoxPrompt, isBoxPromptSafe } from './box-prompt';

// Keys and params, so the tests read the structure without depending on the wording.
const t = (key: string, params?: object) => (params ? `${key} ${JSON.stringify(params)}` : key);

const data = (over: Partial<BoxData> = {}): BoxData => ({
  apt: [
    { package: 'jq', version: '1.7.1-3ubuntu0.24.04.3', origin: 'noble-updates,noble-security', security: true },
    { package: 'vim', version: '2:9.1-2', origin: 'noble-updates', security: false },
    {
      package: 'libssl3t64',
      version: '3.0.13-0ubuntu3.17',
      origin: 'noble-security',
      security: true,
      from_version: '3.0.13-0ubuntu3.16',
    },
  ],
  reboot_required: false,
  reboot_pkgs: [],
  failed_units: [],
  disk: { mount: '/', used_pct: 42 },
  memory: { total_mb: 8000, available_mb: 3000 },
  ...over,
});

describe('buildBoxPrompt', () => {
  it('lists exactly the upgradable packages, security first, and installs only them', () => {
    const text = buildBoxPrompt(data(), t)!;
    const lines = text.split('\n').filter((l) => l.startsWith('- '));
    expect(lines).toEqual([
      '- `jq` 1.7.1-3ubuntu0.24.04.3 (noble-updates,noble-security) — box.prompt.security',
      '- `libssl3t64` 3.0.13-0ubuntu3.16 → 3.0.13-0ubuntu3.17 (noble-security) — box.prompt.security',
      '- `vim` 2:9.1-2 (noble-updates)',
    ]);
    expect(text).toContain('box.prompt.intro {"n":3}');
    expect(text).toContain('box.prompt.steps {"packages":"jq libssl3t64 vim"}');
    expect(text).toContain('box.prompt.restart');
    expect(text).not.toContain('box.prompt.pending');
  });

  it('names the services that already wait for a restart', () => {
    const text = buildBoxPrompt(
      data({ needrestart: { services: ['nginx.service', 'postgresql@16-main.service'], kernel: 'current', checked_at: '' } }),
      t,
    )!;
    expect(text).toContain('box.prompt.pending {"services":"`nginx.service`, `postgresql@16-main.service`"}');
  });

  it('offers nothing when there is nothing to upgrade', () => {
    expect(buildBoxPrompt(data({ apt: [] }), t)).toBeNull();
  });

  it.each([
    ['a package name', { package: 'jq; rm -rf /' }],
    ['a version', { version: '1.0 `id`' }],
    ['an origin', { origin: 'noble updates' }],
    ['a from version', { from_version: '$(id)' }],
  ])('refuses %s with an unexpected shape', (_label, over) => {
    const d = data();
    d.apt[1] = { ...d.apt[1], ...over };
    expect(isBoxPromptSafe(d)).toBe(false);
    expect(buildBoxPrompt(d, t)).toBeNull();
  });

  it('refuses a service name with an unexpected shape', () => {
    const d = data({ needrestart: { services: ['x.service; reboot'], kernel: 'current', checked_at: '' } });
    expect(buildBoxPrompt(d, t)).toBeNull();
  });
});
