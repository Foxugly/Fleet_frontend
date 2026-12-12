import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TagModule } from '@openng/optimus-ui/tag';

import { Deadline, DeadlinesService } from '../../api';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { StepUp } from '../apps/step-up';
import { TotpDialogComponent } from '../apps/totp-dialog.component';

/** Highlight threshold, same as the server's `SOON_DAYS`. */
export const SOON_DAYS = 60;

export const DEADLINE_SEVERITY: Record<Deadline['state'], 'danger' | 'warn' | 'success'> = {
  past: 'danger',
  soon: 'warn',
  ok: 'success',
};

export interface DeadlineDraft {
  id: number | null;
  label: string;
  due_on: string;
  note: string;
}

const EMPTY: DeadlineDraft = { id: null, label: '', due_on: '', note: '' };

/**
 * « Échéances »: token and secret expiries, renewals. Highlighted under 60 days, red once
 * passed. Every write asks the TOTP code, like the inventory.
 */
@Component({
  selector: 'app-deadlines',
  imports: [
    FormsModule,
    TranslocoPipe,
    ButtonModule,
    DialogModule,
    InputTextModule,
    MessageModule,
    SkeletonModule,
    TagModule,
    EmptyStateComponent,
    PageHeaderComponent,
    TotpDialogComponent,
  ],
  templateUrl: './deadlines.component.html',
  styleUrl: './deadlines.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeadlinesComponent {
  private readonly api = inject(DeadlinesService);
  private readonly messages = inject(MessageService);
  private readonly i18n = inject(TranslocoService);

  protected readonly rows = signal<Deadline[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly stepUp = new StepUp('apps.error.unavailable_retry');
  protected readonly severity = DEADLINE_SEVERITY;
  protected readonly skeletons = [1, 2, 3];

  /** The add/edit form; null when closed. */
  protected readonly draft = signal<DeadlineDraft | null>(null);
  protected readonly fieldErrors = signal<Record<string, string[]>>({});

  constructor() {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.api.deadlinesList().subscribe({
      next: (rows) => this.rows.set(rows),
      error: () => this.failed.set(true),
    });
  }

  protected add(): void {
    this.fieldErrors.set({});
    this.draft.set({ ...EMPTY });
  }

  protected edit(d: Deadline): void {
    this.fieldErrors.set({});
    this.draft.set({ id: d.id, label: d.label, due_on: d.due_on, note: d.note });
  }

  protected patch(change: Partial<DeadlineDraft>): void {
    this.draft.update((d) => (d ? { ...d, ...change } : d));
  }

  protected closeForm(): void {
    this.draft.set(null);
  }

  protected valid(d: DeadlineDraft): boolean {
    return d.label.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.due_on);
  }

  protected save(): void {
    const d = this.draft();
    if (!d || !this.valid(d)) return;
    const body = { label: d.label.trim(), due_on: d.due_on, note: d.note.trim() };
    const id = d.id;
    this.stepUp.start({
      subject: this.i18n.translate(id === null ? 'deadlines.add_aria' : 'deadlines.edit_aria', {
        label: body.label,
      }),
      send: (code) =>
        id === null
          ? this.api.deadlinesCreate({ deadlineWrite: { ...body, totp_code: code } })
          : this.api.deadlinesUpdate({ id, deadlineWrite: { ...body, totp_code: code } }),
      done: () => {
        this.draft.set(null);
        this.messages.add({ severity: 'success', summary: this.i18n.translate('deadlines.saved'), life: 4000 });
        this.load();
      },
      fields: (errors) => this.fieldErrors.set(errors),
    });
  }

  protected remove(d: Deadline): void {
    this.stepUp.start({
      subject: this.i18n.translate('deadlines.delete_aria', { label: d.label }),
      send: (code) => this.api.deadlinesDelete({ id: d.id, totpOnly: { totp_code: code } }),
      done: () => {
        this.messages.add({ severity: 'success', summary: this.i18n.translate('deadlines.deleted'), life: 4000 });
        this.load();
      },
      fields: () => this.load(),
    });
  }

  protected errorsOf(field: string): string {
    return (this.fieldErrors()[field] ?? []).join(' ');
  }
}
