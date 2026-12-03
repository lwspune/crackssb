// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { AttemptsCalculator } from '../AttemptsCalculator.tsx';
import type { SaveLeadResult } from '@/app/actions/lead.ts';
import { SERIES } from '@/eligibility/__tests__/fixture.ts';

afterEach(cleanup);

const TODAY = '2026-11-30';
const saved = () => vi.fn(async (): Promise<SaveLeadResult> => ({ ok: true }));

function fill(dob: string, now: string, contact = true) {
  fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: dob } });
  fireEvent.change(screen.getByLabelText(/^studying now/i), { target: { value: now } });
  if (!contact) return;
  fireEvent.change(screen.getByLabelText(/^candidate’s name/i), { target: { value: 'Test Candidate' } });
  fireEvent.change(screen.getByLabelText(/^mobile number/i), { target: { value: '98765 43210' } });
  fireEvent.change(screen.getByLabelText(/^city/i), { target: { value: 'Pune' } });
  fireEvent.click(screen.getByLabelText(/i agree to cadetprep/i));
}
const check = () => fireEvent.click(screen.getByRole('button', { name: /see my attempts/i }));

const order = () => screen.getAllByRole('article').map((a) => a.querySelector('h3')?.textContent);

describe('AttemptsCalculator (D44, D46)', () => {
  it('lists entries by their first sitting, earliest first: RIMC in June before RMS in December', async () => {
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={saved()} />);
    fill('2015-01-01', 'class-7');
    check();
    await screen.findAllByRole('article');
    expect(order().slice(0, 3)).toEqual(['RIMC Dehradun, Class 8', 'Rashtriya Military School, Class 9', 'Sainik School, Class 9']);
    expect(order()[3]).toBe('NDA');
  });

  it('puts the exam aimed for first, marked, and saves the choice', async () => {
    const save = saved();
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={save} />);
    fill('2015-01-01', 'class-7');
    fireEvent.change(screen.getByLabelText(/exam you’re aiming for/i), { target: { value: 'aissee' } });
    check();
    await screen.findAllByRole('article');
    expect(order()[0]).toBe('Sainik School, Class 9');
    expect(within(screen.getAllByRole('article')[0]).getByText(/your choice/i)).toBeTruthy();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ exam: 'aissee' }));
  });

  it('says so first when the exam aimed for is not open, and why; the rest still show', async () => {
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={saved()} />);
    fill('2015-01-01', 'class-7');
    fireEvent.click(screen.getByLabelText(/^female$/i));
    fireEvent.change(screen.getByLabelText(/exam you’re aiming for/i), { target: { value: 'tes' } });
    fireEvent.click(screen.getByLabelText(/^unmarried$/i));
    check();
    const note = await screen.findByRole('status');
    expect(note.textContent).toMatch(/army tes.*not open to you.*men only/i);
    expect(order()[0]).toBe('RIMC Dehradun, Class 8');
  });

  it('asks marital status, with nothing chosen, from Class 11 or for an officer exam; not for a younger child', async () => {
    const save = saved();
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={save} />);
    fill('2015-01-01', 'class-7');
    expect(screen.queryByRole('group', { name: /marital status/i })).toBeNull();
    fireEvent.change(screen.getByLabelText(/exam you’re aiming for/i), { target: { value: 'nda' } });
    const marital = screen.getByRole('group', { name: /marital status/i });
    expect(within(marital).getAllByRole('radio').some((r) => (r as HTMLInputElement).checked)).toBe(false);
    check();
    expect((await screen.findByRole('alert')).textContent).toMatch(/marital/i);
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/^unmarried$/i));
    check();
    await screen.findAllByRole('article');
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ marital: 'unmarried', exam: 'nda' }));
  });

  it('needs the candidate’s name', async () => {
    const save = saved();
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={save} />);
    fill('2016-05-10', 'class-5');
    fireEvent.change(screen.getByLabelText(/^candidate’s name/i), { target: { value: '' } });
    check();
    expect((await screen.findByRole('alert')).textContent).toMatch(/name/i);
    expect(save).not.toHaveBeenCalled();
  });

  it('names the Class 12 subjects so a PCB student finds theirs: only Physics and Maths change the answer', () => {
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={saved()} />);
    fireEvent.change(screen.getByLabelText(/^studying now/i), { target: { value: 'class-11' } });
    const options = [...(screen.getByLabelText(/class 12 subjects/i) as HTMLSelectElement).options].map((o) => [o.value, o.textContent]);
    expect(options).toEqual([
      ['', 'Not sure yet'],
      ['pcm', 'Physics, Chemistry and Maths (PCM)'],
      ['pm', 'Physics and Maths, without Chemistry (e.g. with Computer Science)'],
      ['other', 'Biology without Maths (PCB), commerce, arts or other'],
    ]);
  });

  it('asks only what the answer needs: subjects from Class 11, degree and year only in college', () => {
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={saved()} />);
    expect(screen.queryByLabelText(/class 12 subjects/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^studying now/i), { target: { value: 'class-11' } });
    expect(screen.getByLabelText(/class 12 subjects/i)).toBeTruthy();
    expect(screen.queryByLabelText(/^degree$/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^studying now/i), { target: { value: 'college' } });
    expect(screen.getByLabelText(/^degree$/i)).toBeTruthy();
    expect(screen.getByLabelText(/year of degree/i)).toBeTruthy();
  });

  it('asks for a mobile number (a parent’s, under 18), a city and consent, and says what is kept', () => {
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={saved()} />);
    const mobile = screen.getByLabelText(/^mobile number/i) as HTMLInputElement;
    expect(mobile.type).toBe('tel');
    expect(mobile.autocomplete).toBe('tel-national');
    expect(screen.getByText(/parent’s number if you are under 18/i)).toBeTruthy();
    expect((screen.getByLabelText(/^city/i) as HTMLInputElement).autocomplete).toBe('address-level2');
    expect(screen.getByLabelText(/18 or over, or a parent or guardian/i)).toBeTruthy();
  });

  it('shows no results until the name, number, city and consent are in, and saves nothing until then', async () => {
    const save = saved();
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={save} />);
    fill('2016-05-10', 'class-5', false);
    check();
    expect((await screen.findByRole('alert')).textContent).toMatch(/name/i);
    fireEvent.change(screen.getByLabelText(/^candidate’s name/i), { target: { value: 'Test Candidate' } });
    check();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/mobile/i));
    expect(screen.queryByRole('article')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('saves everything entered, then shows an open sitting with its closing date and PYQ Vault link', async () => {
    const save = saved();
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={save} />);
    fill('2016-05-10', 'class-5');
    check();
    const card = await screen.findByRole('article', { name: /sainik school, class 6/i });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Test Candidate', phone: '98765 43210', city: 'Pune', consent: true, dob: '2016-05-10', stage: { kind: 'school', cls: 5 }, website: '' }));
    expect(within(card).getByText(/AISSEE 2027/)).toBeTruthy();
    expect(within(card).getByText(/applications close 2 dec 2026/i)).toBeTruthy();
    const pyq = within(card).getByRole('link', { name: /aissee class 6 mocks.*opens in a new tab/i }) as HTMLAnchorElement;
    expect(pyq.href).toBe('https://www.pyqvault.com/mock/exam/aissee-6');
    expect(pyq.target).toBe('_blank');
    expect(pyq.rel).toMatch(/noopener/);
  });

  it('shows the server’s refusal and no results when the save fails', async () => {
    const save = vi.fn(async (): Promise<SaveLeadResult> => ({ ok: false, message: 'Too many tries from this number today. Try again tomorrow.' }));
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={save} />);
    fill('2016-05-10', 'class-5');
    check();
    expect((await screen.findByRole('alert')).textContent).toMatch(/too many tries/i);
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('counts the sittings, marks the expected ones, and folds a long list away', async () => {
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={saved()} />);
    fill('2010-01-15', 'class-11');
    fireEvent.change(screen.getByLabelText(/class 12 subjects/i), { target: { value: 'pcm' } });
    fireEvent.click(screen.getByLabelText(/^unmarried$/i));
    check();
    const nda = await screen.findByRole('article', { name: /^nda/i });
    expect(within(nda).getByText(/^3 sittings$/i)).toBeTruthy();
    expect(within(nda).getAllByText(/expected/i).length).toBeGreaterThan(0);
    expect(within(nda).getByRole('link', { name: /ssb/i })).toBeTruthy();
    const ota = screen.getByRole('article', { name: /cds: ota/i });
    expect(within(ota).getByText(/all 7 sittings/i).closest('summary')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /entries open to you/i }).textContent).not.toMatch(/in all/i);
    // A new notice can be out before its series is moved to it, so Expected never claims there is none.
    expect(document.body.textContent).toMatch(/Expected means the dates follow the latest notice read here/);
    expect(document.body.textContent).not.toMatch(/no notice/i);
  });

  it('says why an entry is closed', async () => {
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={saved()} />);
    fill('2016-05-10', 'class-5');
    fireEvent.click(screen.getByLabelText(/^female$/i));
    check();
    const closed = await screen.findByRole('region', { name: /not open/i });
    expect(within(closed).getByText(/army tes/i).closest('li')?.textContent).toMatch(/men only/i);
  });

  it('refuses a date of birth that cannot be right, before saving', async () => {
    const save = saved();
    render(<AttemptsCalculator series={SERIES} today={TODAY} save={save} />);
    fill('2030-01-01', 'class-5');
    check();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/date of birth/i));
    expect(save).not.toHaveBeenCalled();
  });
});
