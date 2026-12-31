"use client";

import type { Entity, ResourceRef } from "@sincpro/client-framework";
import { type AnyRecord, type Expression, type Meta, nameOf } from "@sincpro/criteria";
import type { ViewProps } from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import {
  type Addition,
  type ExtensionPoint,
  extensionPoint,
  type Piece,
  type Placement,
} from "@sincpro/web-framework/core/extension";
import { useAdded } from "@sincpro/web-framework/react/additions";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { holdsOn } from "@sincpro/web-framework/web/entity/action/offer";
import { useViewOf } from "@sincpro/web-framework/web/workspace/view";
import { lazyComponent, RecordSkeleton, Tabs } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";
import {
  type ComponentType,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/** What a reference says of the view its record opens in; without it, the entity's own. */
const VIEW_PARAM = "view";

/** The entity's own screen among its views: what a reference that names none opens. */
const OWN = "";

/** What `defineView` is told of a view: how it is named, when it is offered and what it draws. */
export type RecordViewSpec<T extends AnyRecord> = Placement & {
  /** Unique among the views of its entity, and by custom its bounded context's name first:
   *  `accounting.journal-entry`. It is what a link keeps. */
  id: string;
  /** How it is offered, and what the tab says beside the record's name: «Journal entry». */
  title: string;
  icon?: LucideIcon;
  /** Offered only on the records that hold it — a hint, as an action's: a function of the record,
   *  or an expression read with the model. */
  when?: ((record: T) => boolean) | Expression<T>;
  /** What a record created in it starts with: the same form, in another context. */
  starting?: Readonly<Partial<T>>;
} & (
    | {
        /** Its screen: a component of the application's own, or the record's screen its way. */
        record: ComponentType<ViewProps>;
        load?: undefined;
      }
    | {
        /** Its screen in a chunk of its own, asked for when it first opens. */
        load: () => Promise<{ record: ComponentType<ViewProps> }>;
        record?: undefined;
      }
  );

/** A way of looking at one record, as a module brings it (`ApplicationModule.views`). */
export type RecordView = {
  /** Whose records it shows. */
  readonly entity: Entity;
  readonly id: string;
  readonly title: string;
  /** One record in this view: what opens it, what a link keeps. */
  ref(id: string): ResourceRef;
  /** A new one, created in this view: it starts with the view's values, under the ones given. */
  newRef(values?: AnyRecord): ResourceRef;
  /** What it adds to the entity's place: the module's to hand on. */
  readonly addition: Addition;
};

/** What a view is where it is drawn. */
export type ViewPiece = {
  title: string;
  icon: LucideIcon | undefined;
  /** Whether it is offered on a record. */
  holds: (record: AnyRecord, meta: Meta | null) => boolean;
  Screen: ComponentType<ViewProps>;
  ref: (id: string) => ResourceRef;
};

/** The place an entity has for the views of its records, whoever brings them. */
const viewPoint = (entity: Pick<Entity, "key">): ExtensionPoint<ViewPiece> =>
  extensionPoint<ViewPiece>(`view:${entity.key}`);

/**
 * A named way of looking at ONE record: a payment as its receipt, as its journal entry, as the
 * cash register's form.
 *
 *     // payments: the same form, in the context of the cash register
 *     export const atTheRegister = defineView(payments, {
 *       id: "payments.register",
 *       title: "Cash register",
 *       starting: { method: "cash" },
 *       record: () => <RecordScreen entity={payments} fields={["amount", "customer_id"]} />,
 *     });
 *
 *     // accounting: it knows payments; payments does not know accounting
 *     export const journalEntry = defineView(payments, {
 *       id: "accounting.journal-entry",
 *       title: "Journal entry",
 *       when: { field: "state", operator: "=", value: "posted" },
 *       load: () => import("./journal_entry"),
 *     });
 *
 *     export const accounting: ApplicationModule = { name: "accounting", views: [journalEntry] };
 *     api.open(journalEntry.ref("P-0001"));
 *
 * Context: what a record IS — its key, its operations — and how it is looked at are two things. A
 * list already had both: `defineList` names a way of looking at N of them. A record had one screen,
 * so a receipt was another resource with the payment's id copied in it: found twice by ⌘K, and
 * its own to whoever drew the payment. Here the record is one, found once, and each view is a
 * reference to it: a link, a crumb and a window keep which one it was.
 *
 * It is what a module adds to an entity's place, as `recordPoint` is for a block: whoever owns the
 * record opens nothing and imports nobody, and a module that is not installed brings no view.
 */
export function defineView<T extends AnyRecord>(
  entity: Entity<T>,
  spec: RecordViewSpec<T>,
): RecordView {
  const { id, title, icon, when, starting, before, after } = spec;
  const inIt = (ref: ResourceRef): ResourceRef => ({
    ...ref,
    params: { ...ref.params, [VIEW_PARAM]: id },
  });
  const ref = (key: string) => inIt(entity.ref(key));
  const Screen =
    spec.load === undefined
      ? spec.record
      : lazyComponent(
          async () => (await spec.load()).record as typeof RecordLoading,
          RecordLoading,
        );
  const placement = (before === undefined ? { after } : { before }) as Placement;
  return {
    entity,
    id,
    title,
    ref,
    newRef: (values) => inIt(entity.newRef({ ...starting, ...values })),
    addition: viewPoint(entity).add({
      ...placement,
      id,
      title,
      icon,
      holds: (record, meta) => holdsOn(when as Parameters<typeof holdsOn>[0], record, meta),
      Screen,
      ref,
    }),
  };
}

function RecordLoading(_props: ViewProps) {
  return <RecordSkeleton label={frameworkCopy().record.loading} />;
}

/** The views the modules of the application bring to an entity's records, in their order. */
export function useRecordViews(entity: Pick<Entity, "key">): readonly Piece<ViewPiece>[] {
  return useAdded(viewPoint(entity));
}

/** The view a reference opens its record in; `undefined` for the entity's own, or one that no
 *  module brings. */
export function useViewShown(
  entity: Pick<Entity, "key">,
  resource: ResourceRef,
): Piece<ViewPiece> | undefined {
  const asked = resource.params?.[VIEW_PARAM];
  return useRecordViews(entity).find((one) => one.id === asked);
}

/** `ref` in the view `resource` is open in: the next record of the list, the one just created. */
export function inSameView(ref: ResourceRef, resource: ResourceRef): ResourceRef {
  const view = resource.params?.[VIEW_PARAM];
  return view === undefined ? ref : { ...ref, params: { ...ref.params, [VIEW_PARAM]: view } };
}

/** A record as the screen that shows it read it: what says which of its views hold for it. */
type Shown = {
  key: string;
  id: string;
  record: AnyRecord;
  meta: Meta | null;
  locale: string | undefined;
};

const ShownRecord = createContext<((shown: Shown | null) => void) | null>(null);

/** Tells the view around which record its screen shows, once it is read (`useRecordInWorkspace`). */
export function useTellShown(reading: RecordReading<AnyRecord>): void {
  const tell = useContext(ShownRecord);
  const { entity, id, meta, locale } = reading;
  const record = reading.status === "ready" && !reading.isNew ? reading.record : null;
  useEffect(() => {
    tell?.(record === null ? null : { key: entity.key, id, record, meta, locale });
  }, [tell, entity, id, meta, locale, record]);
}

/** What a `<RecordInView>` takes: whose record it is, its own screen, and where it is drawn. */
export type RecordInViewProps = Partial<ViewProps> & {
  entity: Entity;
  /** The entity's own screen: what is shown when the reference names no view. */
  record: ComponentType<ViewProps>;
};

/**
 * A record in the view its reference names, else in the entity's own (`record`), under the ways
 * of looking at it that hold for it. `entityView` draws it; a page of the application's own writes
 * it where it shows a record.
 *
 * The strip is the same whoever draws the screen below: a view is changed in place, no crumb
 * deeper, and what was typed and not stored is asked about as in any other leaving. A reference to
 * a view nobody brings — its module was taken out, a link of another day — shows the record all
 * the same: what the link names is still there.
 */
export function RecordInView({ entity, record: Own, ...around }: RecordInViewProps) {
  const { api, resource } = useViewOf("RecordInView", entity, around.api, around.resource);
  const views = useRecordViews(entity);
  const now = views.find((one) => one.id === resource.params?.[VIEW_PARAM]);
  const [shown, setShown] = useState<Shown | null>(null);
  const Screen = now?.Screen ?? Own;
  // The same element while nothing of it changed: telling who it shows does not draw it again.
  const screen = useMemo(
    () => <Screen api={api} resource={resource} />,
    [Screen, api, resource],
  );
  // Decided by the modules that are there, not by the record: a strip that came with it would
  // mount its screen twice.
  if (views.length === 0) return screen;
  const here = shown?.key === entity.key && shown.id === resource.id ? shown : null;
  const offered =
    here === null
      ? []
      : views.filter((one) => one === now || one.holds(here.record, here.meta));
  return (
    <ShownRecord.Provider value={setShown}>
      <div className="flex h-full min-h-0 flex-col">
        {here === null || offered.length === 0 ? null : (
          <div className="bg-surface px-4">
            <Tabs
              look="underline"
              label={frameworkCopy().record.views}
              tabs={[
                { id: OWN, label: nameOf(here.meta, here.locale) || entity.kind },
                ...offered.map(({ id, title, icon }) => ({ id, label: title, icon })),
              ]}
              current={now?.id ?? OWN}
              onSelect={(id) => {
                const to = offered.find((one) => one.id === id) ?? entity;
                api.replace(to.ref(here.id));
              }}
            />
          </div>
        )}
        <div className="min-h-0 flex-1">{screen}</div>
      </div>
    </ShownRecord.Provider>
  );
}
