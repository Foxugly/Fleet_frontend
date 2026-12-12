import { BoxData } from '../../shared/fleet/source-data';
import { isManualRestart, pendingSummary } from './box-pending';

const base = (over: Partial<BoxData> = {}): BoxData => ({
  apt: [],
  reboot_required: false,
  reboot_pkgs: [],
  failed_units: [],
  disk: { mount: '/', used_pct: 10 },
  memory: { total_mb: 8000, available_mb: 4000 },
  ...over,
});

describe('isManualRestart', () => {
  it('flags Redis and PostgreSQL only (OPERATIONS §3.29)', () => {
    expect(isManualRestart('redis-server.service')).toBe(true);
    expect(isManualRestart('postgresql@16-main.service')).toBe(true);
    expect(isManualRestart('postgresql.service')).toBe(true);
    expect(isManualRestart('redis-server@x.service')).toBe(false);
    expect(isManualRestart('fleet-app-gunicorn.service')).toBe(false);
    expect(isManualRestart('nginx.service')).toBe(false);
  });
});

describe('pendingSummary', () => {
  it('is clear when nothing waits', () => {
    const s = pendingSummary(base({ needrestart: { services: [], kernel: 'current', checked_at: 'x' } }));
    expect(s.clear).toBe(true);
    expect(s.kernel).toBe('current');
  });

  it('counts security and other updates apart', () => {
    const s = pendingSummary(
      base({
        apt: [
          { package: 'a', version: '1', origin: 'noble-security', security: true },
          { package: 'b', version: '1', origin: 'noble-updates', security: false },
          { package: 'c', version: '1', origin: 'noble-updates', security: false },
        ],
      }),
    );
    expect([s.security, s.other, s.clear]).toEqual([1, 2, false]);
  });

  it('counts a pending kernel as a reboot and lists manual restarts', () => {
    const s = pendingSummary(
      base({
        reboot_pkgs: ['linux-image'],
        needrestart: {
          services: ['nginx.service', 'redis-server.service', 'postgresql@16-main.service'],
          kernel: 'pending',
          checked_at: 'x',
        },
      }),
    );
    expect(s.reboot).toBe(true);
    expect(s.rebootPkgs).toBe(1);
    expect(s.restart).toBe(3);
    expect(s.manual).toEqual(['redis-server.service', 'postgresql@16-main.service']);
  });

  it('knows nothing of the kernel without the needrestart timer', () => {
    const s = pendingSummary(base({ reboot_required: true, needrestart: null }));
    expect([s.kernel, s.reboot, s.restart]).toEqual([null, true, 0]);
  });
});
