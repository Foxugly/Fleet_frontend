import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from '@openng/optimus-ui/api';

import { Box, Cell } from '../../api';
import { LastVisitService } from '../../core/last-visit/last-visit.service';
import { Clock } from '../../shared/fleet/clock';
import { BoxData } from '../../shared/fleet/source-data';
import { authTestProviders } from '../auth/auth-test-setup.testing';
import { okBackups } from './backups-test-data.testing';
import { BoxComponent } from './box.component';

const NOW = new Date('2026-11-21T12:00:00Z');

const data = (over: Partial<BoxData> = {}): BoxData => ({
  apt: [
    { package: 'vim', version: '9.1-2', origin: 'noble-updates', security: false },
    {
      package: 'openssl',
      version: '3.0.13-1',
      origin: 'noble-security',
      security: true,
      from_version: '3.0.13-0',
    },
    { package: 'curl', version: '8.5-1', origin: 'noble-updates', security: false },
  ],
  reboot_required: false,
  reboot_pkgs: [],
  failed_units: [],
  disk: { mount: '/', used_pct: 42 },
  memory: { total_mb: 8000, available_mb: 3000 },
  ...over,
});

const box = (d: BoxData | null, extra: Partial<Box> = {}): Box => ({
  cell: {
    state: 'green' as Cell['state'],
    count: 0,
    collected_at: '2026-11-21T11:55:00Z',
    error: '',
    reason: null,
    notes: [],
  },
  backups: okBackups(),
  data: d,
  collected_at: d ? '2026-11-21T11:50:00Z' : null,
  ok: d ? true : null,
  error: '',
  ...extra,
});

const isBox = (r: { url: string }) => r.url.endsWith('/api/v1/box/');

async function setup() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      ...authTestProviders(),
      provideRouter([{ path: 'box', component: BoxComponent }]),
      { provide: Clock, useValue: { now: () => NOW } },
      MessageService,
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/box', BoxComponent);
  return {
    harness,
    http: TestBed.inject(HttpTestingController),
    el: harness.routeNativeElement as HTMLElement,
    mark: vi.spyOn(TestBed.inject(LastVisitService), 'markVisited'),
  };
}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function loaded(b: Box | 'error') {
  const s = await setup();
  if (b === 'error')
    s.http.expectOne(isBox).flush('boom', { status: 500, statusText: 'Server Error' });
  else s.http.expectOne(isBox).flush(b);
  await settle(s.harness.fixture);
  return s;
}

describe('BoxComponent', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows skeletons while loading', async () => {
    const { el, harness } = await setup();
    await settle(harness.fixture);
    expect(el.querySelectorAll('p-skeleton').length).toBeGreaterThan(0);
  });

  it('lists security packages first, with the translated red tag', async () => {
    const { el } = await loaded(box(data()));
    const rows = Array.from(el.querySelectorAll('.apt-table tbody tr'));
    expect(rows.map((r) => r.querySelector('td')!.textContent!.trim())).toEqual([
      'openssl',
      'vim',
      'curl',
    ]);
    expect(rows[0].querySelector('.sev-security')).not.toBeNull();
    expect(rows[0].textContent).toContain('Sécurité');
    expect(rows[1].querySelector('.sev-security')).toBeNull();
    expect(el.querySelector('h1')!.textContent).toContain('Box');
  });

  it('labels the age line as the last successful collection', async () => {
    const { el } = await loaded(box(data()));
    expect(el.querySelector('.box__age')!.textContent!.trim()).toBe(
      'dernière collecte réussie il y a 10 min',
    );
  });

  it('keeps the package name and the security tag on one line (only the version wraps)', async () => {
    const { el } = await loaded(box(data()));
    const cells = el.querySelectorAll('.apt-table tbody tr:first-child td');
    expect(cells[0].classList).toContain('apt-nowrap');
    expect(cells[3].classList).toContain('apt-nowrap');
    expect(cells[1].classList).not.toContain('apt-nowrap');
  });

  it('never breaks a version inside itself and scrolls the table on a narrow screen', async () => {
    const { el } = await loaded(box(data()));
    expect(el.querySelector('.apt-scroll > .apt-table')).not.toBeNull();
    const cell = el.querySelectorAll('.apt-table tbody tr:first-child td')[1];
    const versions = Array.from(cell.querySelectorAll('.apt-v')).map((v) => v.textContent?.trim());
    expect(versions).toEqual(['3.0.13-0', '3.0.13-1']);
    expect(cell.textContent?.replace(/\s+/g, ' ').trim()).toBe('3.0.13-0 → 3.0.13-1');
  });

  it('hides the reboot block when no reboot is required', async () => {
    const { el } = await loaded(box(data()));
    expect(el.querySelector('.box__reboot')).toBeNull();
  });

  it('shows the reboot block with the packages when a reboot is required', async () => {
    const { el } = await loaded(
      box(data({ reboot_required: true, reboot_pkgs: ['linux-image-6.8'] })),
    );
    expect(el.querySelector('.box__reboot')!.textContent).toContain('linux-image-6.8');
  });

  it('lists failed units in red', async () => {
    const { el } = await loaded(box(data({ failed_units: ['nginx.service'] })));
    expect(el.querySelector('.box__failed .unit-failed')!.textContent).toContain('nginx.service');
  });

  it('says there is no failed unit otherwise', async () => {
    const { el } = await loaded(box(data()));
    expect(el.querySelector('.unit-failed')).toBeNull();
    expect(el.querySelector('.box__failed')!.textContent).toContain('Aucune');
  });

  it('flags the disk at 90 %', async () => {
    const { el } = await loaded(box(data({ disk: { mount: '/', used_pct: 90 } })));
    expect(el.querySelector('p-progressbar.disk--critical')).not.toBeNull();
  });

  it('does not flag the disk at 89 %', async () => {
    const { el } = await loaded(box(data({ disk: { mount: '/', used_pct: 89 } })));
    expect(el.querySelector('p-progressbar')).not.toBeNull();
    expect(el.querySelector('.disk--critical')).toBeNull();
  });

  it('shows memory available / total via the translated unit', async () => {
    const { el } = await loaded(box(data()));
    const mem = el.querySelector('.box__memory')!.textContent!;
    expect(mem).toContain('3000');
    expect(mem).toContain('8000');
    expect(mem).toContain('Mo');
  });

  it('ok=false shows the error and still the last good data', async () => {
    const { el } = await loaded(box(data(), { ok: false, error: 'ssh timeout' }));
    expect(el.querySelector('p-message')!.textContent).toContain('ssh timeout');
    expect(el.textContent).toContain('dernière collecte réussie');
    expect(el.textContent).toContain('openssl');
  });

  it('shows the « Sauvegardes » card right after « Mises à jour en attente »', async () => {
    const { el } = await loaded(box(data()));
    const pending = el.querySelector('.box__pending')!;
    const card = pending.nextElementSibling!;
    expect(card.tagName.toLowerCase()).toBe('app-backups-panel');
    expect(card.classList).toContain('box__block');
    expect(card.textContent).toContain('Sauvegardes');
  });

  it('keeps the « Sauvegardes » card when the box was never collected', async () => {
    const { el } = await loaded(box(null));
    expect(el.querySelector('app-backups-panel')!.textContent).toContain('Dumps des bases');
  });

  it('never collected says so instead of rendering blocks', async () => {
    const { el } = await loaded(box(null));
    expect(el.textContent).toContain('jamais collecté');
    expect(el.querySelector('.apt-table')).toBeNull();
  });

  it('an HTTP failure shows a p-message error and no skeleton', async () => {
    const { el } = await loaded('error');
    expect(el.querySelector('p-message')).not.toBeNull();
    expect(el.querySelector('p-skeleton')).toBeNull();
  });

  it('marks the box visited on destroy when data was loaded', async () => {
    const { harness, mark } = await loaded(box(data()));
    expect(mark).not.toHaveBeenCalled();
    harness.fixture.destroy();
    expect(mark).toHaveBeenCalledWith('box');
  });

  it('does not mark the visit after a failed load', async () => {
    const { harness, mark } = await loaded('error');
    harness.fixture.destroy();
    expect(mark).not.toHaveBeenCalled();
  });

  it('does not mark the visit when nothing was ever collected', async () => {
    const { harness, mark } = await loaded(box(null));
    harness.fixture.destroy();
    expect(mark).not.toHaveBeenCalled();
  });
  describe('services to restart (needrestart)', () => {
    const nr = (services: string[], kernel: 'current' | 'pending' = 'current') => ({
      needrestart: { services, kernel, checked_at: '2026-11-21T11:40:00Z' },
    });

    it('lists the services still running replaced libraries, with the check age', async () => {
      const { el } = await loaded(box(data(nr(['nginx.service', 'postgresql@16-main.service']))));
      const items = Array.from(el.querySelectorAll('.box__restart .unit-restart .unit-name'));
      expect(items.map((i) => i.textContent!.trim())).toEqual(['nginx.service', 'postgresql@16-main.service']);
      expect(el.querySelector('.box__restart')!.textContent).toContain('il y a 20 min');
      expect(el.querySelector('.restart-kernel')).toBeNull();
    });

    it('says when nothing waits for a restart, and flags a pending kernel', async () => {
      const { el } = await loaded(box(data(nr([], 'pending'))));
      expect(el.querySelector('.unit-restart')).toBeNull();
      expect(el.querySelector('.box__restart')!.textContent).toContain('Aucun service');
      expect(el.querySelector('.restart-kernel')).not.toBeNull();
    });

    it('says the list is not collected when the root timer is missing', async () => {
      const { el } = await loaded(box(data()));
      expect(el.querySelector('.box__restart')!.textContent).toContain('fleet-needrestart');
    });
  });

  it('tags Redis and PostgreSQL as never restarted automatically (OPERATIONS §3.29)', async () => {
    const { el } = await loaded(
      box(
        data({
          needrestart: {
            services: ['nginx.service', 'redis-server.service', 'postgresql@16-main.service'],
            kernel: 'current',
            checked_at: '2026-11-21T11:40:00Z',
          },
        }),
      ),
    );
    const items = Array.from(el.querySelectorAll('.box__restart .unit-restart'));
    expect(items.map((i) => i.querySelector('.unit-manual') !== null)).toEqual([false, true, true]);
    expect(items[1].textContent).toContain('jamais redémarré automatiquement');
  });

  describe('pending updates card', () => {
    const pending = (el: HTMLElement) => el.querySelector('.box__pending')!;

    it('sums up security and other updates, reboot, kernel and restarts', async () => {
      const { el } = await loaded(
        box(
          data({
            reboot_required: true,
            reboot_pkgs: ['linux-image-6.8'],
            needrestart: {
              services: ['nginx.service', 'redis-server.service'],
              kernel: 'pending',
              checked_at: '2026-11-21T11:40:00Z',
            },
          }),
        ),
      );
      const card = pending(el);
      expect(card.textContent).toContain('Mises à jour en attente');
      expect(card.querySelector('.pending__security')!.textContent!.trim()).toBe('1');
      expect(card.querySelector('.pending__other')!.textContent!.trim()).toBe('2');
      expect(card.querySelector('.pending__reboot')!.textContent).toContain('Oui');
      expect(card.querySelector('.pending__reboot')!.textContent).toContain('1 paquet(s)');
      expect(card.querySelector('.pending__kernel')!.textContent).toContain('attend un redémarrage');
      expect(card.querySelector('.pending__restart')!.textContent).toContain('2');
      expect(card.querySelector('.pending__manual')!.textContent).toContain('redis-server.service');
      expect(card.querySelector('.pending__manual')!.textContent).toContain('§3.29');
    });

    it('says nothing is pending on a clean box', async () => {
      const { el } = await loaded(
        box(data({ apt: [], needrestart: { services: [], kernel: 'current', checked_at: '2026-11-21T11:40:00Z' } })),
      );
      expect(pending(el).textContent).toContain('Rien en attente');
      expect(pending(el).querySelector('.pending__manual')).toBeNull();
      expect(pending(el).querySelector('.pending__reboot')!.textContent).toContain('Non');
    });

    it('says restarts are unknown without the needrestart timer', async () => {
      const { el } = await loaded(box(data()));
      expect(pending(el).querySelector('.pending__restart')!.textContent).toContain('fleet-needrestart');
      expect(pending(el).querySelector('.pending__kernel')!.textContent).toContain('Inconnu');
    });
  });

  describe('update prompt', () => {
    const copyButton = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.box__copy button');

    it('copies the prompt for exactly the listed packages', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
      const { el, harness } = await loaded(box(data()));
      copyButton(el)!.click();
      await settle(harness.fixture);
      const text = writeText.mock.calls[0][0] as string;
      expect(text).toContain('`openssl` 3.0.13-0 → 3.0.13-1 (noble-security)');
      expect(text).toContain('--only-upgrade openssl vim curl');
      expect(text.indexOf('openssl')).toBeLessThan(text.indexOf('`vim`'));
      expect(el.querySelector('.box__manual')).toBeNull();
      vi.unstubAllGlobals();
    });

    it('shows the prompt inline when the clipboard is unavailable', async () => {
      vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
      const { el, harness } = await loaded(box(data()));
      copyButton(el)!.click();
      await settle(harness.fixture);
      expect(el.querySelector<HTMLTextAreaElement>('.box__manual')!.value).toContain('--only-upgrade');
      vi.unstubAllGlobals();
    });

    it('offers no button when there is nothing to upgrade', async () => {
      const { el } = await loaded(box(data({ apt: [] })));
      expect(copyButton(el)).toBeNull();
    });

    it('replaces the button by a notice when a value has an unexpected shape', async () => {
      const d = data();
      d.apt[0] = { ...d.apt[0], package: 'vim; reboot' };
      const { el } = await loaded(box(d));
      expect(copyButton(el)).toBeNull();
      expect(el.querySelector('.box__apt')!.textContent).toContain('forme inattendue');
    });
  });
});
