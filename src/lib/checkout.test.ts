import { describe, expect, it } from 'vitest';

import {
  LIFETIME_MONTHS,
  termTotalCents,
  toPixCharge,
  toPixStatus,
  type ApiChannelPricing,
} from './checkout';
import { formatPrice } from './utils';

const pricing = (overrides: Partial<ApiChannelPricing> = {}): ApiChannelPricing => ({
  brl_cents_subscription_price: 1990,
  basis_point_discount: 1000,
  min_subscription_months: 1,
  ...overrides,
});

describe('termTotalCents', () => {
  it("charges the year at the month's price when a year is the channel's shortest term", () => {
    expect(termTotalCents(pricing({ min_subscription_months: 12 }), LIFETIME_MONTHS)).toBe(23_880);
  });

  // The API's own figures for its defaults (R$ 19,90, 10%, from 1 month).
  it('discounts longer terms as the API does, to the cent', () => {
    expect([1, 3, 6, 12].map((months) => termTotalCents(pricing(), months))).toEqual([
      1990, 5862, 11_400, 21_492,
    ]);
  });
});

describe('formatPrice', () => {
  it('says cents in reais', () => {
    expect(formatPrice(23_880)).toBe('R$ 238,80');
  });
});

describe('toPixCharge', () => {
  it("makes the API's Pix one to copy and scan", () => {
    expect(
      toPixCharge({
        order_code: 'OR-0123456789abcdef',
        qr_code: '000201…',
        qr_code_base64: 'iVBORw0',
        total_cents: 23_880,
      }),
    ).toEqual({
      code: 'OR-0123456789abcdef',
      copyPaste: '000201…',
      qrImage: 'data:image/png;base64,iVBORw0',
      totalCents: 23_880,
    });
  });
});

describe('toPixStatus', () => {
  it('is paid once approved, pending while pending, and expired otherwise', () => {
    expect(toPixStatus('approved')).toBe('pago');
    expect(toPixStatus('pending')).toBe('pendente');
    for (const status of ['canceled', 'expired', 'refunded', 'processing_refund'] as const) {
      expect(toPixStatus(status)).toBe('expirado');
    }
  });
});
