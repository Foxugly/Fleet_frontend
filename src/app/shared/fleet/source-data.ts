/**
 * Hand-written types for the free-JSON `data` of each source (the API types it
 * as an opaque object). Keys mirror Fleet_server/apps/collect/sources/*.py.
 * Fields the collectors may emit as null are typed nullable.
 */

export interface HealthData {
  status: number | null;
  latency_ms: number | null;
  error: string;
  tls_days_left: number | null;
}

export interface Pr {
  number: number;
  title: string;
  url: string;
  author: string | null;
  is_dependabot: boolean;
  draft: boolean;
  checks: 'failure' | 'pending' | 'success' | 'none';
  merge_state: string;
  created_at: string;
}

export interface Issue {
  number: number;
  title: string;
  url: string;
  created_at: string;
}

export interface DependabotAlert {
  package: string;
  severity: string;
  url: string;
  created_at: string;
}

/** The collector does not emit `created_at` for code-scanning alerts. */
export interface CodeScanningAlert {
  rule: string;
  severity: string | null;
  path: string | null;
  url: string;
}

export interface SecretAlert {
  type: string;
  url: string;
}

export interface MainRun {
  sha: string;
  conclusion: 'success' | 'failure';
  url: string;
  workflow: string;
  created_at: string;
}

export interface GithubData {
  prs: Pr[];
  issues: Issue[];
  dependabot_alerts: DependabotAlert[];
  code_scanning: CodeScanningAlert[];
  secret_scanning: SecretAlert[];
  main_run: MainRun | null;
}

export interface SentryIssue {
  title: string | null;
  culprit: string | null;
  count: number;
  last_seen: string | null;
  first_seen: string | null;
  url: string | null;
  level: string | null;
}

export interface SentryData {
  unresolved: number;
  new_24h: number;
  issues: SentryIssue[];
}

/**
 * Why an outdated item cannot be updated yet. `package` (absent in snapshots older than
 * Fleet_server#13): an installed package whose constraint accepts the current version but not
 * the latest. `hold`: the project's requirements.in caps it on purpose; `package` is then the
 * file name, `version` is empty and `note` the requirement's comment (untrusted, plain text).
 * `cap`: the same bound written without a comment, an update to decide that blocks nothing.
 */
export interface DepsBlocker {
  kind?: 'package' | 'hold' | 'cap';
  package: string;
  version: string;
  range: string;
  /** Its latest release, when that one lifts the block; null when unknown or still blocking. */
  newer: string | null;
  note?: string;
}

export interface DepsData {
  ecosystem: 'python' | 'npm';
  outdated: {
    name: string;
    current: string;
    latest: string | null;
    kind: 'major' | 'minor' | 'patch' | 'unknown';
    /** Absent when nothing holds the update back. */
    blocked_by?: DepsBlocker[];
  }[];
  checked: number;
}

export interface AptUpgrade {
  package: string;
  version: string;
  origin: string;
  security: boolean;
  /** Present only when apt printed an "upgradable from" version. */
  from_version?: string;
}

/** Written by root's fleet-needrestart timer: services still running replaced libraries. */
export interface NeedRestart {
  services: string[];
  /** `pending`: a newer kernel waits for a reboot. */
  kernel: 'current' | 'pending' | 'unknown';
  checked_at: string;
}

export interface BoxData {
  apt: AptUpgrade[];
  reboot_required: boolean;
  reboot_pkgs: string[];
  failed_units: string[];
  disk: { mount: string; used_pct: number };
  memory: { total_mb: number; available_mb: number };
  /** Null (or absent, older snapshots): the timer is not installed on the box. */
  needrestart?: NeedRestart | null;
}

/** One agent as Fleet's `agent` collector stores it (Fabric presence + GitHub comparison). */
export interface FabricAgentEntry {
  name: string;
  status: string;
  online: boolean;
  /** `<package version>+g<commit>` as the agent announced it. */
  version: string;
  commit: string | null;
  /** True: runs main's code; false: outdated; null: cannot tell (see `reason`). */
  up_to_date: boolean | null;
  reason: '' | 'version' | 'behind' | 'unparsable' | 'no_commit' | 'unknown_commit';
  last_connected_at: string | null;
  last_activity_at: string | null;
}

export interface FabricAgentData {
  expected: { repo: string; branch: string; version: string; commits: Record<string, string> };
  agents: FabricAgentEntry[];
}
