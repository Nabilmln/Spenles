import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { emptyActionClass, emptyIconClass, emptyStateClass } from "../ui/styles";

export function EmptyState({
  title = "No financial activity yet",
  description = "Start by recording your first income or expense.",
  icon,
  action,
  className,
}: {
  title?: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(emptyStateClass, className)}>
      {icon ? (
        <span className={emptyIconClass}>{icon}</span>
      ) : (
        <Image
          src="/illustrations/empty-state-mascot.jpg"
          alt=""
          aria-hidden="true"
          width={72}
          height={72}
          className="size-[4.25rem] shrink-0 rounded-[1rem] border border-border bg-surface object-cover"
        />
      )}
      <div className="min-w-0">
        <h2 className="mb-[.3rem] text-base">{title}</h2>
        <p className="m-0 text-[.9rem] text-muted">{description}</p>
        {action ? <div className={emptyActionClass}>{action}</div> : null}
      </div>
    </div>
  );
}
