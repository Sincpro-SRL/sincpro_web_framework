"use client";

import {
  type Draft,
  type Entity,
  newEntityId,
  readRecord,
  type ResourceRef,
  retryKeys,
  startingValuesOf,
  TransportError,
  WITH_PARAM,
} from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import {
  type Advice,
  canCreate,
  carriedOf,
  changesOf,
  computedLocally,
  creationOf,
  defaultsOf,
  editedOf,
  type FieldState,
  fieldStateOf,
  type FieldStates,
  lineStatesOf,
  missingOf,
  needsPreview,
  outOfReach,
  proposedOf,
  typedToAsk,
  withTargetsOf,
} from "@sincpro/web-framework/core/edit";
import { fieldErrorsOf } from "@sincpro/web-framework/core/explain";
import { FileNotSent } from "@sincpro/web-framework/core/files";
import { linesAnswered } from "@sincpro/web-framework/core/lines";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import type { RecordRead } from "@sincpro/web-framework/core/server";
import {
  filesTyped,
  isWrittenOver,
  sinceOwn,
  storedOf,
  typedOver,
} from "@sincpro/web-framework/core/typed";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useWrites } from "@sincpro/web-framework/react/useWrites";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * ONE record of an entity, with the definition of its model — read, and edited.
 *
 * Context: forge's console wrote the reading as `useAnswer` and never edited at all, though its
 * backend had an update route: editing by hand (dirty state, save, discard, conflicts) cost more
 * than the screen was worth. Here it is the same object:
 *
 *   - **reading** — the record and its meta travel together (sincpro_framework's
 *     `ResponseRecord`); an answer that arrives after the view moved on is dropped.
 *   - **editing** — `set` keeps what is typed apart from the record; each field's state comes
 *     from the model's hints evaluated over what is on screen (`fieldStateOf`), refined by the
 *     server's `Preview` when the entity has one (computed values, states, advice).
 *   - **saving** — only what changed travels, with the version that was read: if someone saved
 *     in between, the server answers 409 and the screen says so instead of overwriting.
 *   - **drafts** — an edit kept between requests (sincpro_framework's `Drafts`) comes back with
 *     the record and is shown as restored; `keep()` stores the current one.
 *   - **`Edit`** — an entity that declares `edit` speaks sincpro_framework's `Edit` on it for all
 *     three: `keep()` is `save_draft`, `save()` is `save` — the fields changed, without what the
 *     framework writes (`editedOf`), the draft version read and the stored version it started
 *     from — and `discard()` is `discard`, which drops the draft on the server too. Without it,
 *     a save sends the changed fields and the version to `save`.
 *   - **creating** — with no id it is a record that does not exist yet: it starts from the
 *     defaults the model publishes, previews like any other, and `save()` sends it to the
 *     entity's `create` route with an `Idempotency-Key` (a retry never creates two). When the
 *     answer carries the new identity, the hook becomes that record; otherwise `edit.created`
 *     holds the answer and the screen decides where to go. Given the REFERENCE it was opened
 *     with, a new record starts with what the reference carries over the defaults
 *     (`newRef(values)`): an invoice created from its customer starts with that customer.
 *   - **creating by `Edit`** — sincpro_framework creates a new record under the id the CLIENT
 *     mints (a UUID v7), and its draft shares it from the first draft save. So a new record of
 *     an entity that declares `edit`, keyed by `id`, gets its key HERE (`newEntityId`), once:
 *     `keep()` stores its draft and `save()` stores it through the same `Edit` route, under
 *     that key — a retry names the same record, never a second one — and the hook becomes it.
 *     Its `id` stays `""` until it is stored: until then it does not exist.
 *
 *   - **read on the server** — a page rendered on a server hands it what `readRecordOnServer`
 *     read there (`initial`): the hook starts `ready` with it — the screen is filled in the HTML,
 *     not a skeleton — and its model goes into the provider's `metas`; in the browser nothing is
 *     asked on mount. Only for the record it was read for (the entity's key and the id it opens
 *     with), and only when it mounts, as `useState`'s first value: another record afterwards, a
 *     `reload()`, a write or another company read as always, and editing, previews, drafts,
 *     conflicts and saving are the browser's, the same as without it.
 *
 *     const invoice = useRecord(invoices, "");          // a new one
 *     const invoice = useRecord(invoices, "F-2026-7");  // an existing one
 *     const invoice = useRecord(invoices, resource);    // what the workspace opened
 *     const invoice = useRecord(invoices, id, { initial }); // what the server already read
 *     const invoice = useRecord(invoices, order.invoice_id); // `null`: there is none
 *
 * With `null` there is no record: nothing is asked, nothing can be typed, and its status is
 * `absent`. An empty text is a NEW one, so a key that may be missing is never written `id ?? ""`:
 * that would draw the form of a record nobody asked to create.
 */
export type RecordState<T> =
  | { status: "loading"; record: null; meta: Meta | null; error: null }
  | { status: "ready"; record: T; meta: Meta | null; error: null }
  | { status: "failed"; record: null; meta: Meta | null; error: unknown };

export type Editing = {
  /** The record as on screen: what was read, what the server computed, what was typed. */
  values: AnyRecord;
  changed: AnyRecord;
  dirty: boolean;
  /** Whether leaving now would lose something: what was typed, a file on its way (`hold`), one
   *  that did not get there (`notSent`). */
  unsaved: boolean;
  /** A React key for what a control keeps beside its value — a file on its way, its picture —:
   *  another record, a discarded edit, the next one of a pile start with nothing of the one
   *  before. A new record keeps it when it is stored. */
  key: string;
  set: (name: string, value: unknown) => void;
  /** Whether the entity can store this record at all — `create` for a new one, `edit`/`save`
   *  for a stored one. Without it every field is read only (`state`), the hints aside. */
  writable: boolean;
  state: (name: string) => FieldState;
  /** A cell of a list of records — line `index` of `name`, its `field`: the line model's hints
   *  over that line, refined by what the server's preview said of it (`items`, by the line's
   *  identity, by its position when it has none). */
  cell: (name: string, index: number, field: string) => FieldState;
  /** The server's word on what did not validate, by where it points (`pathOf`): `discount`,
   *  `lines/1/qty`. Read a field's — its lines' included — with `errorAt`. */
  errors: Record<string, string>;
  /** What the server's preview warned about, each with where it points; `adviceAt` places it. */
  advice: Advice[];
  /** Required, visible, editable and empty: what blocks a save. */
  missing: string[];
  saving: boolean;
  /** The last save's refusal, when it was not a conflict. */
  failure: unknown;
  /** Someone saved after this was read: nothing was overwritten. */
  conflict: boolean;
  /** The values came back from a kept draft. */
  restored: boolean;
  /** The draft this caller keeps on the server, when there is one. */
  draft: Draft | null;
  save: () => Promise<boolean>;
  /** Stores the new record and starts another in its place — a pile of expenses to load —: with
   *  the model's defaults, what the reference carries and what `next` takes from the one stored
   *  (its supplier, its date; never its identity, nor what only the server writes). `null` when it
   *  did not: refused, or something is still of the one stored, which stays open with it — typed
   *  while it travelled, a file that did not get there. Only while it is new. */
  saveAndNew?: (next?: (stored: AnyRecord) => AnyRecord) => Promise<StoredRecord | null>;
  discard: () => void;
  /** Store the current edit as a draft — only when the entity declares where (`draft` or
   *  `edit`), and the record exists or is born by `Edit` under the key minted for it. */
  keep?: () => Promise<void>;
  /** What the last create answered, when it did not say the new record's identity. */
  created: unknown;
  /** What a save waits for — a file on its way to the field `name` —: it answers whether to go
   *  on. Pressed meanwhile, «Save» stores the record with it; when it answers no, nothing is
   *  stored and the field says so. */
  hold: (work: Promise<boolean>, name?: string) => void;
  /** A control says whether it shows a file of `name` that did not get there, to be sent again
   *  or taken out: it is of this record, which is not left behind without a word. */
  notSent: (name: string, is: boolean) => void;
};

/** What `saveAndNew` stored: its identity, when the server said it, and what it was stored with
 *  — the form's values and what the server answered over them. */
export type StoredRecord = { id: string | null; values: AnyRecord };

/** What a record's reading gives besides the record: whose it is, and what is done with it. */
export type RecordHandle<T> = {
  entity: Entity<T & AnyRecord>;
  /** The record's key — `""` while it is new, its identity once created. */
  id: string;
  /** It does not exist on the server yet. */
  isNew: boolean;
  locale: string | undefined;
  /** Reads it again because the person asked: after a conflict, it drops what they typed. */
  reload: () => void;
  /** Reads it again because the screen did something — ran a Command, sent a file —: what was
   *  typed stays, and in a conflict it does nothing: reading theirs is the person's to ask. */
  refresh: () => void;
  edit: Editing;
};

export type RecordReading<T> = RecordState<T> & RecordHandle<T>;

/** A record that is on screen: read, never loading or failed. */
export type ReadyRecord<T> = RecordReading<T> & { status: "ready"; record: T; error: null };

/** There is no record to read: `useRecord(invoices, null)`. */
export type AbsentRecord<T> = RecordHandle<T> & {
  status: "absent";
  record: null;
  meta: Meta | null;
  error: null;
};

/** sincpro_framework's `ResponsePreviewEntity` (3.28.2): computed values, each field's state
 *  (`states`, a list's lines in `items`), and what the domain warned (`warnings`). */
type Preview = { values?: AnyRecord; states?: FieldStates; warnings?: Advice[] };

/** sincpro_framework's `ResponseEdit`, as far as a kept draft needs it: the version it is now. */
type Edited = { draft?: { version: number; origin_version?: number } | null };

/**
 * One record opened in the hook, and what belongs to it alone.
 *
 * Context: the same hook goes from one record to another — a screen that changes its `id`, a new
 * record that is stored —, and what was asked for the first may answer when the second is on
 * screen: a save that landed there left it saving for ever, a refusal became its conflict, a
 * draft its draft. Every answer is checked against the opening it was asked for (`isOpen`).
 */
type Opening = {
  entity: string;
  /** The id it was opened with: `""` a new one, `null` none at all. */
  given: string | null;
  start: unknown;
  /** What a new one starts with besides, taken from the one stored before it (`saveAndNew`). */
  carried: AnyRecord;
  /** The id a new one took when it was stored. */
  born: string | null;
  /** The key a new one is born under when it is created by `Edit`: minted on the first gesture
   *  that needs it, and kept for every draft save and the save. */
  minted: string | null;
  /** The id it was last read for, its reading answered or refused. */
  readFor: string | null;
  /** The record read last: what is on screen, or was before a reading that failed. */
  shown: AnyRecord;
  /** The caller's own write (a save, a discard) from the press until the record is read again:
   *  what was on screen when it left, which tells what was typed since, and the record it left. */
  sent: { values: AnyRecord; stored: boolean; answer: AnyRecord | null } | null;
  /** What the next save waits for, each with the field it is for. */
  held: Map<Promise<boolean>, string | undefined>;
  /** The reading a file put by the backend asked for, until it lands: a save pressed meanwhile
   *  goes over the version it brings. */
  coming: { landed: Promise<void>; land: () => void } | null;
  /** The fields changed that no preview has answered for yet. */
  unasked: readonly string[];
};

const openingOf = (
  entity: string,
  given: string | null,
  start: unknown,
  readFor: string | null = null,
  carried: AnyRecord = {},
): Opening => ({
  entity,
  given,
  start,
  carried,
  born: null,
  minted: null,
  readFor,
  shown: {},
  sent: null,
  held: new Map(),
  coming: null,
  unasked: [],
});

/** What a new record holds before anything is typed: its model's defaults, what its reference
 *  carries, and what it takes from the one stored before it. */
const newRecordOf = (
  meta: Meta | null,
  start: string | undefined,
  carried: AnyRecord = {},
): AnyRecord => ({
  ...defaultsOf(meta),
  ...(start === undefined ? {} : startingValuesOf({ params: { [WITH_PARAM]: start } })),
  ...carried,
});

/** Whether the screen still asks for the record that is open: the same reference, or the id the
 *  new one took. A new one started with something else is another record. */
const isSameRecord = (
  opening: Opening,
  entity: string,
  given: string | null,
  start: unknown,
) =>
  opening.entity === entity &&
  (given === opening.given
    ? given !== "" || start === opening.start
    : opening.born !== null && given === opening.born);

/** How long typing has to pause before the server is asked what the record becomes. */
const PREVIEW_PAUSE = 300;

type RecordOptions<T> = {
  /** The record and its model already read on the server that renders the screen
   *  (`readRecordOnServer`): the hook starts from it when it mounts on that same record. */
  initial?: RecordRead<T> | undefined;
};

export function useRecord<T extends AnyRecord>(
  entity: Entity<T>,
  opened: string | ResourceRef,
  options?: RecordOptions<T>,
): RecordReading<T>;
export function useRecord<T extends AnyRecord>(
  entity: Entity<T>,
  opened: string | ResourceRef | null,
  options?: RecordOptions<T>,
): RecordReading<T> | AbsentRecord<T>;
export function useRecord<T extends AnyRecord>(
  entity: Entity<T>,
  opened: string | ResourceRef | null,
  options: RecordOptions<T> = {},
): RecordReading<T> | AbsentRecord<T> {
  const { operations, locale, metas, context } = useFramework();
  const isAbsent = opened === null;
  const given = opened === null || typeof opened === "string" ? opened : (opened.id ?? "");
  // As written in the reference: a text compares by value, so a new render with the same
  // reference is not a new start.
  const start =
    opened === null || typeof opened === "string" ? undefined : opened.params?.[WITH_PARAM];
  // What the server read, when it is THIS record — the entity and the id it opens with, a stored
  // one with its record. Read only by the first render's initial values: an `initial` that
  // arrives later, or one read for another record, is never shown.
  const initial = options.initial;
  const served =
    initial !== undefined &&
    initial.entity === entity.key &&
    initial.id === given &&
    (given === "" || initial.record !== null)
      ? initial
      : undefined;
  /** The state a read answered with: the record (a new one from its model's defaults and what
   *  its reference carries), its model — the same the effect below sets. */
  const startedFrom = (read: RecordRead<T>): RecordState<T> => {
    if (read.meta) metas.set(entity.key, read.meta);
    const meta = read.meta ?? knownModelOf(metas, entity) ?? null;
    return {
      status: "ready",
      record: read.id === "" ? (newRecordOf(meta, start) as T) : (read.record as T),
      meta,
      error: null,
    };
  };
  const [opening, setOpening] = useState(() =>
    openingOf(entity.key, given, start, served === undefined ? null : given),
  );
  // A create that answered its identity turns this into that record — until the screen asks
  // for another one.
  const [born, setBorn] = useState<string | null>(null);
  const id = born ?? given ?? "";
  const isNew = id === "" && !isAbsent;
  const [created, setCreated] = useState<unknown>(null);
  const creating = useRef(retryKeys());
  const [state, setState] = useState<RecordState<T>>(() =>
    served === undefined
      ? { status: "loading", record: null, meta: null, error: null }
      : startedFrom(served),
  );
  const statusNow = useRef(state.status);
  statusNow.current = state.status;
  const [round, setRound] = useState(0);
  // The question the server already answered, as the read below asks it (its dependencies, in
  // their order): on mount it is not asked again — nor in React's second mount of the same
  // question (StrictMode). Any other question (a `reload()`, another id, another transport)
  // reads as always.
  const answered = useRef<readonly unknown[] | null>(
    served === undefined ? null : [operations, metas, entity, given, given === "", start, 0],
  );
  // A server that answers the record FROM the draft (sincpro_framework) sends no values apart:
  // the record is the draft. One that sends them apart, they are what was typed.
  const [typed, setTyped] = useState<AnyRecord>(() => served?.draft?.values ?? {});
  const typedNow = useRef(typed);
  typedNow.current = typed;
  const [computed, setComputed] = useState<AnyRecord>({});
  const computedNow = useRef(computed);
  computedNow.current = computed;
  const [fromServer, setFromServer] = useState<FieldStates>({});
  const [advice, setAdvice] = useState<Advice[]>([]);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  // The fields written since the last refusal: what the server said of them no longer holds.
  const [rewritten, setRewritten] = useState<ReadonlySet<string>>(() => new Set());
  const [conflict, setConflict] = useState(false);
  // The fields with a file on its way, and the ones showing one that did not get there.
  const [sending, setSending] = useState<readonly string[]>([]);
  const [unsent, setUnsent] = useState<ReadonlySet<string>>(() => new Set());
  const unsentNow = useRef(unsent);
  const [sitting, setSitting] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(served?.draft ?? null);
  const draftNow = useRef(draft);
  draftNow.current = draft;
  const pause = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The preview in flight. A newer one cancels it, and so do a save, a discard and leaving:
  // an answer about values that are no longer on screen must never land on them.
  const asking = useRef<AbortController | null>(null);
  // The reading in flight: the caller's own write is read back by the one asked after it.
  const reading = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const open = useRef(opening);
  /** Whether what was asked for `opening` still has a screen to land on. */
  const isOpen = () => mounted.current && open.current === opening;
  const cancelPreview = () => {
    if (pause.current) clearTimeout(pause.current);
    asking.current?.abort();
    asking.current = null;
  };

  const write = (next: AnyRecord) => {
    typedNow.current = next;
    setTyped(next);
  };
  /** Read by a write that waited for it, before the next render. */
  const putDraft = (next: Draft | null) => {
    draftNow.current = next;
    setDraft(next);
  };
  const putUnsent = (next: ReadonlySet<string>) => {
    unsentNow.current = next;
    setUnsent(next);
  };
  /** Another edit starts: what the controls held beside the values — files on their way — goes. */
  const sitAgain = () => {
    opening.held.clear();
    setSending([]);
    putUnsent(new Set());
    setSitting((now) => now + 1);
  };
  /** Drops what was said of a record that is not on screen any more. */
  const forgetAnswers = () => {
    cancelPreview();
    opening.unasked = [];
    setComputed({});
    setFromServer({});
    setAdvice([]);
    setConflict(false);
  };
  const forget = () => {
    forgetAnswers();
    write({});
    setFailure(null);
  };
  /** The record was read again: the caller's own write is over. */
  const settle = () => {
    if (opening.sent === null || !opening.sent.stored) return;
    opening.sent = null;
    setSaving(false);
  };
  /** It could not be. The write stands, and is still the caller's own when it is tried again. */
  const failed = (error: unknown) => {
    reading.current = null;
    if (opening.sent?.stored) setSaving(false);
    opening.readFor = id;
    setState((now) => ({ status: "failed", record: null, meta: now.meta, error }));
  };

  // Another record: nothing of the one before is its own. While rendering, as React asks for a
  // state that follows a prop — an effect would draw the old one under the new id first.
  if (!isSameRecord(opening, entity.key, given, start)) {
    setOpening(openingOf(entity.key, given, start));
    setBorn(null);
    setCreated(null);
    setState((now) => ({ status: "loading", record: null, meta: now.meta, error: null }));
    setTyped({});
    setComputed({});
    setFromServer({});
    setAdvice([]);
    setSaving(false);
    setFailure(null);
    setRewritten(new Set());
    setConflict(false);
    setDraft(null);
    setSending([]);
    setUnsent(new Set());
    setSitting(sitting + 1);
  }
  useLayoutEffect(() => {
    open.current = opening;
    // The screen asks for the new record by the id it took (`replace`): from here on, a new one
    // is another.
    if (opening.born === given) opening.given = given;
  }, [opening, given]);
  // What a control says from here on is of this one.
  useLayoutEffect(() => {
    unsentNow.current = new Set();
  }, [opening]);
  // A question about one record never answers over another, and nobody waits for one that is gone.
  useEffect(
    () => () => {
      cancelPreview();
      opening.coming?.land();
    },
    [opening],
  );
  /** The reading a save waited for is on screen, or was left out. */
  const arrive = () => {
    if (reading.current !== null) return;
    opening.coming?.land();
    opening.coming = null;
  };
  useEffect(() => {
    arrive();
    // On what was read, never on what is typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, opening]);

  useEffect(() => {
    if (opening.given === null) return;
    // The server's question (`initial`) is answered already: nothing to read.
    const asked = [operations, metas, entity, id, isNew, start, round];
    const before = answered.current;
    if (before !== null && asked.every((one, at) => Object.is(one, before[at]))) return;
    answered.current = null;
    const aborter = new AbortController();
    reading.current = aborter;
    // Read again — after a save, a reload — the record on screen STAYS until the answer: a form
    // that blinked through a skeleton lost its focus, its scroll and the click that landed then.
    // Only a record not shown yet (another id, the first read) starts as «loading».
    const again = opening.readFor === id;
    if (!again)
      setState((now) => ({ status: "loading", record: null, meta: now.meta, error: null }));
    if (isNew) {
      // Nothing to read but the model: the contract's, or a face's (`ModelDefinitions`).
      Promise.resolve(knownModelOf(metas, entity) ?? null).then(
        (meta) => {
          if (meta) metas.set(entity.key, meta);
          if (aborter.signal.aborted) return;
          reading.current = null;
          settle();
          opening.readFor = id;
          setState({
            status: "ready",
            record: newRecordOf(meta ?? null, start, opening.carried) as T,
            meta: meta ?? null,
            error: null,
          });
        },
        (error: unknown) => {
          if (!aborter.signal.aborted) failed(error);
        },
      );
      return () => aborter.abort();
    }
    readRecord<T>(operations, entity, id, {
      signal: aborter.signal,
      meta: knownModelOf(metas, entity) ?? null,
    }).then(
      (answer) => {
        if (answer.meta) metas.set(entity.key, answer.meta);
        if (aborter.signal.aborted) return;
        reading.current = null;
        const read = (answer.record ?? {}) as AnyRecord;
        const model = answer.meta ?? knownModelOf(metas, entity) ?? null;
        // The form stayed in the person's hands while this travelled. After their own write,
        // what they typed since goes over the answer; after any other reading, all they typed —
        // unless somebody else wrote that very field: the reading is left out, and the save
        // meets their version (a 409).
        const own = opening.sent?.stored ? opening.sent : null;
        const { shown } = opening;
        // Typed and put back is not typed.
        const typedStill = changesOf(shown, typedNow.current);
        // Answered from the caller's own draft, what moved is what they kept in it.
        const kept = { ...shown, ...draftNow.current?.values };
        const isTheirs =
          isWrittenOver(typedStill, shown, read, model) &&
          isWrittenOver(typedStill, kept, read, model);
        const standing = filesTyped(model, shown, typedStill, read);
        if (own === null && again && isTheirs) {
          // Tried again after a reading that failed: the form comes back as it was.
          setState((now) =>
            now.status === "failed"
              ? { ...now, status: "ready", record: shown as T, error: null }
              : now,
          );
          arrive();
          return;
        }
        const stays =
          own !== null
            ? typedOver(model, own.values, typedNow.current, read)
            : again
              ? standing
              : {};
        const held = sinceOwn(stays, own?.answer ?? null, read);
        settle();
        opening.readFor = id;
        const isTyping = Object.keys(stays).length > 0;
        if (isTyping) forgetAnswers();
        else forget();
        setDraft(answer.draft);
        // A server that answers the record FROM the draft (sincpro_framework) sends no values
        // apart: the record is the draft. One that sends them apart, they are what was typed.
        if (isTyping || answer.draft?.values) write({ ...answer.draft?.values, ...stays });
        setState({
          status: "ready",
          record: (answer.record && held) as T,
          meta: model,
          error: null,
        });
        // What the server had computed was of the record before: asked again of what is typed.
        if (isTyping) ask(stays, typedToAsk(model, stays), held, model);
      },
      (error: unknown) => {
        if (!aborter.signal.aborted) failed(error);
      },
    );
    return () => aborter.abort();
    // `forget` only resets this hook's own state; listing it would reload the record on every
    // render. What reloads it is the operations, the entity, the id or an explicit `reload()`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operations, metas, entity, id, isNew, start, round, opening]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelPreview();
    };
  }, []);

  const readAgain = () => {
    reading.current?.abort();
    setRound((n) => n + 1);
  };
  // On screen: a reading that failed is tried again for what it is, and the conflict comes back
  // with the form.
  const isInConflict = conflict && state.status === "ready";
  const inConflict = useRef(isInConflict);
  inConflict.current = isInConflict;
  const reload = useCallback(() => {
    // «Read it again» after a conflict is the one reading that drops what was typed, at once:
    // what is typed from here on is over their version.
    if (inConflict.current) {
      forget();
      sitAgain();
    }
    readAgain();
    // They only reset this hook's own state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opening]);
  const refresh = useCallback(() => {
    if (inConflict.current || open.current !== opening || opening.given === null) return;
    if (opening.coming === null) {
      let land = () => {};
      const landed = new Promise<void>((resolve) => (land = resolve));
      opening.coming = { landed, land };
    }
    readAgain();
    // It only resets this hook's own state.
  }, [opening]);
  // Another company (the process's context changed), or a write to it — anyone's: a use case, a
  // panel beside —: a record with nothing typed reads again; one being edited keeps what was
  // typed — losing it is never the framework's decision, and its save still meets the version
  // it read (a 409 when someone saved). Its own save reads it again by itself.
  const writes = useWrites(isNew || isAbsent ? undefined : entity);
  const askedFor = useRef({ context, writes });
  useEffect(() => {
    if (askedFor.current.context === context && askedFor.current.writes === writes) return;
    askedFor.current = { context, writes };
    if (Object.keys(typedNow.current).length === 0) reload();
  }, [context, writes, reload]);
  const record = useMemo(() => (state.record ?? {}) as AnyRecord, [state.record]);
  // A reading that failed leaves nothing on screen; what was read last is what was typed over.
  if (state.record !== null) opening.shown = record;
  const values = useMemo(
    () => ({ ...record, ...computed, ...typed }),
    [record, computed, typed],
  );
  const changed = useMemo(() => changesOf(record, typed), [record, typed]);
  // sincpro_framework's `Edit` names a record by `id`; a model keyed by another field (an
  // invoice's number, the server's to give) is still created through `create`.
  const editing = entity.operations.edit;
  const byEdit =
    isNew &&
    editing !== undefined &&
    (state.meta?.get_id || state.meta?.identity || "id") === "id";
  // Whether anything can store this record: a new one by `create` (or `Edit` under a minted
  // key), a stored one by `edit`. A payment or an order that only Commands move has
  // neither — every field of it is read only, whatever the model's hints say: an input nothing
  // can save is an invitation that lies.
  const writable =
    !isAbsent && (isNew ? canCreate(entity, state.meta) : editing !== undefined);
  /** The record's key for a write: its own, or the one minted for it while it is new. */
  const keyNow = (): string => {
    if (!byEdit) return id;
    opening.minted ??= newEntityId();
    return opening.minted;
  };

  /** Computes what a change of `names` reaches: here when the model says how, and by the server.
   *  Nothing is asked while the caller's own write travels — it would answer of the lines before
   *  they had an id —: what is still typed is asked once the record is read again. */
  const ask = (
    next: AnyRecord,
    names: readonly string[],
    on: AnyRecord = opening.shown,
    model: Meta | null = state.meta,
  ) => {
    const preview = entity.operations.preview;
    const here: AnyRecord = {};
    const reaching = names.filter((name) => {
      const field = name.split(".")[0] ?? name;
      // What the server wrote down is computed here, as it would: a change whose every reach has
      // a formula needs the server only for a rule that judges it.
      const local = Array.isArray(next[field])
        ? undefined
        : computedLocally(model, { ...on, ...next, ...here }, field);
      Object.assign(here, local);
      const judged = (model?.fields[field]?.judged_by?.length ?? 0) > 0;
      // A change that reaches nothing — no computation, no rule — has nothing to ask the server.
      return needsPreview(model, field) && (local === undefined || judged);
    });
    if (Object.keys(here).length > 0) setComputed((now) => ({ ...now, ...here }));
    if (preview === undefined || reaching.length === 0 || opening.sent !== null) return;
    // With them, what the question this one replaces had not answered.
    const asked = [
      ...opening.unasked.filter((name) => !reaching.includes(name)),
      ...reaching,
    ];
    opening.unasked = asked;
    cancelPreview();
    // With what was typed, what the server proposed for a field a person writes: it is what the
    // form shows, and the next answer is computed over it.
    const onForm = { ...proposedOf(model, computedNow.current), ...next };
    pause.current = setTimeout(() => {
      // What it names besides the edit (`tenant_id`) is a field of the record on screen; a
      // preview the server cannot answer is a preview not shown — never an error out of a timer.
      const aborter = new AbortController();
      asking.current = aborter;
      operations
        .call<Preview>(
          preview,
          withTargetsOf(
            preview,
            { ...on, ...next },
            {
              id: isNew ? null : id,
              values: isNew ? { ...on, ...onForm } : changesOf(on, onForm),
              changed: asked,
            },
          ),
          { signal: aborter.signal },
        )
        .then(
          (answer) => {
            if (aborter.signal.aborted || !isOpen()) return;
            opening.unasked = [];
            // A list the form sent (the lines) comes back computed — subtotals — as a whole:
            // it takes the place of what was typed, each line keeping its key by position (a
            // new line has no id to be found by). A list typed again meanwhile is left alone.
            const fresh = answer.values ?? {};
            const lists = Object.keys(fresh).filter(
              (key) => Array.isArray(fresh[key]) && Array.isArray(next[key]),
            );
            if (lists.length > 0)
              setTyped((now) => {
                const out = { ...now };
                for (const key of lists.filter((one) => now[one] === next[one]))
                  out[key] = linesAnswered(
                    next[key] as AnyRecord[],
                    fresh[key] as AnyRecord[],
                  );
                return out;
              });
            // It answers what these fields reach, and what it leaves out is as it was sent: what
            // another field moved before stays.
            const moved = Object.entries(fresh).filter(([key]) => !lists.includes(key));
            setComputed((now) => ({
              ...outOfReach(model, asked, now),
              ...Object.fromEntries(moved),
            }));
            setFromServer(answer.states ?? {});
            setAdvice(answer.warnings ?? []);
          },
          () => undefined, // a preview that fails is a preview not shown; the save still decides
        );
    }, PREVIEW_PAUSE);
  };

  /** Marks the caller's own write as sent: with it goes everything on screen. */
  const send = (onForm: AnyRecord) => {
    cancelPreview();
    const own = { values: onForm, stored: false, answer: null as AnyRecord | null };
    opening.sent = own;
    return own;
  };
  const refused = (error: unknown, since: readonly string[] = []) => {
    if (error instanceof TransportError && error.problem?.kind === "conflict")
      setConflict(true);
    else {
      setFailure(error);
      // Written since it left: what was refused is not what the field holds.
      setRewritten(new Set(since));
    }
  };
  /** The write was refused: what was typed since it left is asked of the server now. */
  const refusedOf = (own: { values: AnyRecord }, error: unknown) => {
    opening.sent = null;
    const since = Object.keys(typedNow.current).filter(
      (name) => typedNow.current[name] !== own.values[name],
    );
    refused(error, since);
    if (since.length > 0) ask(typedNow.current, since);
  };
  /** What was typed after a write left with `own`. */
  const typedSince = (own: { values: AnyRecord }) =>
    Object.entries(typedNow.current).filter(([name, value]) => value !== own.values[name]);
  /** The new record was stored under `key`: the hook becomes it, with what was typed since. */
  const become = (own: ReturnType<typeof send>, key: string) => {
    const since = typedSince(own);
    own.stored = true;
    forget();
    if (since.length > 0) write(Object.fromEntries(since));
    opening.born = key;
    reading.current?.abort();
    if (isWhole())
      setState((now) => ({ status: "loading", record: null, meta: now.meta, error: null }));
    else {
      // What is still of it lives in its form: it stays, on what was stored, until it is read.
      const identity = state.meta?.get_id || state.meta?.identity || "id";
      const record = { ...own.values, ...own.answer, [identity]: key };
      opening.readFor = key;
      opening.shown = record;
      setState((now) => ({
        status: "ready",
        record: record as unknown as T,
        meta: now.meta,
        error: null,
      }));
    }
    setBorn(key);
  };
  /** Whether everything given to this record is in its values: no file on its way, none that did
   *  not get there. */
  const isWhole = () => opening.held.size === 0 && unsentNow.current.size === 0;

  /** The new record was stored and another takes its place: nothing of it stays but `carried`. */
  const startOver = (carried: AnyRecord) => {
    forget();
    reading.current?.abort();
    setOpening(openingOf(entity.key, given, start, "", carried));
    setRewritten(new Set());
    setDraft(null);
    setCreated(null);
    setSaving(false);
    sitAgain();
    setState((now) => ({
      status: "ready",
      record: newRecordOf(now.meta, start, carried) as T,
      meta: now.meta,
      error: null,
    }));
  };

  // What a write carries is what the form holds when it leaves — not what it held in the render
  // the gesture was drawn in: a save may have waited for a file.
  const changedNow = () => changesOf(opening.shown, typedNow.current);
  const valuesNow = (): AnyRecord => ({
    ...opening.shown,
    ...computedNow.current,
    ...typedNow.current,
  });

  // sincpro_framework's `Edit`: what the form writes; the fields changed; the draft version read
  // (`0`: none) — another tab that kept first wins —, and the stored version the edit started
  // from.
  const editOf = (
    action: "save_draft" | "save" | "discard",
    values: AnyRecord,
    changed: readonly string[],
  ): AnyRecord => ({
    id: keyNow(),
    // Never a field the framework writes (its id, its stamps, a line's version), which `Edit`
    // refuses: a new record carries what a person may write, a stored one what changed — the
    // server puts it over what it stored and the caller's draft.
    values: isNew ? creationOf(state.meta, values) : editedOf(state.meta, values, changed),
    changed,
    version: draftNow.current?.version ?? 0,
    ...(typeof opening.shown["version"] === "number"
      ? { origin_version: opening.shown["version"] }
      : {}),
    action,
  });

  const hold = (work: Promise<boolean>, name?: string) => {
    const { held } = opening;
    // One that breaks holds nothing for ever: it did not go well, and says so by itself.
    const settled = work.catch(() => false);
    const say = () => {
      if (isOpen()) setSending([...held.values()].filter((one) => one !== undefined));
    };
    held.set(settled, name);
    if (name !== undefined) say();
    void settled.then(() => {
      if (held.delete(settled) && name !== undefined) say();
    });
  };

  const edit: Editing = {
    values,
    changed,
    dirty: Object.keys(changed).length > 0,
    unsaved: Object.keys(changed).length > 0 || sending.length > 0 || unsent.size > 0,
    key: String(sitting),
    set: (name, value) => {
      // Written by a screen that waited —a range being read, an «undo»— for the record of before.
      if (open.current !== opening || isAbsent) return;
      // Over what was typed last, not this render's: two fields set in one gesture (a key and
      // the record held beside it) both land.
      const next = { ...typedNow.current, [name]: value };
      write(next);
      if (failure !== null && !rewritten.has(name))
        setRewritten((before) => new Set(before).add(name));
      ask(next, [name]);
    },
    writable,
    state: (name) => {
      const said = fieldStateOf(state.meta, name, values, fromServer);
      return writable ? said : { ...said, readonly: true, required: false };
    },
    cell: (name, index, field) => {
      const line = (Array.isArray(values[name]) ? values[name] : [])[index] as
        AnyRecord | undefined;
      const definition = state.meta?.fields[name]?.definition;
      const said = fieldStateOf(
        definition,
        field,
        line ?? {},
        lineStatesOf(fromServer, name, line, index, definition?.identity || "id"),
      );
      return writable ? said : { ...said, readonly: true, required: false };
    },
    // A refusal's word on a field holds until the field is written again: corrected, it is
    // the next save's to judge — a flow would otherwise stay blocked by what no longer holds.
    errors: Object.fromEntries(
      Object.entries(fieldErrorsOf(failure)).filter(
        ([at]) => !rewritten.has(at.split("/")[0] ?? at),
      ),
    ),
    advice,
    missing: missingOf(state.meta, values, fromServer),
    saving,
    failure,
    conflict,
    // Restored: the draft's values were put back over the record (they came apart), or the
    // record itself was answered from the draft (sincpro_framework: no values apart).
    restored:
      draft !== null && (draft.values === undefined || Object.keys(changed).length > 0),
    draft,
    hold,
    notSent: (name, is) => {
      const now = unsentNow.current;
      if (open.current !== opening || now.has(name) === is) return;
      putUnsent(new Set(is ? [...now, name] : [...now].filter((one) => one !== name)));
    },
    save: () => storeForm(land),
    ...(isNew
      ? {
          saveAndNew: async (next) => {
            const landed: { stored: StoredRecord | null } = { stored: null };
            await storeForm((own, key, answer) => {
              if (typedSince(own).length > 0 || !isWhole()) return land(own, key, answer);
              landed.stored = {
                id: key,
                values: { ...own.values, ...(answer as AnyRecord | null) },
              };
            });
            const { stored } = landed;
            if (stored === null) return null;
            // Out of the write: it is stored whatever the application's function does, and one
            // that breaks is not a refusal — pressed again, it would be stored twice.
            let carried: AnyRecord = {};
            try {
              carried = carriedOf(state.meta, next?.(stored.values) ?? {});
            } finally {
              if (isOpen()) startOver(carried);
            }
            return stored;
          },
        }
      : {}),
    discard: () => {
      const before = [...opening.held.keys()];
      forget();
      // With what was typed, the files on their way and the ones that did not get there.
      sitAgain();
      // The draft lives on the server: discarding only here would bring it back on the next read.
      // One being kept right now is dropped once it is known.
      if (editing === undefined || (draft === null && before.length === 0)) return;
      hold(discardDraft(editing, before));
    },
    created,
    // A draft is kept against a record: a stored one, or a new one born by `Edit` under its key.
    ...(editing === undefined || isAbsent || (isNew && !byEdit)
      ? {}
      : {
          keep: async () => {
            // After what is on its way: a second one, pressed before the first answered, is kept
            // over the version the first one left.
            const before = [...opening.held.keys(), opening.coming?.landed];
            // While a save travels there is nothing to keep: what is typed since stays, dirty.
            const work = Promise.all(before).then(
              () => isOpen() && opening.sent === null && keepDraft(editing),
            );
            hold(work);
            await work;
          },
        }),
  };

  async function keepDraft(route: NonNullable<typeof editing>): Promise<boolean> {
    const values = valuesNow();
    const changed = changedNow();
    try {
      const body = editOf("save_draft", values, Object.keys(changed));
      const { draft: now } = await operations.call<Edited>(
        route,
        withTargetsOf(route, values, body),
      );
      if (!isOpen()) return false;
      if (now) {
        const { version, origin_version } = now;
        putDraft({ values: changed, version, origin_version });
        // A reading asked before it was kept would bring back the draft of before.
        if (reading.current !== null) readAgain();
      }
      return true;
    } catch (error) {
      if (isOpen()) refused(error);
      return false;
    }
  }

  /** Drops the draft on the server, after what is on its way. What waits for it always goes on. */
  async function discardDraft(
    route: NonNullable<typeof editing>,
    before: readonly Promise<boolean>[],
  ): Promise<boolean> {
    await Promise.all(before);
    const kept = draftNow.current;
    if (!isOpen() || kept === null) return true;
    const own = send(opening.shown);
    const body = editOf("discard", opening.shown, []);
    putDraft(null);
    try {
      await operations.call(route, withTargetsOf(route, opening.shown, body));
      own.stored = true;
      if (!isOpen()) return true;
      // A reading asked before it was dropped may have brought it back meanwhile: the save that
      // waited for this would go against a draft the server no longer has.
      putDraft(null);
      readAgain();
    } catch (error) {
      if (isOpen()) {
        // Still kept there: it can be discarded again.
        putDraft(kept);
        refusedOf(own, error);
      }
    }
    return true;
  }

  /** Where the screen goes once a new record is stored: `key` is its identity, when it is known. */
  type Landing = (own: ReturnType<typeof send>, key: string | null, answer: unknown) => void;

  /** It becomes the record stored; one whose identity nobody said leaves an empty form. */
  function land(...[own, key, answer]: Parameters<Landing>): void {
    if (key !== null) return become(own, key);
    opening.sent = null;
    forget();
    setCreated(answer);
    setSaving(false);
  }

  /** Stores what is on the form, after what the save waits for — a file on its way, the reading
   *  that brings one the backend put. The wait is written here and not in a function of its own:
   *  one step later, a draft kept after the save was pressed would go before it. */
  async function storeForm(landing: Landing): Promise<boolean> {
    if (isAbsent) return false;
    // More may come while the first ones are waited for: another file, a draft being kept.
    while (opening.held.size > 0 || opening.coming !== null) {
      setSaving(true);
      const held = [...opening.held];
      const answers = await Promise.all(held.map(([work]) => work));
      await opening.coming?.landed;
      if (!isOpen()) return false;
      const stopped = held.filter((_, at) => answers[at] === false);
      if (stopped.length > 0 || statusNow.current === "failed") {
        setSaving(false);
        const fields = stopped.flatMap(([, name]) => name ?? []);
        if (fields.length > 0) refused(new FileNotSent([...new Set(fields)]));
        return false;
      }
    }
    // Stored, nobody could edit it: a file that did not get there would have nowhere to go.
    if (isNew && editing === undefined && unsentNow.current.size > 0) {
      refused(new FileNotSent([...unsentNow.current]));
      return false;
    }
    return isNew && !byEdit ? create(landing) : store(landing);
  }

  async function store(landing: Landing): Promise<boolean> {
    if (editing === undefined) throw new Error(`${entity.key} has no edit`);
    const values = valuesNow();
    const own = send(values);
    const key = keyNow();
    setSaving(true);
    setFailure(null);
    try {
      const body = editOf("save", values, Object.keys(changedNow()));
      const answer = await operations.call(editing, withTargetsOf(editing, values, body));
      own.answer = storedOf(answer, state.meta, key);
      // An answer that comes back after the screen went elsewhere lands nowhere.
      if (!isOpen()) return true;
      setDraft(null);
      // Stored under the key it was born with: the hook becomes that record and reads it.
      if (isNew) landing(own, key, own.answer);
      else {
        own.stored = true;
        readAgain();
      }
      return true;
    } catch (error) {
      // A write is never aborted: the server may have done it.
      if (isOpen()) {
        refusedOf(own, error);
        setSaving(false);
      }
      return false;
    }
  }

  async function create(landing: Landing): Promise<boolean> {
    const creator = entity.operations.commands?.create;
    if (creator === undefined) throw new Error(`${entity.key} has no create`);
    const values = valuesNow();
    const own = send(values);
    setSaving(true);
    setFailure(null);
    setCreated(null);
    const body = creationOf(state.meta, values);
    const idempotencyKey = creating.current.keyFor(body);
    try {
      const answer = await operations.call<unknown>(creator, body, { idempotencyKey });
      creating.current.settle(null);
      if (!isOpen()) return true;
      const key = state.meta?.get_id || state.meta?.identity || "id";
      const said =
        typeof answer === "object" && answer !== null ? (answer as AnyRecord) : null;
      const made = said?.[key];
      const known = typeof made === "string" || typeof made === "number";
      landing(own, known ? String(made) : null, answer);
      return true;
    } catch (error) {
      creating.current.settle(error);
      if (isOpen()) {
        refusedOf(own, error);
        setSaving(false);
      }
      return false;
    }
  }

  const handle = { entity, id, isNew, locale, reload, refresh, edit };
  if (isAbsent) {
    const meta = knownModelOf(metas, entity) ?? null;
    return { status: "absent", record: null, meta, error: null, ...handle };
  }
  return { ...state, ...handle };
}
