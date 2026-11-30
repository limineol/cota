/**
 * A rank is a text of base-36 digits that never ends in `0`, so that another
 * always fits before it; ranks are ordered by code point.
 */
const digits = "0123456789abcdefghijklmnopqrstuvwxyz";

const digitValue = (digit: string | undefined): number =>
  digit === undefined ? 0 : digits.indexOf(digit);

const digitOf = (value: number): string => digits[value] ?? "";

const midpoint = (low: string, high: string | null): string => {
  if (high !== null) {
    let shared = 0;
    while ((low[shared] ?? "0") === high[shared]) shared++;
    if (shared > 0) {
      return (
        high.slice(0, shared) + midpoint(low.slice(shared), high.slice(shared))
      );
    }
  }
  const lowDigit = digitValue(low[0]);
  const highDigit = high === null ? digits.length : digitValue(high[0]);
  if (highDigit - lowDigit > 1) {
    return digitOf(Math.round((lowDigit + highDigit) / 2));
  }
  if (high !== null && high.length > 1) return high.slice(0, 1);
  return digitOf(lowDigit) + midpoint(low.slice(1), null);
};

/**
 * A rank strictly after `low` and strictly before `high`, where `null` is the
 * start or the end of the list; `low` must be before `high`.
 */
export const between = (low: string | null, high: string | null): string =>
  midpoint(low ?? "", high);
