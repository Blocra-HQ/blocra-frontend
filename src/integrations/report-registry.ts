// BlocRA report registry (blocra-contracts/report_registry) on Stellar.
//
// Publishing records a report file's sha256 with its author, chain, analyzed
// contract and title; verifying recomputes the hash of a file and looks it up.
import { Buffer } from "buffer";
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { invokeContract, readContract } from "@/integrations/soroban";

import { REPORT_REGISTRY_ID, REGISTRY_EXPLORER_URL } from "@/config/registry";
export { REPORT_REGISTRY_ID, REGISTRY_EXPLORER_URL };

// report_registry/src/errors.rs
const ERRORS: Record<number, string> = {
  2: "That report does not exist.",
  3: "This exact report has already been published.",
  4: "Title, chain or contract is empty or too long.",
  6: "This report is already revoked.",
  8: "Publishing is paused right now.",
};

export interface PublishedReport {
  id: number;
  author: string;
  reportHash: string;
  title: string;
  chain: string;
  subject: string;
  uri: string | null;
  publishedAt: Date;
  revoked: boolean;
}

export async function sha256(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const bytesArg = (b: Uint8Array) => xdr.ScVal.scvBytes(Buffer.from(b));
const str = (s: string) => nativeToScVal(s, { type: "string" });

/** Publishes `file`'s hash as `author`; Varial asks the user to sign. */
export async function publishReport(input: {
  author: string;
  file: Blob;
  title: string;
  chain: string;
  subject: string;
}): Promise<{ id: number; hash: string; txHash: string }> {
  const digest = await sha256(input.file);
  const { result, hash } = await invokeContract<bigint>(
    REPORT_REGISTRY_ID,
    "publish_report",
    [
      new Address(input.author).toScVal(),
      bytesArg(digest),
      str(input.title.slice(0, 120)),
      str(input.chain.slice(0, 32)),
      str(input.subject.slice(0, 128)),
      xdr.ScVal.scvVoid(),
    ],
    input.author,
    ERRORS,
  );
  return { id: Number(result), hash: toHex(digest), txHash: hash };
}

interface RawReport {
  id: bigint;
  author: string;
  report_hash: Uint8Array;
  title: string;
  chain: string;
  subject: string;
  uri?: string | null;
  published_at: bigint;
  revoked: boolean;
}

function fromRaw(raw: RawReport): PublishedReport {
  return {
    id: Number(raw.id),
    author: raw.author,
    reportHash: toHex(new Uint8Array(raw.report_hash)),
    title: raw.title,
    chain: raw.chain,
    subject: raw.subject,
    uri: raw.uri ?? null,
    publishedAt: new Date(Number(raw.published_at) * 1000),
    revoked: raw.revoked,
  };
}

/** How many reports the registry holds (ids run 1..count). */
export async function reportCount(): Promise<number> {
  return Number(await readContract<bigint>(REPORT_REGISTRY_ID, "get_report_count", [], ERRORS));
}

/** Up to 50 reports with ids `start..start+limit-1`. */
export async function listReports(start: number, limit = 50): Promise<PublishedReport[]> {
  const raw = await readContract<RawReport[]>(
    REPORT_REGISTRY_ID,
    "get_reports",
    [nativeToScVal(BigInt(start), { type: "u64" }), nativeToScVal(Math.min(50, limit), { type: "u32" })],
    ERRORS,
  );
  return (raw ?? []).map(fromRaw);
}

/** Looks a file up by its hash; null if it was never published. */
export async function findReport(file: Blob): Promise<{ hash: string; report: PublishedReport | null }> {
  const digest = await sha256(file);
  return { hash: toHex(digest), report: await lookupDigest(digest) };
}

/** Looks a sha256 (64 hex characters) up directly; null if never published. */
export async function findReportByHash(hex: string): Promise<PublishedReport | null> {
  const clean = hex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(clean)) throw new Error("A sha256 is 64 hex characters.");
  return lookupDigest(Uint8Array.from(clean.match(/../g)!, (b) => parseInt(b, 16)));
}

async function lookupDigest(digest: Uint8Array): Promise<PublishedReport | null> {
  const raw = await readContract<RawReport | null | undefined>(
    REPORT_REGISTRY_ID,
    "get_report_by_hash",
    [bytesArg(digest)],
    ERRORS,
  );
  return raw ? fromRaw(raw) : null;
}
