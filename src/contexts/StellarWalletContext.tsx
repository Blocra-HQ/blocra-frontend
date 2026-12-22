// Varial wallet: connect it in the browser, and link it to the signed-in
// BlocRA account by signing a one-time challenge.
//
// A wallet is never a way to sign in; people sign in with Google or GitHub.
// Linking proves control of the account so reports and sources can be tied
// to it:
//   POST /api/auth/wallet/challenge {account}             → {challenge}
//   Varial signMessage(challenge)                          (SEP-53)
//   POST /api/auth/wallet/verify {challenge, signature}    → {wallet}
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  getAddress,
  isConnected as varialInstalled,
  requestAccess,
  signMessage,
} from "@stellar/freighter-api";
import { apiClient } from "@/lib/api";
import { NETWORK_PASSPHRASE } from "@/integrations/stellar-network";

interface StellarWalletContextType {
  /** Varial has granted this site an address. */
  isConnected: boolean;
  address: string | null;
  isConnecting: boolean;
  error: string | null;
  /** Ask Varial for access and remember the account in this browser. */
  connectWallet: () => Promise<string>;
  /** Forget the account in this browser (the account link stays). */
  disconnectWallet: () => void;
  /** Sign a challenge and link the wallet to the signed-in account. */
  linkWallet: () => Promise<string>;
}

const StellarWalletContext = createContext<StellarWalletContextType | undefined>(undefined);

const STORAGE_KEYS = {
  ADDRESS: "stellar_wallet_address",
  // Old keys, purged so earlier sessions don't linger.
  LEGACY: ["wallet_address", "wallet_type", "wallet_chain_id", "auth_token", "demo_user", "admin_token"],
};

const VARIAL_URL = "https://varialwallet.com/";

function toBase64(signed: string | Uint8Array | null): string {
  if (!signed) throw new Error("The wallet did not sign the message.");
  if (typeof signed === "string") return signed;
  let binary = "";
  signed.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

export function StellarWalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    STORAGE_KEYS.LEGACY.forEach((k) => localStorage.removeItem(k));
    const saved = localStorage.getItem(STORAGE_KEYS.ADDRESS);
    if (saved) setAddress(saved);
  }, []);

  const connectWallet = useCallback(async () => {
    setIsConnecting(true);
    setError(null);
    try {
      const installed = await varialInstalled();
      if (!installed.isConnected) {
        window.open(VARIAL_URL, "_blank", "noopener");
        throw new Error("Varial is not installed. Install it, then try again.");
      }
      const access = await requestAccess();
      if (access.error || !access.address) {
        throw new Error(access.error?.message || "Wallet access was declined.");
      }
      localStorage.setItem(STORAGE_KEYS.ADDRESS, access.address);
      setAddress(access.address);
      return access.address;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect wallet");
      throw err;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnectWallet = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.ADDRESS);
    setAddress(null);
  }, []);

  const linkWallet = useCallback(async () => {
    setError(null);
    try {
      // Use the account Varial has selected now, not a stale saved one.
      const current = await getAddress();
      const account = current.address || address || (await connectWallet());
      const { challenge } = await apiClient.post<{ challenge: string }>("/auth/wallet/challenge", { account });
      const signed = await signMessage(challenge, { address: account, networkPassphrase: NETWORK_PASSPHRASE });
      if (signed.error) throw new Error(signed.error.message || "Signing was declined.");
      await apiClient.post("/auth/wallet/verify", { challenge, signature: toBase64(signed.signedMessage) });
      localStorage.setItem(STORAGE_KEYS.ADDRESS, account);
      setAddress(account);
      return account;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Linking the wallet failed");
      throw err;
    }
  }, [address, connectWallet]);

  return (
    <StellarWalletContext.Provider
      value={{ isConnected: !!address, address, isConnecting, error, connectWallet, disconnectWallet, linkWallet }}
    >
      {children}
    </StellarWalletContext.Provider>
  );
}

export function useStellarWallet() {
  const context = useContext(StellarWalletContext);
  if (!context) throw new Error("useStellarWallet must be used within a StellarWalletProvider");
  return context;
}
