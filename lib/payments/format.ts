/** The joining fee as code shows it (P1). No imports, so browser components can use it. */

/**
 * NGN 100, a TEST amount (founder, 17 December 2026: "use a test amount first"). It is what the sign-up page shows before
 * anyone has an account, and it must equal the amount in the database settings (a unit test compares it with the
 * migrations). While `isTestAmount` is true, sign-up cannot open (lib/legal/sign-up.ts).
 */
export const JOINING_FEE: { amountKobo: number; isTestAmount: boolean } = { amountKobo: 10_000, isTestAmount: true };

/** 10000 -> "₦100"; 1050050 -> "₦10,500.50". */
export function formatNaira(kobo: number): string {
  const whole = kobo % 100 === 0;
  return `₦${(kobo / 100).toLocaleString('en-GB', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}
