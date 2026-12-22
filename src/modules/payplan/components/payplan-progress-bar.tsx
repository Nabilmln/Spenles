import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export function PayplanProgressBar({
  progress,
  ariaLabel,
  ariaValueText,
}: {
  progress: number;
  ariaLabel: string;
  ariaValueText: string;
}) {
  const clamped = Math.max(0, Math.min(100, progress));
  const animated = clamped > 0;
  const progressVars = {
    "--payplan-progress": `${clamped}%`,
  } as CSSProperties;

  return (
    <div
      className="budget-progress-track"
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      aria-valuetext={ariaValueText}
    >
      <span
        className={cn(
          "budget-progress-fill",
          animated && "payplan-progress-fill-animated",
        )}
        style={animated ? progressVars : { width: "0%" }}
      />
      {animated ? (
        <span
          className="budget-progress-thumb payplan-progress-thumb-animated"
          style={progressVars}
        />
      ) : null}
    </div>
  );
}
