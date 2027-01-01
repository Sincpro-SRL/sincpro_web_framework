"use client";

import { Money } from "@sincpro/client-framework";
import { currencyNow, isCurrency } from "@sincpro/client-framework/records";
import {
  type FieldControl,
  ownWordsOf,
} from "@sincpro/web-framework/domains/fields/domain/fieldControl";
import { NumberInput } from "@sincpro/web-ui";
import { useState } from "react";

/** How an amount of a currency is typed: grouped, with its decimals; a code `Intl` does not know is
 *  said as a unit instead. */
function writingOf(currency: string | undefined): {
  format: Intl.NumberFormatOptions;
  unit: string | undefined;
} {
  const decimals = currency === undefined ? 2 : Money.decimalsOf(currency);
  const isKnown = currency !== undefined && isCurrency(currency);
  return {
    format: {
      ...(isKnown ? { style: "currency", currency } : {}),
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    },
    unit: isKnown ? undefined : currency,
  };
}

/** A number to type over, from an amount however it travels; `null` when there is none. */
function amountOf(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  return Number.isNaN(amount) ? null : amount;
}

/**
 * An amount typed as money — «Bs 1.150,50» while it is typed, grouped and in its currency's
 * decimals: a money (`{ amount, currency }`) keeps its own currency, a bare amount the model draws
 * as money is in the business's (`GlobalContext currency`). What is typed goes back in the
 * shape it came: a money whole, its amount as text; a bare exact amount as text — no digit passes
 * through a float on its way to the server.
 *
 * Emptied, it still is in the currency it had: twenty dollars erased and typed again as twenty-five
 * are dollars, not the business's bolivianos.
 *
 * Context: a money field was edited with a plain number input — no currency, no grouping —,
 * while the same value read beside it as «Bs 1.150,50». web-ui's `NumberInput` types a currency
 * through `format`; a code `Intl` does not know (a loyalty point) is its unit instead.
 */
export function MoneyControl({
  control,
  isExact,
  currency,
}: {
  control: FieldControl;
  /** The amount travels as text (`FieldMeta.exact`). */
  isExact: boolean;
  /** The model holds a money whole: one typed where there was none is in this currency, never a
   *  bare amount the server refuses (`ValueModel.currency`). */
  currency: string | undefined;
}) {
  const { value, set } = control;
  const money = Money.isMoney(value) ? value : null;
  const [emptied, setEmptied] = useState<string>();
  const own = money?.currency ?? emptied ?? currency;
  const { format, unit } = writingOf(own ?? currencyNow());
  return (
    <NumberInput
      value={amountOf(money === null ? value : money.amount)}
      format={format}
      unit={unit}
      onChange={(next) => {
        if (next === null) {
          if (money !== null) setEmptied(money.currency);
          set(null);
        } else if (own !== undefined) set({ amount: String(next), currency: own });
        else set(isExact ? String(next) : next);
      }}
      {...ownWordsOf(control)}
    />
  );
}
