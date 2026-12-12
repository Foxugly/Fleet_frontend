import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { PanelModule } from '@openng/optimus-ui/panel';
import { TagModule } from '@openng/optimus-ui/tag';

import { BackupStateEnum, Backups } from '../../api';
import { AgePipe } from '../../shared/fleet/age.pipe';

/** Tag of a backup state: colour, icon and label together (never colour alone). */
const TAG: Record<BackupStateEnum, { severity: 'success' | 'warn' | 'danger'; icon: string }> = {
  [BackupStateEnum.Ok]: { severity: 'success', icon: 'pi pi-check-circle' },
  [BackupStateEnum.Warn]: { severity: 'warn', icon: 'pi pi-exclamation-triangle' },
  [BackupStateEnum.Bad]: { severity: 'danger', icon: 'pi pi-times-circle' },
};

/**
 * « Sauvegardes »: weekly DB dumps to S3 and DLM disk snapshots. The server computes the
 * states and reasons (`apps/api/backups.py`); this card only renders them.
 */
@Component({
  selector: 'app-backups-panel',
  imports: [DatePipe, TranslocoPipe, PanelModule, TagModule, AgePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    :host {
      display: block;
    }
    .backups__part + .backups__part {
      margin-top: 1rem;
      padding-top: 1rem;
      border-top: 1px solid var(--p-content-border-color, rgba(128, 128, 128, 0.2));
    }
    .backups__head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin: 0 0 0.4rem;
      font-size: 1rem;
    }
    .backups__reason {
      margin: 0 0 0.5rem;
    }
    .backups__reason--warn {
      color: var(--p-orange-500, #f97316);
    }
    .backups__reason--bad {
      color: var(--p-red-500, #ef4444);
      font-weight: 600;
    }
    .backups__facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 0.3rem 1rem;
      margin: 0;
    }
    .backups__facts dt {
      color: var(--text-muted, var(--p-text-muted-color));
    }
    .backups__facts dd {
      margin: 0;
    }
    .muted {
      color: var(--text-muted, var(--p-text-muted-color));
      font-size: 0.85rem;
    }
    :host ::ng-deep .backups__tag .p-tag {
      white-space: nowrap;
    }
  `,
  template: `
    @let b = backups();
    <p-panel [header]="'box.backups.title' | transloco">
      @let db = b.db_dumps;
      <section class="backups__part backups__db">
        <h3 class="backups__head">
          {{ 'box.backups.db.title' | transloco }}
          <p-tag
            class="backups__tag"
            [severity]="tag[db.state].severity"
            [icon]="tag[db.state].icon"
            [value]="'box.backups.state.' + db.state | transloco"
          />
        </h3>
        <p class="backups__reason backups__reason--{{ db.state }}">
          {{ 'box.backups.db.reason.' + db.reason | transloco: { result: db.result } }}
        </p>
        @if (db.finished) {
          <dl class="backups__facts">
            <dt>{{ 'box.backups.db.last_run' | transloco }}</dt>
            <dd>
              <time [attr.datetime]="db.finished">{{ db.finished | date: 'yyyy-MM-dd HH:mm' : 'UTC' }} UTC</time>
              <span class="muted"> ({{ db.finished | age }})</span>
            </dd>
            <dt>{{ 'box.backups.db.result' | transloco }}</dt>
            <dd>
              {{ db.result }}
              @if (db.exit) {
                <span class="muted">({{ db.exit }})</span>
              }
            </dd>
          </dl>
        }
      </section>

      @let sn = b.snapshots;
      <section class="backups__part backups__snapshots">
        <h3 class="backups__head">
          {{ 'box.backups.snapshots.title' | transloco }}
          <p-tag
            class="backups__tag"
            [severity]="tag[sn.state].severity"
            [icon]="tag[sn.state].icon"
            [value]="'box.backups.state.' + sn.state | transloco"
          />
        </h3>
        <p class="backups__reason backups__reason--{{ sn.state }}">
          {{ 'box.backups.snapshots.reason.' + sn.reason | transloco: { error: sn.error, policy: sn.policy_state } }}
        </p>
        @if (sn.checked_at) {
          <dl class="backups__facts">
            <dt>{{ 'box.backups.snapshots.policy' | transloco }}</dt>
            <dd>{{ sn.policy_state || ('box.backups.snapshots.none' | transloco) }}</dd>
            <dt>{{ 'box.backups.snapshots.latest' | transloco }}</dt>
            <dd class="backups__latest">
              @if (sn.latest; as l) {
                <time [attr.datetime]="l.start_time">{{ l.start_time | date: 'yyyy-MM-dd HH:mm' : 'UTC' }} UTC</time>
                — {{ l.state }}
                <span class="muted"> ({{ l.start_time | age }})</span>
              } @else {
                {{ 'box.backups.snapshots.none' | transloco }}
              }
            </dd>
            <dt>{{ 'box.backups.snapshots.count' | transloco }}</dt>
            <dd>{{ sn.count ?? 0 }}</dd>
            <dt>{{ 'box.backups.snapshots.checked' | transloco }}</dt>
            <dd>{{ sn.checked_at | age }}</dd>
          </dl>
        }
      </section>
    </p-panel>
  `,
})
export class BackupsPanelComponent {
  readonly backups = input.required<Backups>();
  protected readonly tag = TAG;
}
