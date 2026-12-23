// Where a figure comes from: on-chain (teal, the only teal in the app),
// your backend, or computed by BlocRA. Links to the source when known.
import { Link2, Server, Sigma } from "lucide-react";
import { cn } from "@/lib/utils";

export type ProofSource = "onchain" | "backend" | "computed";

const LABEL: Record<ProofSource, string> = { onchain: "On-chain", backend: "Your backend", computed: "Computed" };
const ICON = { onchain: Link2, backend: Server, computed: Sigma };

export function ProofChip({ source, href, title, className, compact }: { source: ProofSource; href?: string; title?: string; className?: string; /** Icon only; the label is in the tooltip. */ compact?: boolean }) {
  const Icon = ICON[source];
  const body = (
    <>
      <Icon className="h-3 w-3" aria-hidden="true" />
      {compact ? <span className="sr-only">{LABEL[source]}</span> : LABEL[source]}
    </>
  );
  const cls = cn(
    "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none",
    compact
      ? "h-5 w-5 justify-center border-transparent px-0 text-muted-foreground/60"
      : source === "onchain" ? "border-verified/40 text-verified" : "border-border text-muted-foreground",
    href && "transition-colors hover:border-foreground/30 hover:text-foreground",
    className,
  );
  return href ? (
    <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cls} title={title ?? `Source: ${LABEL[source]}`}>
      {body}
    </a>
  ) : (
    <span className={cls} title={title ?? `Source: ${LABEL[source]}`}>
      {body}
    </span>
  );
}
