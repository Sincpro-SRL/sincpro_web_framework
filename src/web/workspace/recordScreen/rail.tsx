"use client";

import { withoutEchoes } from "@sincpro/web-framework/core/conversation";
import { type NoProps, resolveParts, written } from "@sincpro/web-framework/web/parts";
import { Isolated } from "@sincpro/web-framework/web/Isolated";
import { Stages } from "@sincpro/web-framework/web/workspace/recordScreen/stages";
import { screenPart } from "@sincpro/web-framework/web/workspace/recordScreen/state";
import { type DockMore, type MetricsProps, Record } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** The crumbs that lead back, when the workspace opened it from somewhere. */
export const Crumbs = screenPart<NoProps>("Crumbs", (_props, { screen }) =>
  screen.crumbs.length === 0 ? null : <Record.Crumbs crumbs={screen.crumbs} />,
);

/** «3 / 64» and the neighbours, when it was opened from a list and nothing is typed. */
export const Pager = screenPart<NoProps>("Pager", (_props, { screen }) =>
  screen.pager === undefined ? null : <Record.Pager {...screen.pager} />,
);

/** Reading the screen again, by hand or every so often, when it asks for it (`autoReload`). */
export const Reload = screenPart<NoProps>("Reload", (_props, { autoReload }) =>
  autoReload === undefined ? null : <Record.Reload {...autoReload} />,
);

/**
 * The screen's actions and the record's lifecycle — floating in the dock, or in the rail when
 * the screen draws them by hand. The application's word on the record's moment goes with them.
 *
 * The `<Action>`s written inside it act on the record — offered once it is stored —, beside the
 * `actions` prop's and before the lifecycle's. Written alone in the screen, it keeps the
 * default screen:
 *
 *     <RecordScreen entity={colegiados} {...props}>
 *       <RecordScreen.Actions>
 *         <AccionesDeSituacion />
 *       </RecordScreen.Actions>
 *     </RecordScreen>
 */
export const Actions = screenPart<{
  visible?: number | undefined;
  /** How «More» says whose each action is, when several records are on the screen: `sections` (the
   *  default), `columns`, `note`, `submenus` — or a function that draws the application's own from
   *  the same sections (web-ui's `DockMenu`). */
  grouping?: DockMore | undefined;
  children?: ReactNode;
}>("Actions", ({ visible, grouping }, state) => {
  const { docked, drawn, screen } = state;
  const moment = screen.moment;
  return [
    drawn === null ? null : <Record.Actions key="actions">{drawn}</Record.Actions>,
    docked.length === 0 && moment === undefined ? null : (
      <Record.Dock
        key="dock"
        actions={docked}
        moment={moment}
        visible={visible}
        grouping={grouping}
      />
    ),
  ];
});

/** What hangs off the record — its payments, its members —, as web-ui's smart buttons. */
export const Smart = screenPart<NoProps>("Smart", (_props, { links }) =>
  links.length === 0 ? null : <Record.Smart links={links} />,
);

/** What `RecordScreen.Metrics` takes: its figures, and what they are called together. Not `ordered`: the
 *  ones another context adds are no step of a way. */
export type RecordMetricsProps = Omit<MetricsProps, "children" | "ordered"> & {
  children?: ReactNode;
};

/**
 * How the record stands, in figures: a row of its own under the links and the way it goes. After
 * them, each on its own, the ones other bounded contexts add (`recordPoint(…).add({ Metrics })`).
 * Written alone in the screen, it keeps the default screen:
 *
 *     <RecordScreen entity={members}>
 *       <RecordScreen.Metrics label="Account">
 *         <Metric label="Owes" value="Bs 75,00" onClick={() => open(dues.listRef(unpaid))} />
 *       </RecordScreen.Metrics>
 *     </RecordScreen>
 *
 * Not on a new record: it does not stand anywhere yet.
 */
export const Metrics = screenPart<RecordMetricsProps>(
  "Metrics",
  ({ children, ...row }, { reading, added }) => {
    const others = added.filter((one) => one.Metrics !== undefined);
    if (reading?.isNew === true || (children === undefined && others.length === 0))
      return null;
    return (
      <Record.Metrics {...row}>
        {children}
        {others.map(({ id, Metrics: Figures }) =>
          Figures === undefined ? null : (
            <Isolated key={id} id={id} fallback={null}>
              <Figures />
            </Isolated>
          ),
        )}
      </Record.Metrics>
    );
  },
);

/** The band in front of the record. Empty, it draws crumbs, pager, links, figures and actions — and no band at
 *  all when none of them has anything to say (an empty one is a blank strip in a modal). */
export const Rail = screenPart<{ children?: ReactNode }>("Rail", ({ children }, state) => {
  const inside = written(
    resolveParts(
      children ?? [
        <Crumbs key="crumbs" />,
        <Reload key="reload" />,
        <Pager key="pager" />,
        <Smart key="smart" />,
        state.staged === undefined ? null : <Stages key="stages" {...state.staged} />,
        <Metrics key="metrics" {...state.metrics} />,
        <Actions key="actions" />,
      ],
      state,
    ),
  );
  return inside.length === 0 ? null : <Record.Rail>{inside}</Record.Rail>;
});

/** Who made it and who changed it last, when the record says so. */
export const Audit = screenPart<NoProps>("Audit", (_props, { screen }) =>
  screen.audit === undefined ? null : <Record.Audit {...screen.audit} />,
);

/** The record's history beside the paper, and its conversation when the screen declares one —
 *  one column, by time. A fact that IS a message is drawn once, as the message. */
export const Activity = screenPart<NoProps>("Activity", (_props, { screen, talk }) =>
  screen.history === undefined && talk === undefined ? null : (
    <Record.Activity {...talk} events={withoutEchoes(screen.history, talk?.messages)} />
  ),
);
