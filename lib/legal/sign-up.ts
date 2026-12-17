/**
 * Whether new accounts can be created. Pure: no network, no database.
 *
 * Two separate things must be true (founder decision, 16 December 2026):
 *   1. the Terms, the Privacy Policy and the Age and Eligibility Policy are published (openDeclarations);
 *   2. the payment gateway is in place, for Individuals and Organisations alike (PAYMENTS_READY).
 * So publishing the policies does not open sign-up by itself. Everything that starts or completes a registration asks
 * signUpDeclarations. Members who already registered are asked for new policy versions through openDeclarations, which
 * does not depend on payments.
 *
 * PAYMENTS_READY is a constant, not a setting: opening sign-up is a reviewed change, made with the payment work.
 * The test fixture (a local stack only, never a deployment) lifts it so the forms can still be tested.
 */
// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import { openDeclarations, type DeclarationItem } from './declarations.ts';
import { testFixtureEnabled } from './test-fixture.ts';
import { paystackConfig } from '../payments/paystack.ts';

export const PAYMENTS_READY: boolean = false;

/** This server can take real payments. A test key, or none, keeps sign-up closed. */
const takesRealPayments = () => PAYMENTS_READY && paystackConfig()?.mode === 'live';

/** The declarations to show at registration, or null while sign-up is closed. Arguments other than `now`: tests only. */
export function signUpDeclarations(
  now: Date = new Date(),
  paymentsReady: boolean = takesRealPayments() || testFixtureEnabled(),
  declarations: (now: Date) => DeclarationItem[] | null = openDeclarations,
): DeclarationItem[] | null {
  return paymentsReady ? declarations(now) : null;
}

/**
 * Whether the public landing page says registration is open. The landing site runs without the app's settings, so this uses
 * the reviewed switches only, not this server's Paystack key.
 */
export const signUpAnnounced = (): boolean =>
  (PAYMENTS_READY || testFixtureEnabled()) && openDeclarations() !== null;
