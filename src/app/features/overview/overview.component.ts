import {
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { IconFieldModule } from '@openng/optimus-ui/iconfield';
import { InputIconModule } from '@openng/optimus-ui/inputicon';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { SelectModule } from '@openng/optimus-ui/select';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TabsModule } from '@openng/optimus-ui/tabs';
import { MessageService } from '@openng/optimus-ui/api';
import { Subject, catchError, forkJoin, map, merge, of, switchMap } from 'rxjs';

import { Overview, OverviewService, RefreshService } from '../../api';
import { visibleInterval } from '../../core/polling/visible-interval';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { AgePipe } from '../../shared/fleet/age.pipe';
import {
  REFRESH_COOLDOWN_MS,
  REFRESH_SOURCES,
  RefreshButtonComponent,
} from '../../shared/fleet/refresh-button/refresh-button.component';
import { OverviewListComponent } from './overview-list.component';
import {
  Bucket,
  NO_FILTER,
  OVERVIEW_POLL_MS,
  OverviewFilter,
  SITE_SOURCES,
  SOURCES,
  SiteSource,
  buildEntries,
  filterEntries,
  isFiltering,
  parseFilter,
  summarize,
} from './overview-model';
import { OverviewMosaicComponent } from './overview-mosaic.component';
import { SharedUpdatesComponent } from './updates/shared-updates.component';
import { OverviewView, readView, writeView } from './view-pref';

export type OverviewTab = 'apps' | 'deps';

@Component({
  selector: 'app-overview',
  imports: [
    TranslocoPipe,
    FormsModule,
    ButtonModule,
    IconFieldModule,
    InputIconModule,
    InputTextModule,
    SelectModule,
    MessageModule,
    SkeletonModule,
    PageHeaderComponent,
    OverviewListComponent,
    OverviewMosaicComponent,
    RefreshButtonComponent,
    SharedUpdatesComponent,
    TabsModule,
    AgePipe,
    RouterLink,
  ],
  templateUrl: './overview.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './overview.component.scss',
})
export class OverviewComponent {
  private readonly api = inject(OverviewService);
  private readonly reload$ = new Subject<void>();
  private readonly refreshApi = inject(RefreshService);
  private readonly messages = inject(MessageService);
  private readonly i18n = inject(TranslocoService);
  /** When the last « collect everything » was queued; the server dedupes for the same window. */
  private lastCollect = Number.NEGATIVE_INFINITY;
  /** Rendered once the overview has loaded; it polls on its own and follows the reload button. */
  protected readonly updates = viewChild(SharedUpdatesComponent);

  protected readonly data = signal<Overview | null>(null);
  protected readonly failed = signal(false);
  protected readonly entries = computed(() => {
    const d = this.data();
    return d ? buildEntries(d) : [];
  });
  protected readonly summary = computed(() => summarize(this.entries()));

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  /** Search and filters live in the URL: they survive a visit to a site and the back button. */
  private readonly query = toSignal(this.route.queryParamMap);
  protected readonly filter = computed<OverviewFilter>(() => {
    const params = this.query();
    return params ? parseFilter(params) : NO_FILTER;
  });
  /** « Apps » (default) or « Dépendances », kept in the URL like the filters. */
  protected readonly tab = computed<OverviewTab>(() =>
    this.query()?.get('tab') === 'deps' ? 'deps' : 'apps',
  );
  protected readonly filtering = computed(() => isFiltering(this.filter()));
  protected readonly shown = computed(() => filterEntries(this.entries(), this.filter()));
  protected readonly buckets: readonly Bucket[] = ['handle', 'watch', 'ok'];
  /** Translated in code: the select also uses the label as each option's accessible name. */
  private readonly sourceLabels = toSignal(
    inject(TranslocoService).selectTranslate<string[]>(
      SITE_SOURCES.map((key) => SOURCES.find((s) => s.key === key)!.label),
    ),
    { initialValue: [] as string[] },
  );
  protected readonly sourceOptions = computed(() =>
    SITE_SOURCES.map((key, i) => ({ value: key, label: this.sourceLabels()[i] ?? '' })),
  );
  protected readonly sources = SOURCES;
  protected readonly views: readonly { key: OverviewView; label: string; icon: string }[] = [
    { key: 'list', label: 'overview.view.list', icon: 'pi-list' },
    { key: 'mosaic', label: 'overview.view.mosaic', icon: 'pi-th-large' },
  ];
  /** Independent of the data: a failed poll never resets it. */
  protected readonly view = signal<OverviewView>(readView());
  protected readonly skeletonRows = [1, 2, 3, 4, 5];

  constructor() {
    merge(visibleInterval(OVERVIEW_POLL_MS), this.reload$)
      .pipe(
        // A failing request is caught inside, so the poll itself never dies.
        switchMap(() =>
          this.api.overviewRetrieve().pipe(
            map((overview) => ({ overview })),
            catchError(() => of({ overview: null })),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(({ overview }) => {
        if (overview) {
          this.data.set(overview);
          this.failed.set(false);
        } else {
          this.failed.set(true);
        }
      });
  }

  protected setView(view: OverviewView): void {
    this.view.set(view);
    writeView(view);
  }

  protected setTab(tab: OverviewTab): void {
    if (tab === this.tab()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'apps' ? null : tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected setSearch(q: string): void {
    this.setFilter({ q });
  }

  /** Clicking the active bucket again clears it. */
  protected toggleBucket(b: Bucket): void {
    this.setFilter({ bucket: this.filter().bucket === b ? null : b });
  }

  protected setSource(source: SiteSource | null): void {
    this.setFilter({ source });
  }

  protected clearFilters(): void {
    this.setFilter(NO_FILTER);
  }

  private setFilter(change: Partial<OverviewFilter>): void {
    const f = { ...this.filter(), ...change };
    void this.router.navigate([], {
      relativeTo: this.route,
      // null removes the param: a clean URL when nothing is filtered.
      queryParams: { q: f.q.trim() || null, bucket: f.bucket, source: f.source },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /**
   * « Actualiser »: re-reads what the server has now, and asks every collector for fresh data
   * (GitHub, PyPI/npm, Sentry, health, box). The new data shows up through the regular poll once
   * the collections finish. Within the server's dedupe window only the display is reloaded.
   */
  protected reload(): void {
    this.reload$.next();
    this.updates()?.reload();
    this.collectAll();
  }

  private collectAll(): void {
    const now = Date.now();
    if (now - this.lastCollect < REFRESH_COOLDOWN_MS) return;
    this.lastCollect = now;
    forkJoin(
      REFRESH_SOURCES.map((source) =>
        this.refreshApi.refreshCreate({ source }).pipe(
          map(() => true),
          catchError(() => of(false)),
        ),
      ),
    ).subscribe((ok) => {
      const queued = ok.filter(Boolean).length;
      if (queued === 0) this.lastCollect = Number.NEGATIVE_INFINITY;
      this.messages.add({
        severity: queued === ok.length ? 'success' : queued ? 'warn' : 'error',
        summary: this.i18n.translate(
          queued === ok.length
            ? 'overview.collect.started'
            : queued
              ? 'overview.collect.partial'
              : 'fleet.refresh.error',
        ),
        life: queued === ok.length ? 5000 : 8000,
      });
    });
  }
}
