/** The joining fee as code shows it (P1). No imports, so browser components can use it. */

/**
 * NGN 2,000 (founder, 17 December 2026). It is what the sign-up page shows before anyone has an account, and it must equal
 * the amount in the database settings: change both together (a unit test compares this with the migrations).
 */
export const JOINING_FEE = { amountKobo: 200_000 } as const;

/** 200000 -> "₦2,000"; 1050050 -> "₦10,500.50". */
export function formatNaira(kobo: number): string {
  const whole = kobo % 100 === 0;
  return `₦${(kobo / 100).toLocaleString('en-GB', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}
