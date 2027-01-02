import {
  Actions,
  Bar,
} from "@sincpro/web-framework/domains/collections/components/collectionList/bar";
import {
  Column,
  Metrics,
  RowActions,
  SelectionActions,
} from "@sincpro/web-framework/domains/collections/components/collectionList/contributions";
import {
  Calendar,
  Compare,
  FACES,
  Faces,
  Gantt,
  MapFace,
  Plan,
  Queue,
  Review,
  Rows,
  Timeline,
} from "@sincpro/web-framework/domains/collections/components/collectionList/faces";
import {
  Metric,
  Stages,
} from "@sincpro/web-framework/domains/collections/components/collectionList/figures";
import { Notices } from "@sincpro/web-framework/domains/collections/components/collectionList/notices";
import {
  askedOf,
  type CollectionListProps,
} from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { CONTRIBUTION } from "@sincpro/web-framework/domains/collections/components/collectionList/state";
import type { ListContributions } from "@sincpro/web-framework/domains/collections/components/collectionList/useCollectionList";
import { partsIn, writtenIn } from "@sincpro/web-framework/domains/common/entrypoints";
import { kindsIn, topOf } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { List, slotOf } from "@sincpro/web-ui";
import { Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

/** What a list's tree says to its root, read once, before anything of it is drawn. */
export type WrittenList<T extends object> = {
  /** The faces it writes, when it is the whole list; the ones offered are these. */
  views: readonly string[] | undefined;
  /** The cells its columns draw (`CollectionList.Column`). */
  cells: ListContributions<T>["cells"];
  /** The `<Action>`s it writes, by where they act from. */
  actions: { screen: ReactNode; rows: ReactNode; selection: ReactNode };
  /** The tree to draw, its parts not resolved yet: the one written, or the default with `views`. */
  treeOf: (views: readonly string[]) => ReactNode;
};

const childrenOf = (one: ReactElement) => (one.props as { children?: ReactNode }).children;

/** What is drawn among the list's figures, written in `Metrics` or alone. */
const isFigure = ({ type }: ReactElement) => type === Metric || type === Stages;

/** What adds to the default list instead of taking its place. */
const contributes = (one: ReactElement) =>
  (one.type as { kind?: string }).kind === CONTRIBUTION ||
  isFigure(one) ||
  (one.type === Actions && childrenOf(one) !== undefined);

/**
 * Reads what a list wrote.
 *
 * 1. Nothing, or only what adds to it — actions, figures, columns —: the default list, with every
 *    face it offers. Nothing too when its only part is under a condition that does not hold: an
 *    `CollectionList.RowActions` some people do not get never takes the bar from them.
 * 2. Anything else is the whole tree, and the faces offered are the ones written.
 * Final: a rows face is always there, asked for or not. web-ui draws a NARROW list — a window, a
 * side panel, a phone — as rows whatever was asked, and one with no rows face draws nothing there.
 */
export function readCollectionList<T extends object>(children: ReactNode): WrittenList<T> {
  const top = topOf(children);
  const isDefault = top.every(contributes);
  const views = isDefault ? [] : kindsIn(children).filter((kind) => kind !== CONTRIBUTION);
  const columns = partsIn(children, Column);
  return {
    views: views.length === 0 ? undefined : views,
    cells:
      columns.length === 0
        ? undefined
        : Object.fromEntries(
            columns.map(({ name, cell: Cell }) => [
              name,
              (row: T) => <Cell row={row as never} />,
            ]),
          ),
    actions: {
      screen: writtenIn(children, Actions),
      rows: writtenIn(children, RowActions),
      selection: writtenIn(children, SelectionActions),
    },
    treeOf: (offered) =>
      isDefault ? (
        <>
          <Bar />
          {FACES.flatMap(([view, Face]) =>
            view === "rows" || offered.includes(view) ? [<Face key={view} />] : [],
          )}
          <Faces />
          <Notices />
          {figuresOf(top)}
        </>
      ) : (
        <>
          {children}
          {views.includes("rows") ? null : <Rows />}
        </>
      ),
  };
}

/** What web-ui's list has by name around its set: any other name in it is a face. */
const AROUND = new Set<string | undefined>([undefined, "bar", "filters", "metrics"]);

/**
 * The tree, its parts resolved, with each block of one's own where it was written: before the first
 * face, over the rows; after it, under them.
 *
 * Context: web-ui's list draws under the set whatever it has no name for, so a summary written
 * between the bar and the table came out at the foot. What it draws over the rows is one region
 * (`List.Metrics`): it is handed all that goes there, the figures among it, in the order written.
 */
export function whereWritten(nodes: readonly ReactNode[]): ReactNode[] {
  const face = nodes.findIndex((node) => !AROUND.has(slotOf(node)));
  const isOwn = (node: ReactNode, at: number) => at < face && slotOf(node) === undefined;
  if (!nodes.some(isOwn)) return [...nodes];
  const isOver = (node: ReactNode, at: number) =>
    isOwn(node, at) || slotOf(node) === "metrics";
  return [
    ...nodes.filter((node, at) => !isOver(node, at)),
    <List.Metrics key="over">
      <div className="flex min-w-0 flex-col gap-2">
        {nodes.filter(isOver).map((node, at) => (
          <Fragment key={isValidElement(node) ? node.key : at}>
            {slotOf(node) === "metrics" ? childrenOf(node as ReactElement) : node}
          </Fragment>
        ))}
      </div>
    </List.Metrics>,
  ];
}

/** The faces a list's tree writes, when it is the whole list: then the ones offered are these. */
export function writtenFacesOf(children: ReactNode): readonly string[] | undefined {
  return readCollectionList(children).views;
}

/** A figure written alone goes where the figures do, with the others when there are. */
function figuresOf(top: readonly ReactElement[]): ReactNode {
  const rows = top.filter((one) => one.type === Metrics);
  if (!top.some(isFigure)) return rows;
  return (
    <Metrics>
      {top.map((one) =>
        one.type === Metrics ? childrenOf(one) : isFigure(one) ? one : null,
      )}
    </Metrics>
  );
}

/**
 * What a list is asked, with what each of its faces says of itself over it: the queue written as
 * `<CollectionList.Queue category="state" />` is the one asked with `queue={{ category: "state" }}`,
 * and the part wins where both speak.
 */
export function askedByFaces<T extends object, Commands>(
  props: CollectionListProps<T, Commands>,
  children: ReactNode,
): CollectionListProps<T, Commands> {
  return {
    ...props,
    queue: askedWith(props.queue, partsIn(children, Queue)[0]),
    compare: askedWith(props.compare, partsIn(children, Compare)[0]),
    review: askedWith(props.review, partsIn(children, Review)[0]),
    calendar: askedWith(props.calendar, partsIn(children, Calendar)[0], ["start"]),
    gantt: askedWith(props.gantt, partsIn(children, Gantt)[0], ["start", "end"]),
    timeline: askedWith(props.timeline, partsIn(children, Timeline)[0], ["start", "row"]),
    map: askedWith(props.map, partsIn(children, MapFace)[0]),
    plan: askedWith(props.plan, partsIn(children, Plan)[0], ["image", "label"]),
  };
}

/** What the root asked of a face, with what its part says over it. A face cannot be drawn without
 *  what it `needs`: until both together say it, it is what the root asked. */
function askedWith<Asked extends true | object | undefined>(
  asked: Asked,
  written: object | undefined,
  needs: readonly (keyof Exclude<Asked, true | undefined> & string)[] = [],
): Asked {
  if (written === undefined) return asked;
  const said = Object.entries(written).filter(
    ([name, value]) => name !== "children" && value !== undefined,
  );
  const both: Readonly<Record<string, unknown>> = {
    ...askedOf<object>(asked),
    ...Object.fromEntries(said),
  };
  return needs.every((name) => both[name] !== undefined) ? (both as Asked) : asked;
}
