import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

/**
 * The parts of a screen piece: how `RecordScreen.*` and `EntityList.*` reach web-ui's slots.
 *
 * Context: web-ui's archetypes (`Record`, `List`) read their slots as DATA, by a mark on the
 * element (`__slot`), and a slot wrapped in a component of ours is never found. So a part that
 * becomes a slot draws nothing itself: it is a mark with a `resolve` function, and the root of
 * the piece replaces it by web-ui's slot — filled from the root's state — before handing the tree
 * to web-ui. Everything that is not a part passes as it was written: web-ui's own slots, and the
 * application's components, which draw themselves and read the root by its hook.
 *
 *     const Pager = part<NoProps, ListState>("EntityList.Pager", (_props, state) =>
 *       state.paging === null ? null : <List.Pagination>{state.paging}</List.Pagination>);
 *
 *     <List …>{resolveParts(children, state)}</List>
 */

const RESOLVE = Symbol("part");

/** A part that takes nothing: what it draws is its root's. */
export type NoProps = { children?: never };

/** A part of a screen piece, resolved by its root against the root's state. Drawn by React
 *  itself — never resolved — it throws. */
export type Part<Props, State> = ((props: Props) => null) & {
  [RESOLVE]: (props: Props, state: State) => ReactNode;
  /** What kind of part it is, when the root must know before resolving (a list's faces). */
  kind?: string;
  displayName: string;
};

/** Marks a part: `name` is how it reads in React's tools, `resolve` what it becomes. */
export function part<Props, State>(
  name: string,
  resolve: (props: Props, state: State) => ReactNode,
  kind?: string,
): Part<Props, State> {
  // Drawn by React means no root resolved it: written outside its root, or inside a component
  // of the application's that hides it from the root. web-ui would never find it either, so it
  // says so — an anchor that does not exist is an error, never a silent gap (MANIFESTO).
  const drawn = (_props: Props): null => {
    throw new Error(
      `${name} is drawn by its root: write it inside one — directly, or inside one of its parts.`,
    );
  };
  return Object.assign(drawn, { [RESOLVE]: resolve, displayName: name, kind });
}

function partOf<State>(node: ReactElement): Part<unknown, State> | undefined {
  const type = node.type as Partial<Part<unknown, State>> | string;
  return typeof type === "string" || type[RESOLVE] === undefined
    ? undefined
    : (type as Part<unknown, State>);
}

/** The kinds of the parts written at the top of a tree, fragments opened, in order. */
export function kindsIn(children: ReactNode): string[] {
  const kinds: string[] = [];
  Children.toArray(children).forEach((child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) {
      kinds.push(...kindsIn((child.props as { children?: ReactNode }).children));
      return;
    }
    const kind = partOf(child)?.kind;
    if (kind !== undefined) kinds.push(kind);
  });
  return kinds;
}

/** What came out of one node, each keyed under it: two of them never collide. */
const under = (node: ReactElement, nodes: readonly ReactNode[]): ReactNode[] =>
  nodes.map((one) =>
    isValidElement(one) ? cloneElement(one, { key: `${node.key}${one.key}` }) : one,
  );

/**
 * The tree as web-ui reads it: each part replaced by what it resolves to, and the children of
 * any web-ui slot that carries a tree (`Record.Paper`, `List.Bar`) resolved in turn. Fragments
 * are opened, so two parts under one condition are still found.
 */
export function resolveParts<State>(children: ReactNode, state: State): ReactNode[] {
  const out: ReactNode[] = [];
  Children.toArray(children).forEach((child) => {
    if (!isValidElement(child)) {
      out.push(child);
      return;
    }
    if (child.type === Fragment) {
      const inside = (child.props as { children?: ReactNode }).children;
      out.push(...under(child, resolveParts(inside, state)));
      return;
    }
    const found = partOf<State>(child);
    if (found !== undefined) {
      out.push(...under(child, Children.toArray(found[RESOLVE](child.props, state))));
      return;
    }
    const slotted = (child.type as { __slot?: string }).__slot !== undefined;
    const inner = (child.props as { children?: ReactNode }).children;
    // A slot whose child is a render function (`List.Present`) has no tree to resolve.
    out.push(
      slotted && inner !== undefined && typeof inner !== "function"
        ? cloneElement(child, undefined, ...resolveParts(inner, state))
        : child,
    );
  });
  return out;
}

/** What a resolved tree really holds: nothing that draws nothing. */
export function written(nodes: readonly ReactNode[]): ReactNode[] {
  return nodes.filter((node) => node !== null && node !== undefined && node !== false);
}

/**
 * Every element of one part written in a tree — at its top, under a fragment, inside another
 * part or a web-ui slot —, in the order written. How a root collects what its tree CONTRIBUTES
 * (the actions written in `EntityList.RowActions`, a column's cell) before it resolves the tree.
 * Nothing is collected inside an element of one of `apart`: what it holds is its own.
 */
export function partsIn<Props>(
  children: ReactNode,
  target: Part<Props, never>,
  apart: readonly unknown[] = [],
): Props[] {
  const found: Props[] = [];
  Children.toArray(children).forEach((child) => {
    if (!isValidElement(child) || apart.includes(child.type)) return;
    const props = child.props as { children?: ReactNode };
    if (child.type === target) {
      found.push(child.props as Props);
      return;
    }
    const inner = props.children;
    if (inner !== undefined && typeof inner !== "function")
      found.push(...partsIn(inner, target, apart));
  });
  return found;
}

/** What every element of one part holds — the actions written in `RecordScreen.Actions` —, each
 *  element's apart; `null` when none is written. */
export function writtenIn<Props extends { children?: ReactNode }>(
  children: ReactNode,
  target: Part<Props, never>,
  apart?: readonly unknown[],
): ReactNode {
  const found = partsIn(children, target, apart);
  return found.length === 0
    ? null
    : found.map((one, index) => <Fragment key={index}>{one.children}</Fragment>);
}

/** The elements at the top of a tree, fragments opened. */
export function topOf(children: ReactNode): ReactElement[] {
  const top: ReactElement[] = [];
  Children.toArray(children).forEach((child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment)
      top.push(...topOf((child.props as { children?: ReactNode }).children));
    else top.push(child);
  });
  return top;
}
