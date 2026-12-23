import { afterEach, describe, expect, it, vi } from 'vitest';
import { accessories, getAccessoryLinkPrice, getAccessoryTransferPrice } from '../accessories';
import { convertPublicArsToMarketPrice } from '@/lib/markets/pricing';

const precios = () =>
  Object.fromEntries(
    accessories.map((a) => [a.code, [a.price, getAccessoryTransferPrice(a), getAccessoryLinkPrice(a)]])
  );
const mangoMx = () =>
  convertPublicArsToMarketPrice(
    getAccessoryLinkPrice(accessories.find((a) => a.code === 'mango_golpe')!),
    'mx'
  );

describe('precios de accesorios por fecha', () => {
  afterEach(() => vi.useRealTimers());

  it('cambian solos el 02/01/2027 a las 00:00 de Argentina, sin mover el exterior', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T23:59:59-03:00'));
    expect(precios()).toEqual({
      soldador: [115000, 115000, 132250],
      mango_golpe: [65000, 65000, 74750],
      base_remachadora: [70000, 70000, 80500],
    });
    const antes = mangoMx();

    vi.setSystemTime(new Date('2027-01-02T00:00:00-03:00'));
    expect(precios()).toEqual({
      soldador: [129000, 129000, 148350],
      mango_golpe: [64500, 64500, 74175],
      base_remachadora: [86000, 86000, 98900],
    });
    expect(mangoMx()).toBe(antes);
  });
});
