import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MessageService } from '@openng/optimus-ui/api';

import { BackupStateEnum, Backups, DbDumpReasonEnum, SnapshotReasonEnum } from '../../api';
import { Clock } from '../../shared/fleet/clock';
import { authTestProviders } from '../auth/auth-test-setup.testing';
import { BackupsPanelComponent } from './backups-panel.component';
import { okBackups, unknownBackups } from './backups-test-data.testing';

const NOW = new Date('2026-12-13T12:00:00Z');

@Component({
  imports: [BackupsPanelComponent],
  template: '<app-backups-panel [backups]="backups()" />',
})
class Host {
  readonly backups = signal<Backups>(okBackups());
}

async function render(b: Backups): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [...authTestProviders(), { provide: Clock, useValue: { now: () => NOW } }, MessageService],
  });
  const fixture = TestBed.createComponent(Host);
  fixture.componentInstance.backups.set(b);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('BackupsPanelComponent', () => {
  it('shows both parts with their facts and an OK tag (icon + label)', async () => {
    const el = await render(okBackups());
    expect(text(el.querySelector('.p-panel-header'))).toContain('Sauvegardes');
    const db = el.querySelector('.backups__db')!;
    expect(text(db)).toContain('Dumps des bases (S3, chaque dimanche)');
    expect(text(db)).toContain('2026-12-13 02:05 UTC');
    expect(text(db)).toContain('il y a 9 h');
    expect(text(db)).toContain('success');
    const snaps = el.querySelector('.backups__snapshots')!;
    expect(text(snaps)).toContain('Snapshots du disque (DLM)');
    expect(text(snaps)).toContain('ENABLED');
    expect(text(snaps)).toContain('2026-12-13 02:31 UTC');
    expect(text(snaps)).toContain('completed');
    expect(text(snaps)).toContain('4');
    expect(text(snaps)).toContain('il y a 3 h');
    for (const part of [db, snaps]) {
      const tag = part.querySelector('.backups__tag')!;
      expect(text(tag)).toBe('OK');
      expect(tag.querySelector('.pi-check-circle')).not.toBeNull();
      expect(tag.outerHTML).toContain('p-tag-success');
    }
  });

  it('a failed dump is red with its reason', async () => {
    const b = okBackups();
    b.state = BackupStateEnum.Bad;
    b.db_dumps = { ...b.db_dumps, state: BackupStateEnum.Bad, reason: DbDumpReasonEnum.Failed, result: 'exit-code' };
    const el = await render(b);
    const db = el.querySelector('.backups__db')!;
    const tag = db.querySelector('.backups__tag')!;
    expect(text(tag)).toBe('En échec');
    expect(tag.querySelector('.pi-times-circle')).not.toBeNull();
    expect(tag.outerHTML).toContain('p-tag-danger');
    expect(text(db.querySelector('.backups__reason'))).toBe('Le dernier dump a échoué (exit-code).');
  });

  it('says « Aucun snapshot automatique » and « Politique en erreur »', async () => {
    const b = okBackups();
    b.snapshots = { ...b.snapshots, state: BackupStateEnum.Bad, reason: SnapshotReasonEnum.NoSnapshot, latest: null, count: 0 };
    let el = await render(b);
    expect(text(el.querySelector('.backups__snapshots .backups__reason'))).toBe('Aucun snapshot automatique.');
    expect(text(el.querySelector('.backups__latest'))).toBe('Aucun');
    TestBed.resetTestingModule();
    b.snapshots = { ...okBackups().snapshots, state: BackupStateEnum.Bad, reason: SnapshotReasonEnum.Policy, policy_state: 'ERROR' };
    el = await render(b);
    expect(text(el.querySelector('.backups__snapshots .backups__reason'))).toBe('Politique en erreur (ERROR).');
  });

  it('a stalled checker is a warning', async () => {
    const b = okBackups();
    b.snapshots = { ...b.snapshots, state: BackupStateEnum.Warn, reason: SnapshotReasonEnum.Stalled, checked_at: '2026-12-10T08:00:00+00:00' };
    const el = await render(b);
    const snaps = el.querySelector('.backups__snapshots')!;
    const tag = snaps.querySelector('.backups__tag')!;
    expect(text(tag)).toBe('À vérifier');
    expect(tag.querySelector('.pi-exclamation-triangle')).not.toBeNull();
    expect(tag.outerHTML).toContain('p-tag-warn');
    expect(text(snaps.querySelector('.backups__reason'))).toBe('Pas de nouvelles depuis 2 jours.');
  });

  it('shows the checker error text', async () => {
    const b = okBackups();
    b.snapshots = {
      ...b.snapshots,
      state: BackupStateEnum.Bad,
      reason: SnapshotReasonEnum.Error,
      error: 'AccessDenied',
      policy_state: '',
      latest: null,
    };
    const el = await render(b);
    expect(text(el.querySelector('.backups__snapshots .backups__reason'))).toBe(
      'Vérification impossible : AccessDenied',
    );
  });

  it('unknown files render as unknown, without facts', async () => {
    const b = unknownBackups();
    const el = await render(b);
    expect(text(el.querySelector('.backups__db .backups__reason'))).toContain('Inconnu');
    expect(text(el.querySelector('.backups__snapshots .backups__reason'))).toContain('Inconnu');
    expect(el.querySelector('.backups__facts')).toBeNull();
  });
});
