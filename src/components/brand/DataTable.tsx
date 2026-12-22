// Lists with a sticky header and right-aligned tabular numbers. At 640 px
// and below each row becomes a stacked card (label: value).
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  /** Numbers, hashes and ledgers: mono, right-aligned. */
  numeric?: boolean;
  cell: (row: T) => ReactNode;
  /** Hidden in the stacked phone view. */
  hideOnMobile?: boolean;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty,
  maxHeight = 520,
  caption,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T, i: number) => string;
  empty?: ReactNode;
  maxHeight?: number;
  caption?: string;
  onRowClick?: (row: T) => void;
}) {
  if (!rows.length) return <>{empty ?? <p className="p-6 text-center text-body text-muted-foreground">Nothing to show yet.</p>}</>;
  return (
    <>
      {/* Tablet and up: a real table */}
      <div className="hidden overflow-auto sm:block" style={{ maxHeight }}>
        <table className="w-full border-collapse text-body">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="glass-strong sticky top-0 z-10">
            <tr className="border-b">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("whitespace-nowrap px-3 py-2 text-small font-medium text-muted-foreground", c.numeric ? "text-right" : "text-left")}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr
                key={rowKey(r, i)}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn("border-b border-border/60 transition-colors hover:bg-muted/40", onRowClick && "cursor-pointer")}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-3 py-2 align-middle", c.numeric && "num text-right")}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Phones: stacked cards */}
      <ul className="divide-y sm:hidden" aria-label={caption}>
        {rows.map((r, i) => (
          <li key={rowKey(r, i)} className={cn("space-y-1 px-1 py-3", onRowClick && "cursor-pointer")} onClick={onRowClick ? () => onRowClick(r) : undefined}>
            {columns
              .filter((c) => !c.hideOnMobile)
              .map((c, ci) => (
                <div key={c.key} className={cn("flex items-baseline justify-between gap-3", ci === 0 && "font-medium")}>
                  {ci > 0 && <span className="text-small text-muted-foreground">{c.header}</span>}
                  <span className={cn("min-w-0 truncate", c.numeric && "num", ci > 0 && "text-right")}>{c.cell(r)}</span>
                </div>
              ))}
          </li>
        ))}
      </ul>
    </>
  );
}
