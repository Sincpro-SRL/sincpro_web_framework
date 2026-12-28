import type { AnyRecord, Meta } from "@sincpro/criteria";

/**
 * The field a record is fetched by: the natural key its model names (`get_id`, an entity's
 * `DEFAULT_GET_ID` — an account's `code`), else its identity.
 *
 *     keyFieldOf(invoiceMeta)   -> "id"
 *     keyFieldOf(accountMeta)   -> "code"
 *     keyFieldOf(null)          -> "id"     the definition has not arrived
 *
 * Context: the same expression was written in twenty places, and a list wrote another one — its
 * rows opened, and were chosen, by their identity —: a row of an entity with a natural key asked
 * the server for a record it finds by its code. It is NOT what another record points at it by
 * (`identityFieldOf`).
 */
export function keyFieldOf(meta: Meta | null | undefined): string {
  return meta?.get_id || meta?.identity || "id";
}

/** The field that says which record it is to the others: what a many2one holds (`identified_by`), a
 *  tree's child of its parent, and what a line of a record is matched by when it is saved. */
export function identityFieldOf(meta: Meta | null | undefined): string {
  return meta?.identity || "id";
}

/** The field that names a record on a table, a row or a bar: the one its model displays, else its
 *  key. As text, with every other fallback, it is `recordNameOf`. */
export function nameFieldOf(meta: Meta | null | undefined): string {
  return meta?.display || keyFieldOf(meta);
}

/** The key of one record, as text — of one that came without the field its model names, the `id`
 *  every record carries —; `""` for one that has none yet. */
export function recordKeyOf(meta: Meta | null | undefined, record: AnyRecord): string {
  const key = record[keyFieldOf(meta)] ?? record["id"];
  return key === undefined || key === null ? "" : String(key);
}
