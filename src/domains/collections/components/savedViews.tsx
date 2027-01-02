"use client";

import { newEntityId } from "@sincpro/client-framework";
import {
  type SavedView,
  type SavedViews,
  viewsFrom,
  withInitial,
  withView,
} from "@sincpro/client-framework/collections";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { useLatest } from "@sincpro/client-framework/screens";
import { frameworkCopy, Refused } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  useCursorOnOpen,
  windowTitle,
} from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { Button, Checkbox, Dialog, Field, type MenuGroup, TextInput } from "@sincpro/web-ui";
import { type ReactNode, useCallback, useEffect, useState } from "react";

/**
 * A person's views stored in this browser, under who they are: two people who share a computer
 * never see each other's.
 *
 *     <GlobalContext savedViews={useMemo(() => browserSavedViews({ owner: person.id }), [person.id])}>
 *
 * They do not follow the person to another computer: that is a store of the application's own.
 * A browser that stores nothing refuses the write, and the window that saves says so.
 */
export function browserSavedViews({ owner }: { owner: string }): SavedViews {
  const place = (list: string) => `sincpro/saved-views/${owner}/${list}`;
  return {
    read: async (list) => {
      try {
        return viewsFrom(JSON.parse(window.localStorage.getItem(place(list)) ?? "[]"));
      } catch {
        return [];
      }
    },
    write: async (list, views) =>
      window.localStorage.setItem(place(list), JSON.stringify(views)),
  };
}

const SAVE = "saved-views:save";
const MANAGE = "saved-views:manage";
const RETRY = "saved-views:retry";

type Opened = "save" | "manage" | null;

/**
 * The saved views of a list, as the search bar's favourites and the windows they open.
 *
 * `current` is the list as it stands and `apply` puts one back; `untouched` says that nobody
 * narrowed it yet — the initial view opens a list, it never writes over what a person did while
 * the views were being read.
 */
export function useSavedViews({
  list,
  current,
  apply,
  untouched,
}: {
  /** The list's name in the store; `undefined`: this list has none. */
  list: string | undefined;
  current: () => Omit<SavedView, "id" | "name">;
  apply: (view: SavedView) => void;
  untouched: () => boolean;
}): {
  favorites: readonly MenuGroup[] | undefined;
  select: (id: string) => void;
  windows: ReactNode;
} {
  const { savedViews: store } = useGlobalContext();
  const [views, setViews] = useState<readonly SavedView[]>([]);
  const [unread, setUnread] = useState(false);
  const [asked, setAsked] = useState(0);
  const [opened, setOpened] = useState<Opened>(null);
  const latest = useLatest({ apply, untouched });
  const offered = store !== undefined && list !== undefined;
  useEffect(() => {
    if (store === undefined || list === undefined) return;
    let left = false;
    store.read(list).then(
      (read) => {
        if (left) return;
        setViews(read);
        setUnread(false);
        const initial = read.find((one) => one.initial === true);
        if (initial !== undefined && latest.current.untouched())
          latest.current.apply(initial);
      },
      () => {
        if (!left) setUnread(true);
      },
    );
    return () => {
      left = true;
    };
  }, [store, list, asked, latest]);
  const write = useCallback(
    async (change: (stored: readonly SavedView[]) => readonly SavedView[]) => {
      if (store === undefined || list === undefined) return;
      // Over what is stored NOW, never what this screen read: the set is written whole, and
      // another tab may have saved one since. Unread, it fails and nothing is written.
      const next = change(await store.read(list));
      await store.write(list, next);
      setViews(next);
    },
    [store, list],
  );
  if (!offered) return { favorites: undefined, select: () => undefined, windows: null };
  const copy = frameworkCopy().list;
  return {
    // Unread is not «none»: saving over a set nobody could read would lose it.
    favorites: unread
      ? [{ options: [{ id: RETRY, label: copy.viewsUnread }] }]
      : [
          { options: views.map(({ id, name }) => ({ id, label: name })) },
          {
            options: [
              { id: SAVE, label: copy.saveView },
              ...(views.length === 0 ? [] : [{ id: MANAGE, label: copy.manageViews }]),
            ],
          },
        ].filter((group) => group.options.length > 0),
    select: (id) => {
      if (id === RETRY) setAsked((before) => before + 1);
      else if (id === SAVE) setOpened("save");
      else if (id === MANAGE) setOpened("manage");
      else {
        const view = views.find((one) => one.id === id);
        if (view !== undefined) apply(view);
      }
    },
    windows:
      opened === "save" ? (
        <SaveView
          views={views}
          onClose={() => setOpened(null)}
          onSave={(name, initial) =>
            write((stored) =>
              withView(stored, {
                ...current(),
                id: newEntityId(),
                name,
                ...(initial ? { initial } : {}),
              }),
            )
          }
        />
      ) : opened === "manage" ? (
        <ManageViews views={views} onClose={() => setOpened(null)} onWrite={write} />
      ) : null,
  };
}

/** Names the list as it stands. The name of one there already replaces it, and says so. */
function SaveView({
  views,
  onSave,
  onClose,
}: {
  views: readonly SavedView[];
  onSave: (name: string, initial: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const copy = frameworkCopy();
  const [name, setName] = useState("");
  const [initial, setInitial] = useState(false);
  const { busy, failure, run } = useWriting();
  const asked = useCursorOnOpen<HTMLFormElement>("name");
  const named = name.trim();
  const replaces = withView(views, { name: named } as SavedView).length === views.length;
  const save = () => {
    if (named !== "" && !busy)
      void run(() => onSave(named, initial)).then((ok) => ok && onClose());
  };
  return (
    <Dialog
      open
      title={windowTitle(copy.list.saveView)}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button size="sm" role="secondary" onClick={onClose}>
            {copy.command.cancel}
          </Button>
          <Button size="sm" role="primary" onClick={save} busy={busy} disabled={named === ""}>
            {named !== "" && replaces ? copy.list.replaceView : copy.list.storeView}
          </Button>
        </div>
      }
    >
      <form
        ref={asked}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field name="name" label={copy.list.viewName}>
          <TextInput value={name} onChange={setName} />
        </Field>
        <Checkbox checked={initial} onChange={setInitial} label={copy.list.viewInitial} />
        {failure === null ? null : <Refused error={failure} />}
      </form>
    </Dialog>
  );
}

/** The person's views of a list: which one opens it, and the ones that go. */
function ManageViews({
  views,
  onWrite,
  onClose,
}: {
  views: readonly SavedView[];
  onWrite: (change: (stored: readonly SavedView[]) => readonly SavedView[]) => Promise<void>;
  onClose: () => void;
}) {
  const copy = frameworkCopy().list;
  const { busy, failure, run } = useWriting();
  return (
    <Dialog open title={windowTitle(copy.manageViews)} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2">
          {views.map((view) => (
            <li key={view.id} aria-label={view.name} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-ink">{view.name}</span>
              <Checkbox
                checked={view.initial === true}
                disabled={busy}
                label={copy.viewInitial}
                onChange={(on) =>
                  void run(() =>
                    onWrite((stored) => withInitial(stored, on ? view.id : null)),
                  )
                }
              />
              <Button
                size="sm"
                role="ghost"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    onWrite((stored) => stored.filter((one) => one.id !== view.id)),
                  )
                }
              >
                {copy.removeView}
              </Button>
            </li>
          ))}
        </ul>
        {views.length === 0 ? <p className="text-meta text-muted">{copy.noViews}</p> : null}
        {failure === null ? null : <Refused error={failure} />}
      </div>
    </Dialog>
  );
}

/** One write at a time, and what it was refused with. */
function useWriting() {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const run = async (write: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setFailure(null);
    try {
      await write();
      return true;
    } catch (error) {
      setFailure(error);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, failure, run };
}
