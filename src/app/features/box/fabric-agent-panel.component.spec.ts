import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MessageService } from '@openng/optimus-ui/api';

import { Cell, FabricAgent } from '../../api';
import { Clock } from '../../shared/fleet/clock';
import { FabricAgentData, FabricAgentEntry } from '../../shared/fleet/source-data';
import { authTestProviders } from '../auth/auth-test-setup.testing';
import { FabricAgentPanelComponent, freshness } from './fabric-agent-panel.component';

const NOW = new Date('2026-12-12T12:00:00Z');

const entry = (over: Partial<FabricAgentEntry> = {}): FabricAgentEntry => ({
  name: 'PC Renaud',
  status: 'online',
  online: true,
  version: '0.1.0+gabcdefabcdef',
  commit: 'abcdefabcdef',
  up_to_date: true,
  reason: '',
  last_connected_at: '2026-12-12T08:00:00Z',
  last_activity_at: '2026-12-12T11:55:00Z',
  ...over,
});

const payload = (agents: FabricAgentEntry[] | null, extra: Partial<FabricAgent> = {}): FabricAgent => ({
  cell: { state: 'green' as Cell['state'], count: 0, collected_at: '2026-12-12T11:50:00Z', error: '', reason: null, notes: [] },
  data: agents
    ? ({
        expected: {
          repo: 'Foxugly/Fabric',
          branch: 'main',
          version: '0.1.0',
          commits: { agent: 'a'.repeat(40), shared: 'b'.repeat(40) },
        },
        agents,
      } satisfies FabricAgentData)
    : null,
  collected_at: agents ? '2026-12-12T11:50:00Z' : null,
  ok: agents ? true : null,
  error: '',
  ...extra,
});

const isAgent = (r: { url: string }) => r.url.endsWith('/api/v1/fabric-agent/');

async function render(body: FabricAgent | 'error') {
  TestBed.configureTestingModule({
    providers: [...authTestProviders(), { provide: Clock, useValue: { now: () => NOW } }, MessageService],
  });
  const fixture = TestBed.createComponent(FabricAgentPanelComponent);
  const http = TestBed.inject(HttpTestingController);
  if (body === 'error') http.expectOne(isAgent).flush('x', { status: 500, statusText: 'err' });
  else http.expectOne(isAgent).flush(body);
  await fixture.whenStable();
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('freshness', () => {
  it('maps up_to_date to current / outdated / unknown', () => {
    expect(freshness(entry())).toBe('current');
    expect(freshness(entry({ up_to_date: false }))).toBe('outdated');
    expect(freshness(entry({ up_to_date: null }))).toBe('unknown');
  });
});

describe('FabricAgentPanelComponent', () => {
  it('shows an online, up-to-date agent with its version and last activity', async () => {
    const el = await render(payload([entry()]));
    const row = el.querySelector('.agent__row')!;
    expect(row.getAttribute('data-freshness')).toBe('current');
    expect(row.textContent).toContain('PC Renaud');
    expect(row.textContent).toContain('En ligne');
    expect(row.textContent).toContain('À jour');
    expect(row.textContent).toContain('0.1.0+gabcdefabcdef');
    expect(row.textContent).toContain('il y a 5 min');
    expect(el.querySelector('.agent__expected')!.textContent).toContain('agent/ aaaaaaaaaa');
    expect(el.querySelector('.agent__how')).toBeNull();
  });

  it('flags an outdated agent with the reason and how to update it', async () => {
    const el = await render(payload([entry({ up_to_date: false, reason: 'behind', online: false, status: 'offline' })]));
    const row = el.querySelector('.agent__row')!;
    expect(row.getAttribute('data-freshness')).toBe('outdated');
    expect(row.textContent).toContain('Hors ligne');
    expect(row.textContent).toContain('En retard');
    expect(row.textContent).toContain('Commit en retard sur main');
    expect(el.querySelector('.agent__how')!.textContent).toContain('git pull');
  });

  it('says when no agent is registered, and shows a collection error', async () => {
    expect((await render(payload([]))).textContent).toContain('Aucun agent');
    TestBed.resetTestingModule();
    const el = await render(payload(null, { ok: false, error: 'FLEET_FABRIC_TOKEN is not set' }));
    expect(el.querySelector('.agent__warn')!.textContent).toContain('FLEET_FABRIC_TOKEN is not set');
  });

  it('says when the API cannot be reached', async () => {
    const el = await render('error');
    expect(el.querySelector('.agent__error')).not.toBeNull();
  });
});
