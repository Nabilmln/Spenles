import Image from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { emptyActionClass, emptyIconClass } from "../ui/styles";

export function EmptyState({
  message,
  title,
  description,
  icon,
  action,
  className,
}: {
  message?: string;
  title?: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const singleMessage =
    message ??
    (title && !description
      ? title
      : !title && description
        ? description
        : !title && !description
          ? "Nothing to show here yet."
          : null);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2.5 py-7 text-center",
        className,
      )}
    >
      {icon ? (
        <span className={emptyIconClass}>{icon}</span>
      ) : (
        <Image
          src="/illustrations/empty-state-mascot.png"
          alt=""
          aria-hidden="true"
          width={160}
          height={160}
          className="size-[9.5rem] shrink-0 object-contain"
        />
      )}

      {singleMessage ? (
        <p className="m-0 max-w-[18rem] text-[.82rem] font-normal leading-relaxed text-muted">
          {singleMessage}
        </p>
      ) : (
        <div className="grid justify-items-center gap-1">
          {title ? (
            <p className="m-0 max-w-[18rem] text-[.84rem] font-normal text-foreground">
              {title}
            </p>
          ) : null}
          {description ? (
            <p className="m-0 max-w-[18rem] text-[.8rem] font-normal leading-relaxed text-muted">
              {description}
            </p>
          ) : null}
        </div>
      )}

      {action ? (
        <div className={cn(emptyActionClass, "max-w-[16rem]")}>{action}</div>
      ) : null}
    </div>
  );
}
