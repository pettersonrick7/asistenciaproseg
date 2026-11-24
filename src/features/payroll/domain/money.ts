import Decimal from "decimal.js";

// Configure decimal.js for financial precision
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type MoneyString = string;

export function money(value: string | number | Decimal): Decimal {
  return new Decimal(value);
}

export function moneyToString(value: Decimal): string {
  return value.toFixed(2);
}

export function add(a: string, b: string): string {
  return new Decimal(a).plus(new Decimal(b)).toFixed(2);
}

export function subtract(a: string, b: string): string {
  return new Decimal(a).minus(new Decimal(b)).toFixed(2);
}

export function multiply(a: string, b: string): string {
  return new Decimal(a).times(new Decimal(b)).toFixed(2);
}

export function divide(a: string, b: string): string {
  if (new Decimal(b).isZero()) {
    throw new Error("Division by zero");
  }
  return new Decimal(a).dividedBy(new Decimal(b)).toFixed(2);
}

export function round(value: string, scale: number = 2): string {
  return new Decimal(value).toFixed(scale);
}

const ROUNDING_MODES: Record<string, Decimal.Rounding> = {
  ROUND_HALF_UP: Decimal.ROUND_HALF_UP,
  ROUND_HALF_EVEN: Decimal.ROUND_HALF_EVEN,
  ROUND_DOWN: Decimal.ROUND_DOWN,
  UP: Decimal.ROUND_UP,
  ROUND_UP: Decimal.ROUND_UP,
};

export function roundMoney(value: Decimal, scale: number, mode: string): string {
  const rounding = ROUNDING_MODES[mode];
  if (rounding === undefined) {
    throw new Error(`Unknown rounding mode: ${mode}`);
  }
  return value.toDecimalPlaces(scale, rounding).toFixed(scale);
}

export function isZero(value: string): boolean {
  return new Decimal(value).isZero();
}

export function isPositive(value: string): boolean {
  return new Decimal(value).greaterThan(0);
}

export function isNegative(value: string): boolean {
  return new Decimal(value).lessThan(0);
}

export function compare(a: string, b: string): number {
  return new Decimal(a).comparedTo(new Decimal(b));
}

export function max(a: string, b: string): string {
  const da = new Decimal(a);
  const db = new Decimal(b);
  return da.greaterThanOrEqualTo(db) ? da.toFixed(2) : db.toFixed(2);
}

export function min(a: string, b: string): string {
  const da = new Decimal(a);
  const db = new Decimal(b);
  return da.lessThanOrEqualTo(db) ? da.toFixed(2) : db.toFixed(2);
}

export { Decimal };