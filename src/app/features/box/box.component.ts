import {
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { PanelModule } from '@openng/optimus-ui/panel';
import { ProgressBarModule } from '@openng/optimus-ui/progressbar';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TagModule } from '@openng/optimus-ui/tag';

import { Box, BoxService } from '../../api';
import { LastVisitService } from '../../core/last-visit/last-visit.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AgePipe } from '../../shared/fleet/age.pipe';
import { RefreshButtonComponent } from '../../shared/fleet/refresh-button/refresh-button.component';
import { BoxData } from '../../shared/fleet/source-data';
import { StateDotComponent } from '../../shared/fleet/state-dot/state-dot.component';
import { isManualRestart, pendingSummary } from './box-pending';
import { buildBoxPrompt, isBoxPromptSafe } from './box-prompt';
import { BackupsPanelComponent } from './backups-panel.component';
import { FabricAgentPanelComponent } from './fabric-agent-panel.component';

export const DISK_CRITICAL_PCT = 90;

@Component({
  selector: 'app-box',
  imports: [
    TranslocoPipe,
    ButtonModule,
    MessageModule,
    PanelModule,
    ProgressBarModule,
    SkeletonModule,
    TagModule,
    PageHeaderComponent,
    StateDotComponent,
    RefreshButtonComponent,
    AgePipe,
    FabricAgentPanelComponent,
    BackupsPanelComponent,
  ],
  templateUrl: './box.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './box.component.scss',
})
export class BoxComponent implements OnDestroy {
  private readonly api = inject(BoxService);
  private readonly visits = inject(LastVisitService);
  private readonly i18n = inject(TranslocoService);
  private readonly messages = inject(MessageService);
  private readonly injector = inject(Injector);
  private readonly manualBox = viewChild<ElementRef<HTMLTextAreaElement>>('manualBox');
  private readonly agentPanel = viewChild(FabricAgentPanelComponent);

  protected readonly box = signal<Box | null>(null);
  protected readonly failed = signal(false);
  protected readonly loading = signal(true);
  protected readonly skeletons = [1, 2, 3];
  /** True once some data was actually loaded: only then is the visit worth recording. */
  private loadedData = false;

  protected readonly data = computed(() => (this.box()?.data ?? null) as BoxData | null);
  /** Security upgrades first, apt order kept inside each group. */
  protected readonly apt = computed(() => {
    const apt = this.data()?.apt ?? [];
    return [...apt.filter((p) => p.security), ...apt.filter((p) => !p.security)];
  });
  /** False when a value from the box failed the prompt checks: a notice replaces the button. */
  protected readonly promptSafe = computed(() => {
    const d = this.data();
    return d === null || isBoxPromptSafe(d);
  });
  /** The prompt shown inline after a failed copy (no clipboard outside a secure context). */
  protected readonly manualPrompt = signal<string | null>(null);

  /** « Mises à jour en attente »: counts of what waits on the box. */
  protected readonly pending = computed(() => {
    const d = this.data();
    return d ? pendingSummary(d) : null;
  });
  protected readonly isManual = isManualRestart;

  protected readonly diskCritical = computed(
    () => (this.data()?.disk.used_pct ?? 0) >= DISK_CRITICAL_PCT,
  );

  constructor() {
    this.reload();
  }

  ngOnDestroy(): void {
    if (this.loadedData) this.visits.markVisited('box');
  }

  /** Copies the Claude Code prompt that applies exactly the listed apt upgrades. */
  protected copyPrompt(): void {
    const d = this.data();
    const text = d ? buildBoxPrompt(d, (key, params) => this.i18n.translate(key, params as Record<string, unknown>)) : null;
    if (text === null) return; // nothing to upgrade or unsafe data: the template renders no button then
    const write = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'));
    write.then(
      () => {
        this.manualPrompt.set(null);
        this.messages.add({ severity: 'success', summary: this.i18n.translate('box.prompt.copied'), life: 4000 });
      },
      () => {
        this.manualPrompt.set(text);
        afterNextRender({ write: () => this.manualBox()?.nativeElement.focus() }, { injector: this.injector });
        this.messages.add({ severity: 'error', summary: this.i18n.translate('box.prompt.copy_failed'), life: 6000 });
      },
    );
  }

  protected reload(): void {
    this.agentPanel()?.reload();
    this.api.boxRetrieve().subscribe({
      next: (b) => {
        this.box.set(b);
        this.failed.set(false);
        this.loading.set(false);
        if (b.data !== null) this.loadedData = true;
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      },
    });
  }
}
