import { AptUpgrade, BoxData } from '../../shared/fleet/source-data';

/** The translate function the prompt is built with (Transloco's, in the UI language). */
export type Translate = (key: string, params?: object) => string;

// Everything below comes from `apt list --upgradable` and needrestart on the box, through the
// API: it is checked before it enters a prompt that Claude Code will execute over SSH as root.
const PACKAGE_RE = /^[a-z0-9][a-z0-9+.-]{0,127}$/;
const VERSION_RE = /^[A-Za-z0-9][A-Za-z0-9.+:~-]{0,127}$/;
const ORIGIN_RE = /^[a-z0-9][a-z0-9.,/-]{0,127}$/;
const SERVICE_RE = /^[A-Za-z0-9@._:-]{1,128}$/;

const safePackage = (p: AptUpgrade) =>
  PACKAGE_RE.test(p.package) &&
  VERSION_RE.test(p.version) &&
  ORIGIN_RE.test(p.origin) &&
  (p.from_version === undefined || VERSION_RE.test(p.from_version));

/** True when every value that reaches the prompt has the expected shape. */
export function isBoxPromptSafe(d: BoxData): boolean {
  return d.apt.every(safePackage) && (d.needrestart?.services ?? []).every((s) => SERVICE_RE.test(s));
}

/**
 * The Claude Code prompt that applies exactly the listed apt upgrades on the box, security first.
 * Null when there is nothing to upgrade or when any value fails `isBoxPromptSafe`.
 */
export function buildBoxPrompt(d: BoxData, t: Translate): string | null {
  if (!d.apt.length || !isBoxPromptSafe(d)) return null;
  const ordered = [...d.apt.filter((p) => p.security), ...d.apt.filter((p) => !p.security)];
  const lines = ordered.map((p) => {
    const versions = p.from_version ? `${p.from_version} → ${p.version}` : p.version;
    const security = p.security ? ` — ${t('box.prompt.security')}` : '';
    return `- \`${p.package}\` ${versions} (${p.origin})${security}`;
  });
  const parts = [t('box.prompt.intro', { n: ordered.length }), lines.join('\n')];
  parts.push(t('box.prompt.steps', { packages: ordered.map((p) => p.package).join(' ') }));
  const pending = d.needrestart?.services ?? [];
  if (pending.length) {
    parts.push(t('box.prompt.pending', { services: pending.map((s) => `\`${s}\``).join(', ') }));
  }
  parts.push(t('box.prompt.restart'), t('box.prompt.outro'));
  return parts.join('\n\n');
}
