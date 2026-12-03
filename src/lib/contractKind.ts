// What a contract is used for, read from the functions people call on it.
// A hint, not a name: contracts on Stellar have no registered names.

const RULES: [RegExp, string][] = [
  [/swap|route|quote/i, 'Swaps'],
  [/liquidat|borrow|repay|collateral|lend/i, 'Lending'],
  [/^(plant|work|harvest|batch_plant|batch_work|stake|unstake|claim)/i, 'Farming / staking'],
  [/deposit|withdraw|vault/i, 'Deposits'],
  [/^(transfer|approve|mint|burn|transfer_from)$/i, 'Token'],
  [/vote|propos|govern/i, 'Governance'],
  [/bid|auction|offer|order/i, 'Trading'],
  [/price|oracle|lastprice/i, 'Oracle'],
  [/bridge|relay|message/i, 'Bridge / messaging'],
];

export function contractUse(functions: string[] | undefined | null): string | null {
  for (const f of functions ?? []) {
    for (const [re, use] of RULES) if (re.test(f)) return use;
  }
  return null;
}
