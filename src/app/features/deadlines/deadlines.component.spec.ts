import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { MessageService } from '@openng/optimus-ui/api';

import { Deadline } from '../../api';
import { authTestProviders } from '../auth/auth-test-setup.testing';
import { DeadlinesComponent } from './deadlines.component';

const row = (over: Partial<Deadline> = {}): Deadline => ({
  id: 1,
  label: 'PAT Dependabot',
  due_on: '2027-10-16',
  note: 'Renouveler',
  days_left: 300,
  state: 'ok' as Deadline['state'],
  updated_at: '2026-12-12T00:00:00Z',
  ...over,
});

const isList = (r: { url: string; method: string }) => r.url.endsWith('/api/v1/deadlines/') && r.method === 'GET';

async function setup() {
  TestBed.configureTestingModule({
    providers: [...authTestProviders([{ path: 'deadlines', component: DeadlinesComponent }]), MessageService],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/deadlines', DeadlinesComponent);
  const http = TestBed.inject(HttpTestingController);
  const settle = async () => {
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
  };
  return { http, settle, el: harness.routeNativeElement as HTMLElement, messages: TestBed.inject(MessageService) };
}

const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('.deadlines__row')) as HTMLElement[];
const click = (root: ParentNode, cls: string) =>
  root.querySelector<HTMLButtonElement>(`.${cls} button, button.${cls}`)!.click();
const type = (selector: string, value: string) => {
  const input = document.body.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
};

async function enterCode(settle: () => Promise<void>, code = '123456') {
  type('.totp-dialog__code', code);
  await settle();
  click(document.body, 'totp-dialog__confirm');
  await settle();
}

describe('DeadlinesComponent', () => {
  it('lists the deadlines, highlighting soon and past ones', async () => {
    const { http, settle, el } = await setup();
    http
      .expectOne(isList)
      .flush([
        row({ id: 3, label: 'Vieux', days_left: -4, state: 'past' as Deadline['state'] }),
        row({ id: 2, label: 'Bientôt', days_left: 20, state: 'soon' as Deadline['state'] }),
        row(),
      ]);
    await settle();
    expect(el.querySelector('h1')!.textContent).toContain('Échéances');
    const [past, soon, ok] = rows(el);
    expect(past.classList).toContain('deadlines__row--past');
    expect(past.textContent).toContain('dépassée de 4 j');
    expect(soon.classList).toContain('deadlines__row--soon');
    expect(soon.textContent).toContain('dans 20 j');
    expect(ok.classList).toContain('deadlines__row--ok');
    expect(ok.textContent).toContain('2027-10-16');
    expect(ok.textContent).toContain('Renouveler');
  });

  it('shows the empty state and the load error', async () => {
    const { http, settle, el } = await setup();
    http.expectOne(isList).flush('x', { status: 500, statusText: 'err' });
    await settle();
    expect(el.querySelector('.deadlines__error')).not.toBeNull();
  });

  it('adds a deadline after the TOTP code, then reloads', async () => {
    const { http, settle, el, messages } = await setup();
    const toast = vi.spyOn(messages, 'add');
    http.expectOne(isList).flush([]);
    await settle();
    expect(el.textContent).toContain('Aucune échéance');
    click(el, 'deadlines__add');
    await settle();
    type('.deadlines__input-label', '  LOCK_REFRESH_TOKEN  ');
    type('.deadlines__input-due', '2027-06-01');
    await settle();
    click(document.body, 'deadlines__save');
    await settle();
    http.expectNone(() => true);
    await enterCode(settle);
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/api/v1/deadlines/'));
    expect(req.request.body).toEqual({ label: 'LOCK_REFRESH_TOKEN', due_on: '2027-06-01', note: '', totp_code: '123456' });
    req.flush(row({ id: 9, label: 'LOCK_REFRESH_TOKEN' }));
    await settle();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }));
    http.expectOne(isList).flush([row({ id: 9, label: 'LOCK_REFRESH_TOKEN' })]);
    await settle();
    expect(rows(el)).toHaveLength(1);
  });

  it('cannot save without a label and a date', async () => {
    const { http, settle, el } = await setup();
    http.expectOne(isList).flush([]);
    await settle();
    click(el, 'deadlines__add');
    await settle();
    const save = document.body.querySelector<HTMLButtonElement>('.deadlines__save button, button.deadlines__save')!;
    expect(save.disabled).toBe(true);
  });

  it('edits with PUT and shows server field errors in the form', async () => {
    const { http, settle, el } = await setup();
    http.expectOne(isList).flush([row()]);
    await settle();
    click(rows(el)[0], 'deadlines__edit');
    await settle();
    expect(document.body.querySelector<HTMLInputElement>('.deadlines__input-label')!.value).toBe('PAT Dependabot');
    click(document.body, 'deadlines__save');
    await settle();
    await enterCode(settle);
    const req = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/api/v1/deadlines/1/'));
    req.flush({ label: ['Too long.'] }, { status: 400, statusText: 'Bad Request' });
    await settle();
    expect(document.body.querySelector('.deadlines__field-error')!.textContent).toContain('Too long.');
  });

  it('deletes after the TOTP code', async () => {
    const { http, settle, el } = await setup();
    http.expectOne(isList).flush([row()]);
    await settle();
    click(rows(el)[0], 'deadlines__delete');
    await settle();
    await enterCode(settle);
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/api/v1/deadlines/1/delete/'));
    expect(req.request.body).toEqual({ totp_code: '123456' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    http.expectOne(isList).flush([]);
  });
});
