/**
 * How a number is written while it is typed: with every digit it has.
 *
 * Context: a number field writes its number again when it is left, and keeps what it wrote. `Intl`
 * writes three decimals when it is not told, so an exchange rate of 6,96123 became 6,961 by going
 * through its field — typed, or only looked at.
 */
export const EVERY_DIGIT: Intl.NumberFormatOptions = { maximumFractionDigits: 20 };
