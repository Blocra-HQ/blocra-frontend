// Sign an ownership challenge with the Varial wallet (SEP-53 signMessage),
// as the account the server names. The wallet must hold that account.
import { getAddress, isConnected, requestAccess, signMessage } from "@stellar/freighter-api";
import { NETWORK_PASSPHRASE } from "@/integrations/stellar-network";

function toBase64(signed: string | Uint8Array | null | undefined): string {
  if (!signed) throw new Error("The wallet did not sign the message.");
  if (typeof signed === "string") return signed;
  let binary = "";
  signed.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

export async function signOwnership(message: string, account: string): Promise<string> {
  const installed = await isConnected();
  if (!installed.isConnected) throw new Error("Varial is not installed. Install it from varialwallet.com, then try again.");
  let current = (await getAddress()).address;
  if (!current) {
    const access = await requestAccess();
    if (access.error || !access.address) throw new Error(access.error?.message || "Wallet access was declined.");
    current = access.address;
  }
  if (current !== account) {
    throw new Error(`Switch Varial to the account ${account.slice(0, 6)}…${account.slice(-6)}; it is set to ${current.slice(0, 6)}…${current.slice(-6)}.`);
  }
  const signed = await signMessage(message, { address: account, networkPassphrase: NETWORK_PASSPHRASE });
  if (signed.error) throw new Error(signed.error.message || "Signing was declined.");
  return toBase64(signed.signedMessage as string | Uint8Array | null);
}
