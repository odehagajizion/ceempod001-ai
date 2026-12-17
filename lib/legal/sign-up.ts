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

export const PAYMENTS_READY: boolean = false;

/** The declarations to show at registration, or null while sign-up is closed. Arguments other than `now`: tests only. */
export function signUpDeclarations(
  now: Date = new Date(),
  paymentsReady: boolean = PAYMENTS_READY || testFixtureEnabled(),
  declarations: (now: Date) => DeclarationItem[] | null = openDeclarations,
): DeclarationItem[] | null {
  return paymentsReady ? declarations(now) : null;
}
