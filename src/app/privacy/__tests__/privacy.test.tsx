// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import PrivacyPage from '../page.tsx';

afterEach(cleanup);

/** The privacy policy says what is true today (D42), the attempts calculator's leads included (D44 amended). */
describe('PrivacyPage', () => {
  it('says what the attempts calculator keeps, who uses it, and how to have it deleted', () => {
    render(<PrivacyPage />);
    const text = document.body.textContent ?? '';
    expect(text).toMatch(/attempts calculator/i);
    expect(text).toMatch(/candidate’s name, mobile number, city/i);
    expect(text).toMatch(/the exam aimed for/i);
    expect(text).toMatch(/date of birth/i);
    expect(text).toMatch(/contact you about preparation/i);
    expect(text).toMatch(/give the mobile number/i);
    expect(screen.getByText(/updated 30 november 2026/i)).toBeTruthy();
  });
});
