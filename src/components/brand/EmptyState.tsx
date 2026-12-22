// What will appear here, and the one next action.
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon?: React.ElementType;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-[var(--radius)] border border-dashed p-6 sm:items-center sm:p-10 sm:text-center", className)}>
      {Icon && (
        <span className="flex h-10 w-10 items-center justify-center rounded-lg border bg-card text-muted-foreground">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
      <div className="max-w-md space-y-1">
        <p className="text-h3">{title}</p>
        {body && <p className="text-body text-muted-foreground">{body}</p>}
      </div>
      {action}
    </div>
  );
}
