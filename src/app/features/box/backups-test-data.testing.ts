import { BackupStateEnum, Backups, DbDumpReasonEnum, SnapshotReasonEnum } from '../../api';

/** Box `backups` payloads shared by the box, card and overview specs. */
export const okBackups = (): Backups => ({
  state: BackupStateEnum.Ok,
  db_dumps: {
    state: BackupStateEnum.Ok,
    reason: DbDumpReasonEnum.Ok,
    result: 'success',
    exit: 'exited/0',
    finished: '2026-12-13T02:05:12+00:00',
  },
  snapshots: {
    state: BackupStateEnum.Ok,
    reason: SnapshotReasonEnum.Ok,
    checked_at: '2026-12-13T08:00:03+00:00',
    error: '',
    policy_state: 'ENABLED',
    policy_status: 'ENABLED',
    latest: { id: 'snap-0123456789abcdef0', state: 'completed', start_time: '2026-12-13T02:31:10+00:00' },
    count: 4,
  },
});

export const unknownBackups = (): Backups => ({
  state: BackupStateEnum.Warn,
  db_dumps: { state: BackupStateEnum.Warn, reason: DbDumpReasonEnum.Unknown, result: null, exit: null, finished: null },
  snapshots: {
    state: BackupStateEnum.Warn,
    reason: SnapshotReasonEnum.Unknown,
    checked_at: null,
    error: '',
    policy_state: null,
    policy_status: null,
    latest: null,
    count: null,
  },
});
