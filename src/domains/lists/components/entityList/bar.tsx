"use client";

import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  type NoProps,
  resolveParts,
} from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { AutoReloadControl } from "@sincpro/web-framework/domains/lists/components/AutoReloadControl";
import { listPart } from "@sincpro/web-framework/domains/lists/components/entityList/state";
import { EntitySearchBar } from "@sincpro/web-framework/domains/lists/components/EntitySearchBar";
import { Button, List, SearchField } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** Where the list stands in the workspace: the crumbs that lead back. */
export const Crumbs = listPart<NoProps>("Crumbs", (_props, { bar }) =>
  bar.trail === undefined || bar.trail.length === 0 ? null : (
    <List.Crumbs crumbs={bar.trail} />
  ),
);

/** Its name and what it is for. Not inside a record: there the field's label says it. */
export const Identity = listPart<NoProps>("Identity", (_props, { bar, embedded }) =>
  embedded ? null : <List.Identity title={bar.title} description={bar.description} />,
);

/** The search: the full bar with the criteria builder, or one box over the search template. */
export const Search = listPart<NoProps>("Search", (_props, { bar, listing, meta }) => {
  if (bar.search === "bar")
    return (
      <List.Search>
        <EntitySearchBar
          listing={listing}
          filters={bar.filters}
          groups={bar.groups}
          groupable={bar.groupable}
          facets={bar.facets}
          seed={bar.asked === "" ? undefined : bar.asked}
          recentKey={bar.recent}
          saved={bar.saved}
        />
      </List.Search>
    );
  if (bar.search !== "box" || meta?.search == null) return null;
  const copy = frameworkCopy().list;
  // The box's text is a draft until Enter: typing asks the server nothing.
  return (
    <List.Search>
      <SearchField
        value={bar.draft}
        onChange={(next) => {
          bar.setDraft(next);
          // Emptied (or cleared with ×): the whole set again, at once.
          if (next === "" && listing.text !== "") listing.search("", { now: true });
        }}
        onSubmit={(text) => listing.search(text, { now: true })}
        placeholder={copy.search}
        aria-label={copy.search}
      />
    </List.Search>
  );
});

/** What the list starts — «Nuevo» and the screen's — floating in the dock as data, or in the
 *  bar when drawn by hand; and what is done to the chosen rows. The `<Action>`s written inside
 *  it start from the bar too, with nothing as their subject:
 *
 *      <EntityList.Actions>
 *        <Action id="importar" label="Importar…" icon={Upload}><Importar /></Action>
 *      </EntityList.Actions>
 */
export const Actions = listPart<{ children?: ReactNode }>("Actions", (_props, { bar }) => [
  bar.drawn === null ? null : (
    <List.Actions key="actions">
      {bar.drawn}
      {bar.creating === undefined ? null : (
        <Button role="primary" size="sm" onClick={bar.creating}>
          {frameworkCopy().record.create}
        </Button>
      )}
    </List.Actions>
  ),
  bar.startDock.length === 0 && bar.chosenDock.length === 0 ? null : (
    <List.Dock
      key="dock"
      actions={bar.startDock.length === 0 ? undefined : bar.startDock}
      selection={bar.chosenDock.length === 0 ? undefined : bar.chosenDock}
    />
  ),
]);

/** The way through the set: the pager, «more», the groups counted. Written only when it says
 *  something — web-ui draws an embedded list's bar for any slot written, an empty one too. */
export const Pager = listPart<NoProps>("Pager", (_props, { bar }) =>
  bar.paging === null && bar.autoReload === undefined ? null : (
    <List.Pagination>
      {bar.autoReload === undefined ? (
        bar.paging
      ) : (
        <span className="flex items-center gap-3">
          <AutoReloadControl
            options={bar.autoReload}
            state={bar.reloading}
            busy={bar.refreshing}
          />
          {bar.paging}
        </span>
      )}
    </List.Pagination>
  ),
);

/** The bar over the set. Empty, it draws crumbs, name, search, actions and the pager. */
export const Bar = listPart<{ children?: ReactNode }>("Bar", ({ children }, state) => (
  <List.Bar>
    {resolveParts(
      children ?? [
        <Crumbs key="crumbs" />,
        <Identity key="identity" />,
        <Search key="search" />,
        <Actions key="actions" />,
        <Pager key="pager" />,
      ],
      state,
    )}
  </List.Bar>
));
