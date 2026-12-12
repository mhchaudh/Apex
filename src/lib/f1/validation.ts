type Parser<T> = (value: unknown, field: string) => T;

function invalid(field: string, expected: string): never {
  throw new Error(`${field} must be ${expected}`);
}

export function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid(field, "an object");
  return value as Record<string, unknown>;
}

export function list<T>(value: unknown, field: string, parse: Parser<T>): T[] {
  if (!Array.isArray(value)) return invalid(field, "an array");
  return value.map((item, i) => parse(item, `${field}[${i}]`));
}

export function string(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) return invalid(field, "a nonempty string");
  return value;
}

export function number(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return invalid(field, "a finite number");
  return value;
}

export function integer(value: unknown, field: string): number {
  const parsed = number(value, field);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return invalid(field, "a nonnegative integer");
  return parsed;
}

export function numericString(value: unknown, field: string): number {
  const raw = string(value, field);
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) return invalid(field, "a numeric string");
  return number(Number(raw), field);
}

export function integerString(value: unknown, field: string): number {
  return integer(numericString(value, field), field);
}

export function boolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") return invalid(field, "a boolean");
  return value;
}

export function binaryFlag(value: unknown, field: string): boolean {
  if (value === 0 || value === 1) return value === 1;
  return boolean(value, field);
}

export function nullable<T>(value: unknown, field: string, parse: Parser<T>): T | null {
  return value == null ? null : parse(value, field);
}

export function calendarDate(value: unknown, field: string): string {
  const raw = string(value, field);
  const date = new Date(raw);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || !Number.isFinite(date.valueOf()) ||
      date.toISOString().slice(0, 10) !== raw) return invalid(field, "a calendar date");
  return raw;
}

export function timestamp(value: unknown, field: string): string {
  const raw = string(value, field);
  const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.exec(raw);
  if (!match || !Number.isFinite(Date.parse(raw))) return invalid(field, "an ISO timestamp with a timezone");
  calendarDate(match[1], field);
  // Keep upstream fractional precision so telemetry windows and sample timestamps remain exact.
  const seconds = new Date(Date.parse(raw)).toISOString().slice(0, 19);
  const fraction = /\.(\d+)/.exec(raw)?.[1] ?? "";
  return `${seconds}.${fraction.padEnd(9, "0")}Z`;
}
