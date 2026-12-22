// Chains BlocRA can analyze. Stellar is built in and is the only chain a
// default build shows. The other chains (from blocra-research/chains.json,
// every RPC checked by scripts/check_rpcs.py, last verified 2026-11-06) live
// in ./chains-multichain.ts and are loaded on demand, only when
// VITE_ENABLED_CHAINS lists them, so they and their chain code stay out of
// the default bundle. CometBFT chains have type 'cosmos'.

export interface ChainConfig {
  id: string;
  name: string;
  rpcs: string[];
  type: 'stellar' | 'evm' | 'cosmos' | 'solana' | 'starknet' | 'substrate';
  /** Horizon servers (Stellar only). */
  horizon?: string[];
  nativeCurrency: string;
  explorer: string;
}

export const STELLAR: ChainConfig = {
    id: 'stellar',
    name: 'Stellar',
    rpcs: [
      'https://mainnet.sorobanrpc.com',
      'https://soroban-rpc.mainnet.stellar.gateway.fm',
      'https://rpc.lightsail.network',
      'https://stellar.api.onfinality.io/public'
    ],
    horizon: ['https://horizon.stellar.org', 'https://horizon.stellar.lobstr.co'],
    type: 'stellar',
    nativeCurrency: 'XLM',
    explorer: 'https://stellar.expert/explorer/public'
  };

/** Chain ids this build shows: VITE_ENABLED_CHAINS (default "stellar"). */
export const ENABLED_CHAIN_IDS: string[] = (() => {
  const ids = String(import.meta.env.VITE_ENABLED_CHAINS ?? "stellar")
    .split(",")
    .map((s: string) => s.trim().toLowerCase())
    .filter(Boolean);
  return ids.includes("stellar") ? ids : ["stellar", ...ids];
})();

export const MULTICHAIN = ENABLED_CHAIN_IDS.some((id) => id !== "stellar");

/**
 * The enabled chains. Starts as [Stellar]; `loadEnabledChains()` appends the
 * others in place (same array), so code that holds it sees them once loaded.
 */
export const SUPPORTED_CHAINS: ChainConfig[] = [STELLAR];

let loading: Promise<ChainConfig[]> | null = null;

/** Loads the other enabled chains' configs (a separate chunk), once. */
export function loadEnabledChains(): Promise<ChainConfig[]> {
  if (!MULTICHAIN) return Promise.resolve(SUPPORTED_CHAINS);
  loading ??= import("./chains-multichain").then(({ OTHER_CHAINS }) => {
    for (const id of ENABLED_CHAIN_IDS) {
      const chain = OTHER_CHAINS.find((c) => c.id === id);
      if (chain && !SUPPORTED_CHAINS.some((c) => c.id === id)) SUPPORTED_CHAINS.push(chain);
    }
    return SUPPORTED_CHAINS;
  });
  return loading;
}

export function getChain(id: string): ChainConfig | undefined {
  return SUPPORTED_CHAINS.find((c) => c.id === id);
}
