/**
 * Ledger account codes. Balances are always derived from postings on these.
 *
 *  - user:wallet:<userId>  LIABILITY  money the platform owes a user (spendable balance)
 *  - escrow:hold:<txId>    LIABILITY  money held for one escrow
 *  - platform:revenue:<C>  REVENUE    platform fees earned
 *  - bank:clearing:<C>     ASSET      money received in the platform's bank account
 */
export function walletCode(userId: string): string {
  return `user:wallet:${userId}`;
}

export function holdCode(transactionId: string): string {
  return `escrow:hold:${transactionId}`;
}

export function revenueCode(currency: string): string {
  return `platform:revenue:${currency}`;
}

export function bankClearingCode(currency: string): string {
  return `bank:clearing:${currency}`;
}
