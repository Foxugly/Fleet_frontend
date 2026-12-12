import { BoxData, NeedRestart } from '../../shared/fleet/source-data';

/**
 * Services needrestart never restarts on its own on the box (OPERATIONS.md §3.29,
 * `/etc/needrestart/conf.d/foxugly-no-auto-restart.conf`): Redis and PostgreSQL wait for a
 * manual restart in a quiet window. Same patterns as that file's `override_rc`.
 */
const MANUAL_RESTART = [/^redis-server\.service$/, /^postgresql/];

export function isManualRestart(service: string): boolean {
  return MANUAL_RESTART.some((re) => re.test(service));
}

/** « Mises à jour en attente »: what waits on the box, in numbers. */
export interface PendingSummary {
  security: number;
  other: number;
  /** reboot-required file present, or a newer kernel installed. */
  reboot: boolean;
  rebootPkgs: number;
  /** Null when the needrestart timer is not installed (nothing known). */
  kernel: NeedRestart['kernel'] | null;
  restart: number;
  /** Services of the restart list never auto-restarted (Redis, PostgreSQL). */
  manual: string[];
  /** Nothing pending at all. */
  clear: boolean;
}

export function pendingSummary(d: BoxData): PendingSummary {
  const security = d.apt.filter((p) => p.security).length;
  const other = d.apt.length - security;
  const nr = d.needrestart ?? null;
  const services = nr?.services ?? [];
  const reboot = d.reboot_required || nr?.kernel === 'pending';
  return {
    security,
    other,
    reboot,
    rebootPkgs: d.reboot_pkgs.length,
    kernel: nr?.kernel ?? null,
    restart: services.length,
    manual: services.filter(isManualRestart),
    clear: !security && !other && !reboot && !services.length,
  };
}
