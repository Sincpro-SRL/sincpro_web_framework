import type { AnyRecord, Meta } from "@sincpro/criteria";
import { changesOf } from "@sincpro/web-framework/core/edit";
import {
  editableLines,
  lineIdentityOf,
  linesStored,
} from "@sincpro/web-framework/core/lines";

/**
 * What stays typed when a record is read again with a person writing on it.
 *
 * Context: any write that names a record reads it again — its own save, a Command from a button,
 * the upload of a file —, and nobody stops typing meanwhile. An answer that replaced the form
 * erased what was typed since; one that was left out kept the form on a version that no longer
 * existed, and the next save was refused as if somebody else had written it. Two questions, then:
 * after the caller's OWN write, what was typed since it was sent (`typedOver`: the rest is in the
 * answer); after any other reading, whether it moved a field being typed (`isWrittenOver`).
 */

const isLines = (value: unknown): value is AnyRecord[] =>
  Array.isArray(value) && value.every((one) => typeof one === "object" && one !== null);

/**
 * What was typed since the caller's own write was sent, over what the server answered: a field
 * left as it was sent is the answer's — the server may have trimmed it —; a list of records takes
 * the ids and the totals the server gave each line, and keeps what was typed in it.
 *
 * `sent`: every value on screen when the write went out.
 *
 *     typedOver(meta, { name: "Ana " }, { name: "Ana ", phone: "2" }, { name: "Ana" })
 *       -> { phone: "2" }
 */
export function typedOver(
  meta: Meta | null | undefined,
  sent: AnyRecord,
  typed: AnyRecord,
  answered: AnyRecord,
): AnyRecord {
  const stays: AnyRecord = {};
  for (const [name, value] of Object.entries(typed)) {
    if (value === sent[name]) continue;
    const field = meta?.fields[name];
    const before = editableLines(sent[name], field);
    if (!isLines(value) || !isLines(before)) {
      stays[name] = value;
      continue;
    }
    const stored = editableLines(answered[name], field);
    const lines =
      stored === null ? null : linesStored(before, value, stored, lineIdentityOf(field));
    // A list the server answered in another shape: nobody can say which line was being typed,
    // and written back by guess it would double or delete one. The server's list stays.
    if (lines !== null) stays[name] = lines;
  }
  return stays;
}

/**
 * Whether an answer moved a field that is being typed: somebody else wrote it, which is for the
 * save to say (a 409), never settled here in silence.
 *
 *     isWrittenOver({ name: "Ana" }, { name: "" }, { name: "María" })  -> true
 *     isWrittenOver({ name: "Ana" }, { name: "" }, { name: "", phone: "9" })  -> false
 */
export function isWrittenOver(
  typed: AnyRecord,
  shown: AnyRecord,
  answered: AnyRecord,
): boolean {
  const moved = changesOf(shown, answered);
  return Object.keys(changesOf(answered, typed)).some((name) => name in moved);
}

/**
 * What the form is over when the caller's own write is read back: the answer — unless somebody
 * wrote right after it on a field typed since. Those fields, and the version, are then as the
 * write left them: the next save meets theirs (a 409), and so does any reading before it, which
 * still finds that they moved.
 *
 *     sinceOwn({ note: "b" }, { note: "a", version: 2 }, { note: "theirs", phone: "9", version: 3 })
 *       -> { note: "a", phone: "9", version: 2 }
 */
export function sinceOwn(
  typed: AnyRecord,
  left: AnyRecord | null,
  answered: AnyRecord,
): AnyRecord {
  if (left === null || left["version"] === answered["version"]) return answered;
  const moved = changesOf(left, answered);
  const theirs = Object.keys(changesOf(answered, typed)).filter((name) => name in moved);
  if (theirs.length === 0) return answered;
  return {
    ...answered,
    ...Object.fromEntries(theirs.map((name) => [name, left[name]])),
    version: left["version"],
  };
}

/** The record a write left, as its answer says it (sincpro_framework's `ResponseEdit` carries it
 *  under the entity's own name); `null` when it answers none with its version. */
export function storedOf(
  answer: unknown,
  meta: Meta | null | undefined,
  key: string,
): AnyRecord | null {
  if (typeof answer !== "object" || answer === null) return null;
  const identity = meta?.get_id || meta?.identity || "id";
  const found = Object.values(answer).find(
    (one: unknown): one is AnyRecord =>
      typeof one === "object" &&
      one !== null &&
      (one as AnyRecord)[identity] === key &&
      typeof (one as AnyRecord)["version"] === "number",
  );
  return found ?? null;
}
