import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { MessageModule } from '@openng/optimus-ui/message';
import { PanelModule } from '@openng/optimus-ui/panel';
import { TagModule } from '@openng/optimus-ui/tag';

import { FabricAgent, FabricAgentService } from '../../api';
import { AgePipe } from '../../shared/fleet/age.pipe';
import { RefreshButtonComponent } from '../../shared/fleet/refresh-button/refresh-button.component';
import { FabricAgentData, FabricAgentEntry } from '../../shared/fleet/source-data';
import { StateDotComponent } from '../../shared/fleet/state-dot/state-dot.component';

export type AgentFreshness = 'current' | 'outdated' | 'unknown';

export function freshness(agent: FabricAgentEntry): AgentFreshness {
  if (agent.up_to_date === true) return 'current';
  return agent.up_to_date === false ? 'outdated' : 'unknown';
}

const SEVERITY: Record<AgentFreshness, 'success' | 'warn' | 'secondary'> = {
  current: 'success',
  outdated: 'warn',
  unknown: 'secondary',
};

/**
 * « Agent Fabric »: is the agent on the operator's PC online, and does it run `main`'s code?
 * Read-only: updating the agent stays a manual `git pull` + restart on the PC.
 */
@Component({
  selector: 'app-fabric-agent-panel',
  imports: [TranslocoPipe, MessageModule, PanelModule, TagModule, AgePipe, RefreshButtonComponent, StateDotComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p-panel class="agent" [header]="'agent.title' | transloco">
      <ng-template #icons>
        <span class="agent__head">
          @if (agent(); as a) {
            <app-state-dot [cell]="a.cell" [label]="'agent.title' | transloco" [compact]="true" />
          }
          <app-refresh-button source="agent" />
        </span>
      </ng-template>
      @if (failed()) {
        <p-message severity="error" styleClass="agent__error">{{ 'agent.error' | transloco }}</p-message>
      }
      @if (agent(); as a) {
        @if (a.ok === false) {
          <p-message severity="warn" styleClass="agent__warn">{{ a.error }}</p-message>
        }
        @if (data(); as d) {
          @if (d.agents.length) {
            <ul class="agent__list">
              @for (ag of d.agents; track $index) {
                <li class="agent__row" [attr.data-freshness]="fresh(ag)">
                  <span class="agent__name">{{ ag.name }}</span>
                  <p-tag
                    class="agent__online"
                    [severity]="ag.online ? 'success' : 'secondary'"
                    [value]="(ag.online ? 'agent.online' : 'agent.offline') | transloco"
                  />
                  <p-tag
                    class="agent__fresh"
                    [severity]="severity[fresh(ag)]"
                    [value]="'agent.fresh.' + fresh(ag) | transloco"
                  />
                  <span class="agent__version">{{ ag.version || ('agent.no_version' | transloco) }}</span>
                  @if (ag.reason) {
                    <span class="agent__reason">{{ 'agent.reason.' + ag.reason | transloco }}</span>
                  }
                  <span class="muted agent__seen">
                    {{ 'agent.seen' | transloco: { age: ag.last_activity_at | age } }}
                  </span>
                </li>
              }
            </ul>
          } @else {
            <p class="muted">{{ 'agent.none' | transloco }}</p>
          }
          <p class="muted agent__expected">
            {{ 'agent.expected' | transloco: { version: d.expected.version, commits: commits(d) } }}
          </p>
          @if (anyOutdated()) {
            <p class="agent__how">{{ 'agent.how' | transloco }}</p>
          }
          <p class="muted">{{ 'site.last_good' | transloco: { age: a.collected_at | age } }}</p>
        } @else if (a.ok !== false) {
          <p class="muted">{{ 'fleet.age.never' | transloco }}</p>
        }
      }
    </p-panel>
  `,
  styles: `
    :host { display: block; margin-bottom: 1rem; }
    .agent__head { display: inline-flex; align-items: center; gap: 0.5rem; }
    .agent__list { list-style: none; margin: 0 0 0.5rem; padding: 0; }
    .agent__row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.75rem; padding: 0.3rem 0; }
    .agent__name { font-weight: 600; }
    .agent__version { font-family: var(--font-mono, monospace); font-size: 0.85rem; }
    .agent__reason { color: var(--p-orange-500, #f97316); font-size: 0.85rem; }
    .agent__how { margin: 0.5rem 0; }
    .muted { color: var(--text-muted, var(--p-text-muted-color)); font-size: 0.85rem; margin: 0.25rem 0; }
  `,
})
export class FabricAgentPanelComponent {
  private readonly api = inject(FabricAgentService);

  protected readonly agent = signal<FabricAgent | null>(null);
  protected readonly failed = signal(false);
  protected readonly data = computed(() => (this.agent()?.data ?? null) as FabricAgentData | null);
  protected readonly anyOutdated = computed(() =>
    (this.data()?.agents ?? []).some((a) => a.up_to_date === false),
  );
  protected readonly severity = SEVERITY;
  protected readonly fresh = freshness;

  constructor() {
    this.reload();
  }

  reload(): void {
    this.api.fabricAgentRetrieve().subscribe({
      next: (a) => {
        this.agent.set(a);
        this.failed.set(false);
      },
      error: () => this.failed.set(true),
    });
  }

  /** « agent/ abc1234567 · shared/ def… » : the main commits the agent must contain. */
  protected commits(d: FabricAgentData): string {
    return Object.entries(d.expected.commits ?? {})
      .map(([path, sha]) => `${path}/ ${String(sha).slice(0, 10)}`)
      .join(' · ');
  }
}
