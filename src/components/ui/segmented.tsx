// A compact segmented control (the macOS kind): one pill track, the chosen
// option raised. Used by the Query Editor, Dashboard Builder and Library so
// their view switches look the same.
import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  id: T;
  label: ReactNode;
  icon?: ElementType;
  /** A small count shown after the label. */
  count?: number;
  disabled?: boolean;
  title?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
  stretch = false,
}: {
  value: T;
  onChange: (id: NoInfer<T>) => void;
  options: SegmentedOption<NoInfer<T>>[];
  /** Accessible name of the group. */
  label: string;
  className?: string;
  /** Fill the width with equal segments. */
  stretch?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full bg-foreground/[0.06] p-0.5",
        stretch && "flex w-full",
        className,
      )}
    >
      {options.map((o) => {
        const active = o.id === value;
        const Icon = o.icon;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.id)}
            className={cn(
              "inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] transition-all duration-150",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
              stretch && "flex-1 px-2",
              active
                ? "bg-background font-medium text-foreground shadow-sm dark:bg-foreground/[0.14]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            {o.label}
            {o.count !== undefined && (
              <span className="text-[11px] tabular-nums text-muted-foreground">{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
