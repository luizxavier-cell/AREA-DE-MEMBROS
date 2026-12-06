// What a member pays to unlock the courses, and the Pix that pays it.
//
// Every trail of the channel is for its subscribers (the API's
// `subscriber_only`), and the members area sells that as lifetime access:
// one Pix for LIFETIME_MONTHS, the longest term the API sells, which the
// creator then stretches to many years. So the pages never call it a
// subscription: it is "acesso vitalício", paid once.
//
// Pix is the API's only way to pay (`POST /pix_orders`, through Mercado
// Pago): it answers a code to copy and its QR code, and the order turns
// `approved` once the member's bank pays it.
//
// Pure, so the server and the tests share it.
import type { PixCharge, PixStatus } from './types';

/** The term the access is sold in: a year, the longest the API sells. */
export const LIFETIME_MONTHS = 12;

/** The channel's price fields, as `GET /creator_channels/:id` sends them. */
export type ApiChannelPricing = {
  /** A month's price, in cents. */
  brl_cents_subscription_price: number;
  /** The discount the longest term reaches, in basis points (1000 = 10%). */
  basis_point_discount: number;
  /** The shortest term the channel sells, in months. */
  min_subscription_months: number;
};

/**
 * What the API charges for `months` of access (`DiscountedSubscription` in
 * api_lucky): a month's price less a discount that grows with the term
 * (none at the channel's shortest term or below, all of it from 12 months),
 * times the months. With the API's integer divisions, so it matches to the
 * cent.
 */
export function termTotalCents(pricing: ApiChannelPricing, months: number): number {
  const price = pricing.brl_cents_subscription_price;
  const progress =
    months <= pricing.min_subscription_months
      ? 0
      : months >= 12
        ? 10_000
        : Math.floor(((months - 1) * 10_000) / 11);
  const effective = Math.floor((pricing.basis_point_discount * progress) / 10_000);
  const monthly = price - Math.floor((price * effective) / 10_000);
  return monthly * months;
}

/** The Pix the API makes for an order (`POST /pix_orders`). Only the fields used here. */
export type ApiPixOrder = {
  order_code: string;
  /** The Pix "copia e cola" code. */
  qr_code: string;
  /** Its QR code: a PNG, in base64, without the `data:` prefix. */
  qr_code_base64: string;
  total_cents: number;
};

export function toPixCharge(order: ApiPixOrder): PixCharge {
  return {
    code: order.order_code,
    copyPaste: order.qr_code,
    qrImage: `data:image/png;base64,${order.qr_code_base64}`,
    totalCents: order.total_cents,
  };
}

/** An order's status (`GET /pix_orders/:code`). */
export type ApiOrderStatus =
  'pending' | 'approved' | 'canceled' | 'expired' | 'refunded' | 'processing_refund';

/**
 * What a member's Pix came to: `pago` once approved, `pendente` while the
 * bank has not paid it, and `expirado` for every way it can no longer be
 * paid (Mercado Pago drops an unpaid Pix after 24 hours).
 */
export function toPixStatus(status: ApiOrderStatus): PixStatus {
  if (status === 'approved') return 'pago';
  if (status === 'pending') return 'pendente';
  return 'expirado';
}
