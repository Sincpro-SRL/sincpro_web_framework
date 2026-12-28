import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import type { StagesProps } from "@sincpro/web-framework/web/list/stages";
import { partsIn, topOf, writtenIn } from "@sincpro/web-framework/web/parts";
import { Added } from "@sincpro/web-framework/web/workspace/recordScreen/added";
import { Aggregate } from "@sincpro/web-framework/web/workspace/recordScreen/Aggregate";
import { Fields, Sections } from "@sincpro/web-framework/web/workspace/recordScreen/fields";
import {
  Advice,
  Notice,
  Notices,
} from "@sincpro/web-framework/web/workspace/recordScreen/notices";
import { Pages } from "@sincpro/web-framework/web/workspace/recordScreen/pages";
import { Paper } from "@sincpro/web-framework/web/workspace/recordScreen/paper";
import { Problems } from "@sincpro/web-framework/web/workspace/recordScreen/problems";
import {
  Actions,
  Activity,
  Audit,
  Rail,
} from "@sincpro/web-framework/web/workspace/recordScreen/rail";
import { Related } from "@sincpro/web-framework/web/workspace/recordScreen/Related";
import { NextStage, Stages } from "@sincpro/web-framework/web/workspace/recordScreen/stages";
import { Summary } from "@sincpro/web-framework/web/workspace/recordScreen/Summary";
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
  one.type === Notice || one.type === Stages || addsActions(one);

/**
 * Reads what a screen wrote.
 *
 * 1. Nothing, or only what adds to it — actions, notices, the way it goes —: the default screen.
 *    Nothing too when its only part is under a condition that does not hold: never a blank record.
 * 2. Anything else is the whole tree, less what its root takes to where it is drawn: the actions
 *    and the way, written at the top, go in the rail.
 * Final: a paper that draws its default content opens with what the next stage asks for; one
 * written by hand asks only where it writes `NextStage` — else its form keeps those fields.
 */
export function readRecordScreen(children: ReactNode): WrittenScreen {
  const top = topOf(children);
  const isDefault = top.every(contributes);
  const way = top.find((one) => one.type === Stages) as ReactElement<StagesProps> | undefined;
  const staged = way?.props;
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
      withItsWay(
        top.filter((one) => !addsActions(one) && one.type !== Stages),
        way,
      )
    ),
    staged,
    asked: (hasDefaultPaper ? staged : undefined) ?? nextStage,
    drawsAdded: hasDefaultPaper || partsIn(children, Added as never).length > 0,
    actions: writtenIn(children, Actions, [Aggregate, Summary, Related]),
  };
}

/**
 * A tree written by hand with its way (`Stages`) at the top: the bar goes in the rail, the only
 * place web-ui looks for it.
 *
 * 1. No rail written: the bar brings one.
 * 2. A rail that draws its default content already has it, and one that writes `Stages` said where.
 * Final: any other rail gets it after what it wrote.
 */
function withItsWay(tree: ReactElement[], way: ReactElement | undefined): ReactElement[] {
  if (way === undefined) return tree;
  const rail = tree.find((one) => one.type === Rail || one.type === Record.Rail);
  if (rail === undefined) return [<Rail key="way">{way}</Rail>, ...tree];
  const inside = childrenOf(rail);
  if ((rail.type === Rail && inside === undefined) || partsIn(inside, Stages).length > 0)
    return tree;
  const withTheBar = cloneElement(rail, undefined, inside, way);
  return tree.map((one) => (one === rail ? withTheBar : one));
}
