"use client";

import { type Entity, type ResourceRef, WITH_PARAM } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { isPlaceOf } from "@sincpro/web-framework/core/relation";
import {
  type AbsentRecord,
  type ReadyRecord,
  type RecordReading,
  useRecord,
} from "@sincpro/web-framework/react/useRecord";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * SEVERAL aggregates of one screen, governed together: which ones they are, what is unsaved in any
 * of them, and one save for all.
 *
 *     const { records, unsaved, save } = useAggregates({
 *       sale: { entity: sales, resource: id },
 *       invoice: {
 *         entity: invoices,
 *         resource: ({ sale }) => (sale.isNew ? invoices.newRef() : sale.record?.invoice_id),
 *         foreignKeys: ({ sale }) => ({ sale_id: sale.id }),
 *       },
 *     });
 *     records.invoice.record?.total          // typed: each one is what `useRecord` answers
 *
 * Context: a record screen (`RecordScreen`) has ONE record it is about, and every other aggregate on
 * it is that record's guest: it saves by itself and disappears with it. A sale, its invoice and its
 * deliveries are three processes of three owners, and the screen that follows them is about none in
 * particular. Written with `useRecord` twice, each screen solved again the same five things:
 *
 *   1. **Which one is read off another.** `resource` as a function reads the aggregates written
 *      before it, and waits only for the ones it really reads: two that hang off the same sale are
 *      asked for at once.
 *   2. **There may be none.** `null`, `undefined` or an empty key is `absent` — never the form of a
 *      new record nobody asked for. A new one is said: `invoices.newRef()`.
 *   3. **What was typed outlives the others' writes.** Storing the sale changes what the invoice's
 *      `resource` answers; the invoice being typed into stays until it is saved or discarded.
 *      Another sale opened starts all of them over.
 *   4. **One save.** One after the other, in the order they are written, stopping at the first one
 *      refused. What was stored is stored: pressed again, only the rest travels.
 *   5. **Two created at once.** A new one is stored after the ones it points at, and takes their
 *      key then (`foreignKeys`).
 *
 * It is not a unit of work: each aggregate is a transaction of its own on the server, and a screen
 * cannot undo one that was stored. When all or nothing is the rule it is a use case of the backend, one
 * Command over all of them, and the same save calls it (`store`):
 *
 *     useAggregates({ sale: {…}, invoice: {…} }, {
 *       store: ({ sale, invoice }) =>
 *         salesBoundedContext.execute(
 *           new CommandCorrectSale(sale.id, sale.edit.values, invoice.edit.values),
 *         ),
 *     });
 */
export type AggregateRecords = Readonly<Record<string, AnyRecord>>;

/** One of the aggregates: what `useRecord` answers, or that there is none. */
export type AggregateReading<T extends AnyRecord> = RecordReading<T> | AbsentRecord<T>;

/** One that is not on its way any more: its record, or that there is none. */
export type SettledAggregate<T extends AnyRecord> = ReadyRecord<T> | AbsentRecord<T>;

export type AggregateReadings<Records extends AggregateRecords> = {
  readonly [Name in keyof Records]: AggregateReading<Records[Name]>;
};

export type SettledAggregates<Records extends AggregateRecords> = {
  readonly [Name in keyof Records]: SettledAggregate<Records[Name]>;
};

/** Which record it is: its key, its reference (`entity.newRef()` creates one), or none. */
export type AggregateResource = string | ResourceRef | null | undefined;

export type AggregateDeclaration<T extends AnyRecord, Records extends AggregateRecords> = {
  entity: Entity<T>;
  /** Which one, or how to read it off the ones written before it. */
  resource: AggregateResource | ((before: SettledAggregates<Records>) => AggregateResource);
  /** What a NEW one takes from the ones written before it when it is stored: the key it points at
   *  them by. Until then it is not asked of the person. */
  foreignKeys?: ((before: SettledAggregates<Records>) => Partial<T>) | undefined;
};

export type AggregateDeclarations<Records extends AggregateRecords> = {
  readonly [Name in keyof Records]: AggregateDeclaration<Records[Name], Records>;
};

/** What a save left. */
export type AggregatesOutcome = {
  /** Everything that was unsaved is stored. */
  isComplete: boolean;
  /** The ones stored, in their order. */
  saved: readonly RecordReading<AnyRecord>[];
  /** The one that was not, with its reason in its own `edit`: `errors`, `failure`, `conflict`,
   *  `missing`. The ones after it were not tried. */
  refused: RecordReading<AnyRecord> | null;
  /** Why one use case for all (`store`) was refused, as it threw it. */
  failure: unknown;
};

export type AggregatesOptions<Records extends AggregateRecords> = {
  /** Everything was stored: each one with its key, the ones just created too. */
  onSaved?: ((records: AggregateReadings<Records>) => void) | undefined;
  /**
   * Stores them all with ONE use case of the backend, both or neither, in place of one save each.
   * Refused, it throws, and nothing typed is lost. Once it answers, what was typed is let go and
   * they are read again; one it created is the use case's to open.
   *
   * It answers something, or `null`: `undefined` is how the hooks that keep their own error
   * (`useServiceCommand`, `useCommand`) say they were refused.
   */
  store?:
    | ((
        records: AggregateReadings<Records>,
      ) => Promise<NonNullable<unknown> | null | undefined>)
    | undefined;
};

export type Aggregates<Records extends AggregateRecords = AggregateRecords> = {
  /** Each one by its name. */
  records: AggregateReadings<Records>;
  /** Whether leaving now would lose something, in any of them. */
  unsaved: boolean;
  /** How many fields changed, in all of them. */
  changes: number;
  /** What a save stores now, in its order. */
  pending: readonly RecordReading<AnyRecord>[];
  /** What a save waits for: the required fields left empty, by aggregate. */
  missing: readonly { reading: RecordReading<AnyRecord>; fields: readonly string[] }[];
  saving: boolean;
  /** The last save, while it stands: `null` before the first one and after a `discard()`. */
  outcome: AggregatesOutcome | null;
  /** Stores what is unsaved, one after the other, until one is refused. Nothing travels while a
   *  required field is empty. */
  save: () => Promise<AggregatesOutcome>;
  /** Drops what was typed, in all of them. */
  discard: () => void;
  /** Reads all of them again. */
  reload: () => void;
  /** A record a block read by itself (one of N deliveries) enters the save with the others — after
   *  them — while the block is on screen: what `useJoinedAggregate` calls. */
  join: (block: string, reading: RecordReading<AnyRecord>) => void;
  leave: (block: string) => void;
};

type AnyReading = AggregateReading<AnyRecord>;
type AnyRecordReading = RecordReading<AnyRecord>;
type AnyDeclaration = AggregateDeclaration<AnyRecord, AggregateRecords>;

/** What an aggregate is open with. `key` compares it: a reference is a new object every render. */
type Opened = { key: string; resource: string | ResourceRef | null };

/** It is read off one that is still on its way: not known yet. */
const WAITING: Opened = { key: "waiting", resource: null };
const NONE: Opened = { key: "none", resource: null };
const isStored = (opened: Opened) => opened.key.startsWith("stored ");
const isCreating = (opened: Opened) => opened.key.startsWith("new ");
const storedAs = (id: string): Opened => ({ key: `stored ${id}`, resource: id });

function openedOf(resource: AggregateResource): Opened {
  if (resource === null || resource === undefined || resource === "") return NONE;
  if (typeof resource === "string") return storedAs(resource);
  return resource.id === undefined || resource.id === ""
    ? { key: `new ${String(resource.params?.[WITH_PARAM] ?? "")}`, resource }
    : { ...storedAs(resource.id), resource };
}

const isUnsaved = (one: AnyReading): boolean => one.status === "ready" && one.edit.unsaved;

/** Thrown by the aggregates a declaration reads: the one it asks for cannot be read now. */
class NotSettled extends Error {
  constructor(readonly aggregate: string) {
    super(`"${aggregate}" is still being read`);
  }
}

/**
 * The aggregates written before `name`, for its declaration to read. Asking for one says which it
 * depends on (`onRead`); asking for itself, or for one written after it, is a mistake of the
 * declaration and says so.
 */
function writtenBefore(
  name: string,
  names: readonly string[],
  readings: Readonly<Record<string, AnyReading>>,
  onRead: (aggregate: string) => void,
): SettledAggregates<AggregateRecords> {
  const before = names.slice(0, names.indexOf(name));
  return Object.defineProperties(
    {},
    Object.fromEntries(
      names.map((aggregate) => [
        aggregate,
        {
          enumerable: before.includes(aggregate),
          get: () => {
            if (!before.includes(aggregate))
              throw new Error(
                `useAggregates: "${name}" reads "${aggregate}", which is not written before it.`,
              );
            onRead(aggregate);
            const reading = readings[aggregate]!;
            if (reading.status === "ready" || reading.status === "absent") return reading;
            throw new NotSettled(aggregate);
          },
        },
      ]),
    ),
  );
}

/** What a new one takes from the ones before it, and which ones it points at. */
type Pointers = { values: AnyRecord; pointsAt: ReadonlySet<string> };

/** A new one as the screen draws it: what it takes from the others is asked of nobody. */
function withPointers(
  reading: ReadyRecord<AnyRecord>,
  { values }: Pointers,
): ReadyRecord<AnyRecord> {
  const { edit } = reading;
  const isTaken = (place: string) =>
    Object.keys(values).some((name) => isPlaceOf(reading.meta, name, place));
  return {
    ...reading,
    edit: {
      ...edit,
      missing: edit.missing.filter((field) => !isTaken(field)),
      state: (field) =>
        isTaken(field)
          ? { ...edit.state(field), visible: false, required: false }
          : edit.state(field),
    },
  };
}

/** Nothing while one of them is on its way. */
function pointersOf(
  name: string,
  names: readonly string[],
  declared: Readonly<Record<string, AnyDeclaration>>,
  readings: Readonly<Record<string, AnyReading>>,
): Pointers {
  const pointsAt = new Set<string>();
  const { foreignKeys } = declared[name]!;
  if (foreignKeys === undefined || !readings[name]!.isNew) return { values: {}, pointsAt };
  try {
    const before = writtenBefore(name, names, readings, (one) => pointsAt.add(one));
    return { values: foreignKeys(before), pointsAt };
  } catch (error) {
    if (error instanceof NotSettled) return { values: {}, pointsAt };
    throw error;
  }
}

/**
 * What a save stores, by name and in its order: what holds something unsaved, and the new ones they
 * point at — nothing typed in the sale is no reason to store its invoice without it.
 */
function pendingOf(
  names: readonly string[],
  declared: Readonly<Record<string, AnyDeclaration>>,
  readings: Readonly<Record<string, AnyReading>>,
): string[] {
  const needed = new Set<string>();
  const pending = [...names].reverse().filter((name) => {
    const reading = readings[name]!;
    const isPending =
      isUnsaved(reading) || (reading.status === "ready" && reading.isNew && needed.has(name));
    if (isPending)
      for (const one of pointersOf(name, names, declared, readings).pointsAt) needed.add(one);
    return isPending;
  });
  return pending.reverse();
}

/** What a save left, by the name or the block of each one: they are drawn as they are now. */
type Left = {
  /** The opening it is of: another sale opened — or the same one again —, it says nothing. */
  opening: number;
  isComplete: boolean;
  saved: readonly string[];
  refused: string | null;
  failure: unknown;
};

type Joined = { said: string; reading: AnyRecordReading };
type Waiting = { isOver: () => boolean; go: (isHere: boolean) => void };

/** What a save left, with each one as `at` finds it: on this drawing, or on the last one. */
function outcomeOf(
  { saved, refused, isComplete, failure }: Left,
  at: (key: string) => AnyReading | undefined,
): AggregatesOutcome {
  const one = (key: string) => at(key) as AnyRecordReading | undefined;
  return {
    isComplete,
    failure,
    saved: saved.flatMap((key) => one(key) ?? []),
    refused: refused === null ? null : (one(refused) ?? null),
  };
}

export function useAggregates<Records extends AggregateRecords>(
  declarations: AggregateDeclarations<Records>,
  options: AggregatesOptions<Records> = {},
): Aggregates<Records> {
  const declared = declarations as Readonly<Record<string, AnyDeclaration>>;
  const names = Object.keys(declared);
  const written = useRef(names.join(", ")).current;
  if (written !== names.join(", "))
    throw new Error(
      `useAggregates: they are the same ones on every render — "${written}" became ` +
        `"${names.join(", ")}". One that is not there is said by its resource: null.`,
    );

  const [opened, setOpened] = useState<Readonly<Record<string, Opened>>>(() =>
    Object.fromEntries(
      names.map((name) => {
        const { resource } = declared[name]!;
        return [name, typeof resource === "function" ? WAITING : openedOf(resource)];
      }),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [left, setLeft] = useState<Left | null>(null);
  const [joined, setJoined] = useState<ReadonlyMap<string, Joined>>(() => new Map());

  // 1. Each one is read with what it is open with, and says what the ones after it are open with.
  const readings: Record<string, AnyReading> = {};
  const next: Record<string, Opened> = {};
  /** The ones that are another record from this render on: what was read off them starts over. */
  const replaced = new Set<string>();
  /** The ones the screen opened itself, not read off another: together, what it is about. */
  const own: string[] = [];
  for (const name of names) {
    const { entity, resource } = declared[name]!;
    const now = opened[name]!;
    // The names never change between renders (above): the hooks run in the same order always.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const read = useRecord(entity, now.resource);
    let isDerived = false;
    let failed: (AnyReading & { status: "failed" }) | undefined;
    let asked: Opened | undefined;
    if (typeof resource !== "function") asked = openedOf(resource);
    else {
      try {
        asked = openedOf(
          resource(
            writtenBefore(name, names, readings, (one) => {
              isDerived = true;
              if (replaced.has(one)) throw new NotSettled(one);
            }),
          ),
        );
      } catch (error) {
        if (!(error instanceof NotSettled)) throw error;
        const other = readings[error.aggregate]!;
        if (replaced.has(error.aggregate)) asked = WAITING;
        else if (other.status === "failed") failed = other;
      }
    }
    if (!isDerived) own.push(`${name} ${asked!.key}`);
    // What it waits for could not be read: neither will this one, and trying again is trying that.
    if (now !== WAITING) readings[name] = read;
    else if (failed === undefined)
      readings[name] = { ...read, status: "loading", record: null, error: null };
    else {
      const { error, reload } = failed;
      readings[name] = { ...read, status: "failed", record: null, error, reload };
    }
    if (read.status === "ready" && read.isNew)
      readings[name] = withPointers(read, pointersOf(name, names, declared, readings));
    // Created here, it is the record it became: asking for that one changes nothing.
    const isBorn = isCreating(now) && read.id !== "";
    const isSame =
      asked === undefined ||
      asked.key === now.key ||
      (isBorn && asked.key === storedAs(read.id).key);
    // Read off another, it stays while something of it would be lost — and once created, until
    // another stored one is asked for: the sale may not know its invoice yet.
    const isHeld =
      !isSame &&
      isDerived &&
      asked !== WAITING &&
      (saving || read.edit.unsaved || (isBorn && !isStored(asked!)));
    next[name] = asked === undefined || asked.key === now.key || isHeld ? now : asked;
    if (!isSame && !isHeld) replaced.add(name);
  }
  // While rendering, as React asks for a state that follows another: an effect would draw the
  // invoice of the sale before under the new one first.
  if (names.some((name) => next[name] !== opened[name])) setOpened(next);

  const about = own.join(", ");
  const [opening, setOpening] = useState({ about, number: 0 });
  if (opening.about !== about) setOpening({ about, number: opening.number + 1 });

  // 2. What a save reads is what is on screen when each one's turn comes, not what was there when
  // it was pressed: the first one stored changes the others.
  const latest = useRef({ declared, readings, options, left, opening: opening.number });
  const latestJoined = useRef(new Map<string, AnyRecordReading>());
  const waiting = useRef(new Set<Waiting>());
  const isHere = useRef(true);
  const lookAgain = useCallback(() => {
    for (const one of [...waiting.current]) {
      if (!one.isOver()) continue;
      waiting.current.delete(one);
      one.go(true);
    }
  }, []);
  useLayoutEffect(() => {
    latest.current = { declared, readings, options, left, opening: opening.number };
    lookAgain();
  });
  useEffect(() => {
    const waited = waiting.current;
    isHere.current = true;
    return () => {
      isHere.current = false;
      for (const one of waited) one.go(false);
      waited.clear();
    };
  }, []);
  /** Resolves once `isOver`, looked at after every drawing; `false` when the screen is gone. */
  const until = (isOver: () => boolean): Promise<boolean> =>
    isOver()
      ? Promise.resolve(isHere.current)
      : new Promise((go) => waiting.current.add({ isOver, go }));

  const join = useCallback(
    (block: string, reading: AnyRecordReading) => {
      latestJoined.current.set(block, reading);
      lookAgain();
      const { unsaved, saving, changed, missing, errors, conflict, failure } = reading.edit;
      // What the save bar draws of it: a block drawn again with the same says nothing new.
      const said = JSON.stringify([
        reading.status,
        reading.id,
        unsaved,
        saving,
        Object.keys(changed),
        missing,
        errors,
        conflict,
        failure != null,
      ]);
      setJoined((now) =>
        now.get(block)?.said === said ? now : new Map(now).set(block, { said, reading }),
      );
    },
    [lookAgain],
  );
  const leave = useCallback((block: string) => {
    latestJoined.current.delete(block);
    setJoined((now) => {
      if (!now.has(block)) return now;
      const rest = new Map(now);
      rest.delete(block);
      return rest;
    });
  }, []);

  const pending = [
    ...pendingOf(names, declared, readings).map((name) => readings[name] as AnyRecordReading),
    ...[...joined.values()].map(({ reading }) => reading).filter(isUnsaved),
  ];
  const unsaved = pending.some(({ edit }) => edit.unsaved);
  const isSaving = saving || pending.some(({ edit }) => edit.saving);
  // 3. Everything is stored and read back: told after the screen said it holds nothing unsaved, so
  // whoever leaves then is not asked whether to lose it.
  const toTell = useRef<number | null>(null);
  useEffect(() => {
    if (toTell.current === null || unsaved || isSaving) return;
    const isAnother = toTell.current !== opening.number;
    toTell.current = null;
    // Another sale was opened before it could be told: this one is not the one that was saved.
    if (isAnother) return;
    options.onSaved?.(readings as AggregateReadings<Records>);
  });

  /** One that is unsaved, by its name or its block, as it is on screen now. */
  const at = (key: string): AnyReading | undefined =>
    latest.current.readings[key] ?? latestJoined.current.get(key);
  async function storeAll(opening: number): Promise<Left> {
    const { declared, readings, options } = latest.current;
    const keys = [
      ...pendingOf(names, declared, readings),
      ...[...latestJoined.current]
        .filter(([, reading]) => isUnsaved(reading))
        .map(([block]) => block),
    ];
    const lacking = keys.find((key) => (at(key)?.edit.missing.length ?? 0) > 0);
    if (lacking !== undefined)
      return { opening, isComplete: false, saved: [], refused: lacking, failure: null };
    return options.store === undefined || keys.length === 0
      ? storeEach(opening, keys)
      : storeTogether(opening, options.store, keys);
  }

  /** One after the other, each after the ones it points at, until one is refused. */
  async function storeEach(opening: number, keys: readonly string[]): Promise<Left> {
    const saved: string[] = [];
    const isAnother = () => latest.current.opening !== opening;
    const stopped = (refused: string | null): Left => ({
      opening,
      isComplete: false,
      saved,
      refused,
      failure: null,
    });
    for (const key of keys) {
      // Read off the one just stored, it may be on its way again.
      const isSettled = () => isAnother() || at(key)?.status !== "loading";
      if (!(await until(isSettled)) || isAnother()) return stopped(null);
      const reading = at(key);
      // Its block left the screen meanwhile, and took what was typed with it.
      if (reading === undefined || reading.status === "absent") continue;
      if (reading.status !== "ready") return stopped(key);
      const { declared, readings } = latest.current;
      const isDeclared = key in readings;
      // Discarded meanwhile: there is nothing of it to store.
      if (
        !(isDeclared
          ? pendingOf(names, declared, readings).includes(key)
          : isUnsaved(reading))
      )
        continue;
      if (isDeclared) {
        const { values, pointsAt } = pointersOf(key, names, declared, readings);
        const keyless = [...pointsAt].find((one) => at(one)?.isNew === true);
        if (keyless !== undefined) {
          setLeft(stopped(key));
          throw new Error(
            `useAggregates: "${key}" points at "${keyless}", whose create answered no identity.`,
          );
        }
        for (const [field, value] of Object.entries(values)) reading.edit.set(field, value);
      }
      const isStored = await reading.edit.save();
      if (isAnother()) return stopped(null);
      if (!isStored) return stopped(key);
      // Created, it has its key once it is on screen: the ones after it take it from there.
      const isOnScreen = () => {
        const one = at(key);
        return (
          isAnother() ||
          one === undefined ||
          (!one.isNew && one.status !== "loading") ||
          one.edit.created !== null
        );
      };
      if (reading.isNew && !(await until(isOnScreen))) return stopped(null);
      saved.push(key);
    }
    return { opening, isComplete: true, saved, refused: null, failure: null };
  }

  /** All by one use case of the backend: what was typed is let go once each is read again. */
  async function storeTogether(
    opening: number,
    store: NonNullable<AggregatesOptions<Records>["store"]>,
    keys: readonly string[],
  ): Promise<Left> {
    const typed = new Map(keys.map((key) => [key, at(key)]));
    const refused = { opening, isComplete: false, saved: [], refused: null };
    const isAnother = () => latest.current.opening !== opening;
    try {
      const answer = await store(latest.current.readings as AggregateReadings<Records>);
      if (answer === undefined) return { ...refused, failure: null };
    } catch (failure) {
      return { ...refused, failure };
    }
    if (isAnother()) return { ...refused, failure: null };
    for (const key of keys) at(key)?.reload();
    const isReadAgain = (key: string) => {
      const one = at(key);
      return (
        isAnother() ||
        one?.status !== "ready" ||
        one.isNew ||
        one.record !== typed.get(key)?.record
      );
    };
    const isRead = await until(() => keys.every(isReadAgain));
    if (!isRead || isAnother()) return { ...refused, failure: null };
    for (const key of keys) {
      const { edit } = at(key) ?? {};
      // Typed while it was being stored, it is of the next save.
      if (JSON.stringify(edit?.changed) === JSON.stringify(typed.get(key)?.edit.changed))
        edit?.discard();
    }
    return { opening, isComplete: true, saved: keys, refused: null, failure: null };
  }

  const inCourse = useRef<Promise<AggregatesOutcome> | null>(null);
  const save = (): Promise<AggregatesOutcome> => {
    // Pressed twice, it is the same save.
    inCourse.current ??= (async () => {
      setSaving(true);
      setLeft(null);
      try {
        const now = await storeAll(latest.current.opening);
        const isOnScreen = isHere.current && latest.current.opening === now.opening;
        if (!isOnScreen) return outcomeOf(now, at);
        toTell.current = now.isComplete && now.saved.length > 0 ? now.opening : null;
        setLeft(now);
        // Answered with each one as the screen draws it then: with its refusal, with its key.
        await until(() => latest.current.left === now);
        return outcomeOf(now, at);
      } finally {
        inCourse.current = null;
        setSaving(false);
      }
    })();
    return inCourse.current;
  };

  const everyone = () => [
    ...Object.values(latest.current.readings),
    ...latestJoined.current.values(),
  ];
  return {
    records: readings as AggregateReadings<Records>,
    unsaved,
    changes: pending.reduce((sum, { edit }) => sum + Object.keys(edit.changed).length, 0),
    pending,
    missing: pending
      .filter(({ edit }) => edit.missing.length > 0)
      .map((reading) => ({ reading, fields: reading.edit.missing })),
    saving: isSaving,
    outcome:
      left === null || left.opening !== opening.number
        ? null
        : outcomeOf(left, (key) => readings[key] ?? joined.get(key)?.reading),
    save,
    discard: () => {
      for (const one of everyone()) if (isUnsaved(one)) one.edit.discard();
      setLeft(null);
    },
    reload: () => {
      for (const one of everyone()) if (one.status !== "absent") one.reload();
    },
    join,
    leave,
  };
}
