import type { StagesProps } from "@sincpro/web-framework/domains/collections/entrypoints";
import {
  frameworkCopy,
  partsIn,
  writtenIn,
} from "@sincpro/web-framework/domains/common/entrypoints";
import { topOf } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { Added } from "@sincpro/web-framework/domains/screens/components/recordScreen/added";
import type { RecordMetricsProps } from "@sincpro/web-framework/domains/screens/components/recordScreen/addition";
import { Aggregate } from "@sincpro/web-framework/domains/screens/components/recordScreen/Aggregate";
import {
  Fields,
  Sections,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/fields";
import {
  Advice,
  Notice,
  Notices,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/notices";
import { Pages } from "@sincpro/web-framework/domains/screens/components/recordScreen/pages";
import { Paper } from "@sincpro/web-framework/domains/screens/components/recordScreen/paper";
import { Problems } from "@sincpro/web-framework/domains/screens/components/recordScreen/problems";
import {
  Actions,
  Activity,
  Audit,
  Metrics,
  Rail,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/rail";
import { Related } from "@sincpro/web-framework/domains/screens/components/recordScreen/Related";
import {
  NextStage,
  Stages,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/stages";
import { Summary } from "@sincpro/web-framework/domains/screens/components/recordScreen/Summary";
import { Record } from "@sincpro/web-ui";
import { cloneElement, Fragment, type ReactElement, type ReactNode } from "react";

/** What a screen's tree says to its root, read once, before anything of it is drawn. */
export type WrittenScreen = {
  /** The tree to draw, its parts not resolved yet: the one written, or the default. */
  tree: ReactNode;
  /** The way the record goes, written at the top (`Stages`). */
  staged: StagesProps | undefined;
  /** The way whose next stage the paper asks for: the form does not repeat its fields. */
  asked: StagesProps | undefined;
  /** Whether what other contexts add to the record has where to be drawn (`Added`). */
  drawsAdded: boolean;
  /** The figures written at the top (`Metrics`), for a rail that draws its default content. */
  metrics: RecordMetricsProps | undefined;
  /** Whether the figures other contexts add have where to be drawn (`Metrics`). */
  drawsMetrics: boolean;
  /** The `<Action>`s written in its `Actions`. */
  actions: ReactNode;
};

const DEFAULT_SCREEN = (
  <>
    <Rail />
    <Paper />
    <Activity />
  </>
);

/** The paper's default content, in the order every record screen draws it — as elements, never
 *  a component: web-ui finds `Pages` and `Audit` among the paper's own children. */
export function paperContent(titled: boolean, staged: StagesProps | undefined): ReactNode {
  return (
    <>
      <Notices />
      <Problems />
      {staged === undefined ? null : <NextStage {...staged} />}
      <Fields title={titled ? frameworkCopy().record.general : undefined} />
      <Sections />
      <Advice />
      <Pages />
      <Added />
      <Audit />
    </>
  );
}

const childrenOf = (one: ReactElement) => (one.props as { children?: ReactNode }).children;

/** `RecordScreen.Actions` with actions in it: they join the screen's, wherever it is written. */
const addsActions = (one: ReactElement) =>
  one.type === Actions && childrenOf(one) !== undefined;

/** What adds to the default screen instead of taking its place. */
const contributes = (one: ReactElement) =>
  one.type === Notice || one.type === Stages || one.type === Metrics || addsActions(one);

/**
 * Reads what a screen wrote.
 *
 * 1. Nothing, or only what adds to it — actions, notices, figures, the way it goes —: the default
 *    screen.
 *    Nothing too when its only part is under a condition that does not hold: never a blank record.
 * 2. Anything else is the whole tree, less what its root takes to where it is drawn: the actions
 *    the way and the figures, written at the top, go in the rail.
 * Final: a paper that draws its default content opens with what the next stage asks for; one
 * written by hand asks only where it writes `NextStage` — else its form keeps those fields.
 */
export function readRecordScreen(children: ReactNode): WrittenScreen {
  const top = topOf(children);
  const isDefault = top.every(contributes);
  const way = top.find((one) => one.type === Stages) as ReactElement<StagesProps> | undefined;
  const staged = way?.props;
  const figures = top.find((one) => one.type === Metrics) as
    ReactElement<RecordMetricsProps> | undefined;
  const hasDefaultRail =
    isDefault || top.some((one) => one.type === Rail && (childrenOf(one) ?? null) === null);
  const hasDefaultPaper =
    isDefault || top.some((one) => one.type === Paper && childrenOf(one) === undefined);
  // An ordinary component, found as it was written: by its type, like a part.
  const [nextStage] = partsIn<StagesProps>(children, NextStage as never);
  return {
    tree: isDefault ? (
      <>
        {top
          .filter((one) => one.type === Notice)
          .map((one, index) => (
            <Fragment key={index}>{one}</Fragment>
          ))}
        {DEFAULT_SCREEN}
      </>
    ) : (
      inTheRail(
        inTheRail(
          top.filter(
            (one) => !addsActions(one) && one.type !== Stages && one.type !== Metrics,
          ),
          way,
        ),
        figures,
      )
    ),
    staged,
    asked: (hasDefaultPaper ? staged : undefined) ?? nextStage,
    drawsAdded: hasDefaultPaper || partsIn(children, Added as never).length > 0,
    metrics: figures?.props,
    drawsMetrics: hasDefaultRail || partsIn(children, Metrics).length > 0,
    actions: writtenIn(children, Actions, [Aggregate, Summary, Related]),
  };
}

/**
 * A tree written by hand with its way (`Stages`) or its figures (`Metrics`) at the top: they go in
 * the rail, the only place web-ui looks for them.
 *
 * 1. No rail written: the part brings one.
 * 2. A rail that draws its default content already has it, and one that writes it said where.
 * Final: any other rail gets it after what it wrote.
 */
function inTheRail(tree: ReactElement[], part: ReactElement | undefined): ReactElement[] {
  if (part === undefined) return tree;
  const rail = tree.find((one) => one.type === Rail || one.type === Record.Rail);
  if (rail === undefined) return [<Rail key="rail">{part}</Rail>, ...tree];
  const inside = childrenOf(rail);
  const isThere = topOf(inside).some((one) => one.type === part.type);
  if ((rail.type === Rail && (inside ?? null) === null) || isThere) return tree;
  const withThePart = cloneElement(rail, undefined, inside, part);
  return tree.map((one) => (one === rail ? withThePart : one));
}
