"use client";

import { reportError } from "@sincpro/client-framework/observability";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/infrastructure/copy";
import { Button, Failed, Skeleton } from "@sincpro/web-ui";
import { Component, type ReactNode, Suspense } from "react";

/**
 * What an `<Isolated>` piece takes: its name, for whoever hears it broke, and what is drawn in
 * its place.
 */
export type IsolatedProps = {
  /** The piece's name, for the report (`piece billing.dues`) and for whoever is told about it. */
  id: string;
  /** What is drawn in its place when it breaks. Without it, a notice with «try again». */
  fallback?: ReactNode;
  children?: ReactNode;
};

/**
 * A piece somebody else wrote, drawn so that only it can break.
 *
 * Context: a workspace isolates each view, and that was enough while one author wrote the whole
 * view. With pieces of several bounded contexts, one that throws took the record, what was typed
 * in it and everybody else's pieces with it. Here it says so in its own place, is reported once
 * (`reportError`), and the rest goes on. Its code may come when it is first drawn
 * (`React.lazy`): it waits here, not the whole view.
 */
export function Isolated({ id, fallback, children }: IsolatedProps) {
  return (
    <Boundary id={id} fallback={fallback}>
      <Suspense
        fallback={
          fallback === undefined ? (
            <Skeleton rows={2} label={frameworkCopy().record.loading} />
          ) : (
            fallback
          )
        }
      >
        {children}
      </Suspense>
    </Boundary>
  );
}

class Boundary extends Component<IsolatedProps, { broken: boolean }> {
  override state = { broken: false };

  static getDerivedStateFromError() {
    return { broken: true };
  }

  override componentDidCatch(error: unknown) {
    reportError(error, `piece ${this.props.id}`);
  }

  override render() {
    const { id, fallback, children } = this.props;
    if (!this.state.broken) return children;
    if (fallback !== undefined) return fallback;
    const copy = frameworkCopy();
    return (
      <Failed
        heading={copy.piece.broke}
        sentence={copy.piece.sentence}
        detail={id}
        action={
          <Button size="sm" role="secondary" onClick={() => this.setState({ broken: false })}>
            {copy.failure.retry}
          </Button>
        }
      />
    );
  }
}
