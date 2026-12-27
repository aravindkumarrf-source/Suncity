import { GAME_PRICE_INR, GAME_TRIAL_PRICE_INR, type LicenseEdition } from '../game/types';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

export function trackAnalyticsEvent(
  eventName: string,
  params?: Record<string, unknown>
): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  try {
    window.gtag('event', eventName, params ?? {});
  } catch {
    // Ignore analytics errors if blocked by browser extensions
  }
}

function buildPlanItem(edition: LicenseEdition) {
  const isTrial = edition === 'trial';
  const price = isTrial ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR;
  return {
    item_id: isTrial ? 'sunline_monthly_pass' : 'sunline_founders_edition',
    item_name: isTrial
      ? 'Sunline City Monthly Subscription'
      : 'Sunline City Founders Edition All-Access Studio Pass',
    price,
    quantity: 1,
  };
}

export function trackBeginCheckout(edition: LicenseEdition): void {
  const value = edition === 'trial' ? GAME_TRIAL_PRICE_INR : GAME_PRICE_INR;
  trackAnalyticsEvent('begin_checkout', {
    currency: 'INR',
    value,
    items: [buildPlanItem(edition)],
  });
}

export function trackPurchaseSubmitted(
  edition: LicenseEdition,
  transactionId: string,
  amountInr: number
): void {
  trackAnalyticsEvent('purchase', {
    transaction_id: transactionId,
    currency: 'INR',
    value: amountInr,
    items: [buildPlanItem(edition)],
  });
}
