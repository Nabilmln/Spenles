import { parseDateKey } from "@/lib/dates/calendar";
import { MONTHS_SHORT } from "@/lib/dates/format-id";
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

export function formatCompactRange(from: string, to: string): string {
  const start = parseDateKey(from);
  const end = parseDateKey(to);
  if (!start || !end) return `${from} - ${to}`;
  if (from === to) {
    return `${start.day} ${MONTHS_SHORT[start.month - 1]}`;
  }
  if (start.year === end.year) {
    return `${start.day} ${MONTHS_SHORT[start.month - 1]} - ${end.day} ${MONTHS_SHORT[end.month - 1]}`;
  }
  return `${start.day} ${MONTHS_SHORT[start.month - 1]} ${start.year} - ${end.day} ${MONTHS_SHORT[end.month - 1]} ${end.year}`;
}
