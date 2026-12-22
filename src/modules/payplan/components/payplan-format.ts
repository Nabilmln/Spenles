import { formatIdr } from "@/lib/money/format-idr";

export function formatSignedIdr(value: string | bigint): string {
  const amount = typeof value === "bigint" ? value : BigInt(value);
  return amount < 0n ? `− ${formatIdr(-amount)}` : formatIdr(amount);
}

export function formatBps(value: string | bigint): string {
  const bps = typeof value === "bigint" ? value : BigInt(value);
  const whole = bps / 100n;
  const fraction = bps % 100n;
  return fraction === 0n
    ? `${whole}%`
    : `${whole},${fraction.toString().padStart(2, "0").replace(/0$/u, "")}%`;
}
