import { describe, expect, it } from 'vitest';
import { summarizeOpenpayFailedAttempts } from '../openpayArgentina';

describe('summarizeOpenpayFailedAttempts', () => {
  it('sin intentos o solo aprobados → null', () => {
    expect(summarizeOpenpayFailedAttempts([])).toBeNull();
    expect(
      summarizeOpenpayFailedAttempts([{ status: 'APPROVED', referenceNumber: 'r1' }])
    ).toBeNull();
  });

  it('resume rechazos con referencias y usa el último estado como código', () => {
    const s = summarizeOpenpayFailedAttempts([
      { status: 'DENIED', referenceNumber: 'ref-a' },
      { status: 'DENIED', referenceNumber: 'ref-b' },
      { status: 'ERROR', referenceNumber: null },
    ]);
    expect(s?.codigo).toBe('ERROR');
    expect(s?.mensaje).toContain('2 intentos rechazados por el banco o la tarjeta (DENIED)');
    expect(s?.mensaje).toContain('1 intento con error en la pasarela (ERROR)');
    expect(s?.mensaje).toContain('Ref. Openpay: ref-a, ref-b');
  });
});
