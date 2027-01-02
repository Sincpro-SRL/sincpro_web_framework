"use client";

import {
  type CollectionDefinition,
  type Entity,
  explain,
  type OperationTransport,
  type Selection,
} from "@sincpro/client-framework";
import {
  keysOf,
  type NameBook,
  readMatching,
  searchedAlone,
  SelectionTooLarge,
} from "@sincpro/client-framework/collections";
import type { MetaStore, UseCaseCall } from "@sincpro/client-framework/contracts";
import { keyFieldOf, knownModelOf } from "@sincpro/client-framework/fields";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { fieldErrorsOf, lookupOf, summaryOf } from "@sincpro/client-framework/records";
import { BATCH_LIMIT } from "@sincpro/client-framework/screens";
import type { AnyRecord, Expression, Meta } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { lookOf, modelOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import type { Chooser } from "@sincpro/web-framework/domains/relations/services/opening";
import { targetFor } from "@sincpro/web-framework/domains/relations/services/target";
import type {
  BrowseRecords,
  LoadModel,
  RecordOption,
  SearchRecords,
  ToastSpec,
} from "@sincpro/web-ui";
import { createContext, type ReactNode, useContext, useMemo } from "react";

/** A record as a person picks it by name: its key, its name, and what tells it apart. */
export type Choice = { id: string; name: string; detail?: string };

/**
 * The ones of a collection that match a typed text, as a person picks them by name — a ⌘K hit,
 * a relation's record in the search bar: the collection's literal search (`readMatching`), each
 * record whole, read as its name and, beside it, what tells it apart — its `option` look, else its
 * summary's description or type. Never its key.
 *
 *     await findChoices(customers, "andres", { meta: customerMeta, locale: "es", operations })
 *       -> [{ id: "C-7", name: "Andrés Pérez", detail: "NIT 4455667" }, …]
 *
 * Context: each record comes whole and not as a reference (identity and display), for the `option`
 * look and the summary read fields a reference does not carry. ⌘K and the search bar's records read
 * a record the same way, here.
 */
export async function findChoices<T extends object>(
  collection: CollectionDefinition<T>,
  text: string,
  { meta, locale, ...call }: UseCaseCall & { meta: Meta; locale?: string | undefined },
): Promise<Choice[]> {
  const page = await readMatching(collection as CollectionDefinition, text, {
    ...call,
    meta,
  });
  const look = lookOf<T>(collection).option;
  const { summary: fields } = collection;
  return lookupOf(meta, page.rows, fields, locale).map((one) => {
    const own = look === undefined || one.record === undefined ? {} : look(one.record as T);
    const summary =
      one.record === undefined ? undefined : summaryOf(meta, one.record, { fields, locale });
    const detail = own.meta ?? summary?.description ?? summary?.type ?? undefined;
    return {
      id: one.id,
      name: own.name ?? one.label,
      detail,
    };
  });
}

/** What the searches of records ask of the application: who answers, the structures and the names it
 *  knows, and what its relations point at — `useGlobalContext()`'s. */
export type FrameworkReads = {
  operations: OperationTransport;
  metas: MetaStore;
  names: NameBook;
  entities: readonly Entity[];
};

/**
 * web-ui's `searchRecords` (2.7) answered by the framework: the records of a relation the search
 * bar unfolds and the criteria builder picks — «andres» → the customers that match —, each
 * chosen by its key and read by its name.
 *
 * 1. What the relation names, among what the application declared (`targetFor`); one it did not
 *    declare finds nothing — the bar still offers the relation's text.
 * 2. Keys instead of a text (a filter read back from a link): their names, through the book every
 *    cell asks (`NameBook`: one request for all of them, remembered) — a key without one reads as
 *    itself.
 * 3. Else its literal search (`findChoices`), by its structure.
 */
export function recordsSearch(
  framework: FrameworkReads,
  locale: string | undefined,
): SearchRecords {
  return async ({ relation, text, keys, signal }) => {
    const target = targetFor(framework, relation);
    const collection = target?.collection;
    if (target === undefined || collection === undefined) return [];
    if (keys !== undefined)
      return Promise.all(
        keys.map(async (key) => ({
          id: key,
          name: (await framework.names.nameOf(collection, String(key))) ?? String(key),
        })),
      );
    if (!searchedAlone(collection)) return [];
    const meta = knownModelOf(framework.metas, target);
    if (meta === undefined) return [];
    const { operations } = framework;
    const choices = await findChoices(collection, text, { meta, locale, operations, signal });
    return choices.map((one): RecordOption => ({
      id: one.id,
      name: one.name,
      meta: one.detail,
    }));
  };
}

/** `recordsSearch` over the framework's context: the screens' operations, its definitions and
 *  its names, in the provider's language. */
export function useSearchRecords(): SearchRecords {
  const { operations, metas, names, entities, locale } = useGlobalContext();
  return useMemo(
    () => recordsSearch({ operations, metas, names, entities }, locale),
    [operations, metas, names, entities, locale],
  );
}

/**
 * web-ui's `loadModel` (2.8) answered by the framework: the model at the end of a path of
 * relations — «Cliente › País» —, what the criteria builder walks to offer a related record's
 * fields and the records themselves.
 *
 *     await modelLoader(framework, facturaMeta, "es")(["customer"])   ->  the customers' model
 *
 * 1. From the root's definition, each name of the path is a relation of the model before it.
 * 2. Its model is the relation's own definition, when the server published it inside; else the one
 *    of what it names (`targetFor`), as the screens know it (`metas`).
 * Final: that definition as web-ui reads a model (`modelOf`); a path that leads nowhere — a name
 *    the model lacks, a relation to what the application did not declare — is refused.
 */
export function modelLoader(
  framework: FrameworkReads,
  root: Meta,
  locale: string | undefined,
): LoadModel {
  const next = async (meta: Meta, name: string): Promise<Meta | undefined> => {
    const field = meta.fields[name];
    if (field === undefined) return undefined;
    if (field.definition) return field.definition;
    const target =
      typeof field.relation === "string" ? targetFor(framework, field.relation) : undefined;
    return target === undefined ? undefined : knownModelOf(framework.metas, target);
  };
  return async (path) => {
    let meta = root;
    for (const name of path) {
      const found = await next(meta, name);
      if (found === undefined) throw new Error(`no model at ${path.join(" › ")}`);
      meta = found;
    }
    return modelOf(meta, locale);
  };
}

/** `modelLoader` over the framework's context, from a list's definition (none yet: none). */
export function useLoadModel(root: Meta | null | undefined): LoadModel | undefined {
  const { operations, metas, names, entities, locale } = useGlobalContext();
  return useMemo(
    () =>
      root == null
        ? undefined
        : modelLoader({ operations, metas, names, entities }, root, locale),
    [root, operations, metas, names, entities, locale],
  );
}

/**
 * web-ui's `browseRecords` (2.8) answered by the framework: «Buscar más…» under the records of a
 * relation opens their list to choose — several when the place takes several, one
 * otherwise —, on what was typed and without what is already chosen; the keys chosen are answered
 * named.
 *
 * 1. What the relation names (`targetFor`); one the application did not declare is not browsed.
 * 2. What is chosen is left out of the chooser (`not in` its keys), as a picker's chooser does.
 * 3. Several: the chooser answers a `Selection`, read as keys with a ceiling (`keysOf`,
 *    `BATCH_LIMIT`) — past it nothing is chosen and `refused` says why. One: its key.
 * Final: the keys, named through `names` (the `NameBook`), handed to web-ui (`choose`).
 */
export function recordsBrowser(
  framework: FrameworkReads,
  open: { choose?: Chooser<string> | undefined; chooseMany?: Chooser<Selection> | undefined },
  names: SearchRecords,
  refused: (failure: unknown) => void,
): BrowseRecords {
  return (browse) => {
    const target = targetFor(framework, browse.relation);
    if (target === undefined) return;
    const { collection } = target;
    const meta = knownModelOf(framework.metas, target);
    const identity = keyFieldOf(meta ?? target);
    const chosen = browse.chosen.map((one) => String(one.id));
    const scope =
      chosen.length === 0
        ? undefined
        : ({ field: identity, operator: "not in", value: chosen } as Expression);
    const answer = (keys: readonly string[]) =>
      names({
        relation: browse.relation,
        path: browse.path,
        text: "",
        keys,
        signal: new AbortController().signal,
      }).then(browse.choose, refused);
    const { operations } = framework;
    if (
      browse.many &&
      open.chooseMany !== undefined &&
      collection !== undefined &&
      searchedAlone(collection)
    )
      open.chooseMany(
        target,
        (selection) =>
          void keysOf(collection as CollectionDefinition<AnyRecord>, selection, {
            identity,
            limit: BATCH_LIMIT,
            operations,
          }).then(answer, refused),
        browse.text,
        scope,
      );
    else open.choose?.(target, (id) => void answer([id]), browse.text, scope);
  };
}

/**
 * What a person is told when choosing records failed — too many chosen to take at once
 * (`SelectionTooLarge`), in the framework's words; anything else, as the server explained it —,
 * as a web-ui toast.
 */
export function refusalNotice(failure: unknown): ToastSpec {
  if (failure instanceof SelectionTooLarge)
    return {
      tone: "warn",
      message: frameworkCopy().batch.tooMany(failure.size, failure.limit),
    };
  const { heading, sentence } = explain(failure);
  // No form is on screen to say what was refused of each field: the notice does.
  const refused = Object.values(fieldErrorsOf(failure));
  return {
    tone: "bad",
    message: heading,
    detail: [sentence, ...refused].filter(Boolean).join(" "),
  };
}

const Browser = createContext<BrowseRecords | null>(null);

/** «Buscar más…» for every search bar below — what a workspace view gives its screens. */
export function RecordsBrowserProvider({
  value,
  children,
}: {
  value: BrowseRecords;
  children: ReactNode;
}) {
  return <Browser.Provider value={value}>{children}</Browser.Provider>;
}

/** The view's «Buscar más…», or `null` outside a workspace. */
export function useRecordsBrowser(): BrowseRecords | null {
  return useContext(Browser);
}
