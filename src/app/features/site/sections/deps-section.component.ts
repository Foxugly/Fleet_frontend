import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TagModule } from '@openng/optimus-ui/tag';

import { DepsBlocker, DepsData } from '../../../shared/fleet/source-data';

@Component({
  selector: 'app-deps-section',
  imports: [TranslocoPipe, TagModule],
  styleUrl: './section.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @let d = data();
    <dl class="facts block">
      <div>
        <dt class="muted">{{ 'site.deps.ecosystem' | transloco }}</dt>
        <dd>{{ d.ecosystem }}</dd>
      </div>
      <div>
        <dt class="muted">{{ 'site.deps.checked' | transloco }}</dt>
        <dd>{{ d.checked }}</dd>
      </div>
    </dl>
    @if (d.outdated.length === 0) {
      <p class="muted">{{ 'site.deps.up_to_date' | transloco }}</p>
    } @else {
      <table class="deps-table">
        <thead>
          <tr>
            <th scope="col">{{ 'site.deps.name' | transloco }}</th>
            <th scope="col">{{ 'site.deps.version' | transloco }}</th>
            <th scope="col">{{ 'site.deps.kind' | transloco }}</th>
          </tr>
        </thead>
        <tbody>
          @for (o of d.outdated; track o.name) {
            <tr [class.deps-blocked]="blocks(o.blocked_by)">
              <td>
                {{ o.name }}
                @for (b of o.blocked_by ?? []; track b.package + b.version) {
                  @if (b.kind === 'hold') {
                    <p-tag
                      class="deps-held-by"
                      severity="secondary"
                      icon="pi pi-lock"
                      [value]="'site.deps.held_by' | transloco: { file: b.package, range: b.range }"
                    />
                    @if (b.note) {
                      <span class="deps-hold-note">{{ b.note }}</span>
                    }
                  } @else if (b.kind === 'cap') {
                    <p-tag
                      class="deps-capped-by"
                      severity="warn"
                      icon="pi pi-question-circle"
                      [value]="'site.deps.capped_by' | transloco: { file: b.package, range: b.range }"
                    />
                  } @else {
                    <p-tag
                      class="deps-blocked-by"
                      severity="secondary"
                      icon="pi pi-lock"
                      [value]="'site.deps.blocked_by' | transloco: { package: b.package, version: b.version, range: b.range }"
                    />
                  }
                  @if (b.newer) {
                    <p-tag
                      class="deps-blocked-newer"
                      severity="success"
                      [value]="'site.deps.blocked_newer' | transloco: { package: b.package, newer: b.newer }"
                    />
                  }
                }
              </td>
              <td>{{ o.current }} → {{ o.latest ?? '?' }}</td>
              <td>
                <p-tag
                  [class]="'kind-' + o.kind"
                  [severity]="
                    o.kind === 'major' ? 'warn' : o.kind === 'unknown' ? 'secondary' : 'info'
                  "
                  [value]="o.kind"
                />
              </td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
})
export class DepsSectionComponent {
  readonly data = input.required<DepsData>();

  /** A blocker stops the update; an uncommented cap only asks for a decision. */
  protected blocks(by: DepsBlocker[] | undefined): boolean {
    return (by ?? []).some((b) => b.kind !== 'cap');
  }
}
