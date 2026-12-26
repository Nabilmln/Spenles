import type { DateInterval } from "../types/dashboard";
import { JAKARTA_OFFSET_MS } from "@/lib/dates/jakarta";
import { formatMonthYearLabel } from "@/lib/dates/format-id";

type CalendarDate = { year: number; month: number; day: number };

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(value: CalendarDate) {
  return `${value.year}-${pad(value.month)}-${pad(value.day)}`;
}

function parseMonthKey(value: string): CalendarDate {
  const [year, month] = value.split("-").map(Number);
  return { year, month, day: 1 };
}

function addMonths(value: CalendarDate, amount: number): CalendarDate {
  const date = new Date(Date.UTC(value.year, value.month - 1 + amount, 1));
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: 1,
  };
}

function toJakartaInstant(value: CalendarDate) {
  return new Date(
    Date.UTC(value.year, value.month - 1, value.day) - JAKARTA_OFFSET_MS,
  );
}

export function monthIntervalForKey(month: string): DateInterval {
  const start = parseMonthKey(month);
  const end = addMonths(start, 1);
  return {
    start: toJakartaInstant(start),
    end: toJakartaInstant(end),
    startDate: dateKey(start),
    endDateExclusive: dateKey(end),
    label: formatMonthYearLabel(start.year, start.month),
  };
}
