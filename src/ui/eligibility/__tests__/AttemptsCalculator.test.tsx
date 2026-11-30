// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import { AttemptsCalculator } from '../AttemptsCalculator.tsx';
import type { SaveLeadResult } from '@/app/actions/lead.ts';

afterEach(cleanup);

const TODAY = '2026-11-30';
const saved = () => vi.fn(async (): Promise<SaveLeadResult> => ({ ok: true }));

function fill(dob: string, now: string, contact = true) {
  fireEvent.change(screen.getByLabelText(/date of birth/i), { target: { value: dob } });
  fireEvent.change(screen.getByLabelText(/^studying now/i), { target: { value: now } });
  if (!contact) return;
  fireEvent.change(screen.getByLabelText(/^mobile number/i), { target: { value: '98765 43210' } });
  fireEvent.change(screen.getByLabelText(/^city/i), { target: { value: 'Pune' } });
  fireEvent.click(screen.getByLabelText(/i agree to cadetprep/i));
}
const check = () => fireEvent.click(screen.getByRole('button', { name: /see my attempts/i }));

describe('AttemptsCalculator (D44)', () => {
  it('asks only what the answer needs: subjects from Class 11, degree and year only in college', () => {
    render(<AttemptsCalculator today={TODAY} save={saved()} />);
    expect(screen.queryByLabelText(/class 12 subjects/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^studying now/i), { target: { value: 'class-11' } });
    expect(screen.getByLabelText(/class 12 subjects/i)).toBeTruthy();
    expect(screen.queryByLabelText(/^degree$/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/^studying now/i), { target: { value: 'college' } });
    expect(screen.getByLabelText(/^degree$/i)).toBeTruthy();
    expect(screen.getByLabelText(/year of degree/i)).toBeTruthy();
  });

  it('asks for a mobile number (a parent’s, under 18), a city and consent, and says what is kept', () => {
    render(<AttemptsCalculator today={TODAY} save={saved()} />);
    const mobile = screen.getByLabelText(/^mobile number/i) as HTMLInputElement;
    expect(mobile.type).toBe('tel');
    expect(mobile.autocomplete).toBe('tel-national');
    expect(screen.getByText(/parent’s number if you are under 18/i)).toBeTruthy();
    expect((screen.getByLabelText(/^city/i) as HTMLInputElement).autocomplete).toBe('address-level2');
    expect(screen.getByLabelText(/18 or over, or a parent or guardian/i)).toBeTruthy();
  });

  it('shows no results until the number, city and consent are in, and saves nothing until then', async () => {
    const save = saved();
    render(<AttemptsCalculator today={TODAY} save={save} />);
    fill('2016-05-10', 'class-5', false);
    check();
    expect((await screen.findByRole('alert')).textContent).toMatch(/mobile/i);
    expect(screen.queryByRole('article')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('saves everything entered, then shows an open sitting with its closing date and PYQ Vault link', async () => {
    const save = saved();
    render(<AttemptsCalculator today={TODAY} save={save} />);
    fill('2016-05-10', 'class-5');
    check();
    const card = await screen.findByRole('article', { name: /sainik school, class 6/i });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ phone: '98765 43210', city: 'Pune', consent: true, dob: '2016-05-10', stage: { kind: 'school', cls: 5 }, website: '' }));
    expect(within(card).getByText(/AISSEE 2027/)).toBeTruthy();
    expect(within(card).getByText(/applications close 2 dec 2026/i)).toBeTruthy();
    expect((within(card).getByRole('link', { name: /aissee class 6 mocks/i }) as HTMLAnchorElement).href).toBe('https://www.pyqvault.com/mock/exam/aissee-6');
  });

  it('shows the server’s refusal and no results when the save fails', async () => {
    const save = vi.fn(async (): Promise<SaveLeadResult> => ({ ok: false, message: 'Too many tries from this number today. Try again tomorrow.' }));
    render(<AttemptsCalculator today={TODAY} save={save} />);
    fill('2016-05-10', 'class-5');
    check();
    expect((await screen.findByRole('alert')).textContent).toMatch(/too many tries/i);
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('counts the sittings, marks the expected ones, and folds a long list away', async () => {
    render(<AttemptsCalculator today={TODAY} save={saved()} />);
    fill('2010-01-15', 'class-11');
    fireEvent.change(screen.getByLabelText(/class 12 subjects/i), { target: { value: 'pcm' } });
    check();
    const nda = await screen.findByRole('article', { name: /^nda/i });
    expect(within(nda).getByText(/^3 sittings$/i)).toBeTruthy();
    expect(within(nda).getAllByText(/expected/i).length).toBeGreaterThan(0);
    expect(within(nda).getByRole('link', { name: /ssb/i })).toBeTruthy();
    const ota = screen.getByRole('article', { name: /cds: ota/i });
    expect(within(ota).getByText(/all 7 sittings/i).closest('summary')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /entries open to you/i }).textContent).not.toMatch(/in all/i);
  });

  it('says why an entry is closed', async () => {
    render(<AttemptsCalculator today={TODAY} save={saved()} />);
    fill('2016-05-10', 'class-5');
    fireEvent.click(screen.getByLabelText(/^female$/i));
    check();
    const closed = await screen.findByRole('region', { name: /not open/i });
    expect(within(closed).getByText(/army tes/i).closest('li')?.textContent).toMatch(/men only/i);
  });

  it('refuses a date of birth that cannot be right, before saving', async () => {
    const save = saved();
    render(<AttemptsCalculator today={TODAY} save={save} />);
    fill('2030-01-01', 'class-5');
    check();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/date of birth/i));
    expect(save).not.toHaveBeenCalled();
  });
});
