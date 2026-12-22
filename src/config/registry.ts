// Registry location without pulling in @stellar/stellar-sdk, so light pages
// (the landing page, Verified Reports) can link to it cheaply.
export type StellarNetwork = "mainnet" | "testnet";

/** Network the registry and wallet use. Testnet unless set otherwise. */
export const REGISTRY_NETWORK: StellarNetwork = import.meta.env.VITE_STELLAR_NETWORK === "mainnet" ? "mainnet" : "testnet";

/** Testnet deployment from blocra-contracts; override with VITE_REPORT_REGISTRY_CONTRACT_ID. */
export const REPORT_REGISTRY_ID: string =
  import.meta.env.VITE_REPORT_REGISTRY_CONTRACT_ID || "CD7UABTKAOO2EZ2A543GIIHQED6PPMIPK2NU47W5GKCRDJ26UPZ45CPW";

export const EXPLORER_BASE = `https://stellar.expert/explorer/${REGISTRY_NETWORK === "mainnet" ? "public" : "testnet"}`;
export const REGISTRY_EXPLORER_URL = `${EXPLORER_BASE}/contract/${REPORT_REGISTRY_ID}`;
