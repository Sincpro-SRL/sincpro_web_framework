# Live screens: someone else wrote it, and the screen reads it again

A screen shows a snapshot it read over REST: a record's conversation, an interaction's state, a
list. When someone else changes it — another person, another device, a webhook — sincpro_framework
tells a **notice**: a topic and where it stands now, never the data. The screen reads again,
through the same operation, as the same person. This page is what a screen gets, where it comes
from, and what is not live.

## Turning it on: one prop

```tsx
import { noticeHub, serverSentNotices } from "@sincpro/client-framework/server";

const notices = useMemo(
  () =>
    typeof EventSource === "undefined" // the server renders no line
      ? undefined
      : noticeHub(serverSentNotices({ url: "/api/changes", EventSource })),
  [],
);

<GlobalContext operations={operations} notices={notices}>
  …
</GlobalContext>;
```

`UserWorkspace` takes it too, as everything the provider does.

One hub per zone: every topic of every screen under it travels on one line (`GET /api/changes`,
the backend's `changes_path`). The browser sends its cookies with it, so a session kept in a
cookie streams the same way it calls. A line the server refused — a session that ended — is
opened again after a few seconds, longer each time. Call `notices.reconnect()` right after
renewing the session to reopen it at once.

## What is live

| On screen                                                              | Its topic comes from                                | When told                                                | What is read again                                       |
| ---------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------- |
| A record's conversation (`useConversation`, `useConversationActivity`) | the timeline's page (`live.topic`, `live.position`) | each message posted, edited, deleted, pinned, reacted to | the newest page, kept over the older pages already shown |
| An interaction (`useInteraction`)                                      | its envelope (`topic`, `version`)                   | each version stored, by any device or the server         | `read`                                                   |

Nothing else is live. A list, a record or a count reads again after a write this process made
(the change feed, `useWrites`), when the context changes (another company), or when the screen
asks for it. It does not read again on someone else's write, unless the
screen reads itself every so often (below).

## Reading again every so often

A cash desk, a reception or a board on the wall looks at what others change, and no notice tells
it. One prop, the same on the three, draws a reload button and beside it how often to do it alone:

```tsx
<CollectionList collection={collection} autoReload />                     {/* off until chosen */}
<RecordScreen entity={invoiceEntity} autoReload={{ seconds: 30 }} />       {/* starts on */}
<Dashboard title="Sales" autoReload={{ seconds: 60, choices: [] }}>…</Dashboard> {/* fixed */}
```

- **It is the screen's choice**: without the prop nothing is drawn. `autoReload` draws it switched
  off, and `autoReload={{ choices: [] }}` draws the button alone, with no interval to choose.
- **What it reads**: everything drawn inside — the record, its related lists, its history, the
  application's own readings (`useCollection`, `useRecord`, `useCount`…) —, without naming it.
- **Never from the cache**: it says on the process's change feed that those entities may have
  changed, which is how a write makes the screens read again. Filter, page, open groups and what
  is chosen stay.
- **It waits** while a record has something typed and not saved (the button says so), while nobody
  looks at the tab and without a network; what was due is read when someone is back.
- **The interval is the screen's**: it is not remembered between visits.
- **`onReturn` needs no interval**: `autoReload={{ onReturn: true }}` asks nothing while the person
  works and reads once when they come back to the tab, or to a network, after five seconds away or
  more. It goes with an interval too. A glance at another tab reads nothing.

A screen of its own uses the hook, with the button it wants:

```tsx
const reloading = useAutoReload({ seconds: 30 }, { paused: dirty });

<ReadingsBoundary readings={reloading.readings}>
  <AutoReloadControl options={{ seconds: 30 }} state={reloading} unsaved={dirty} />
  <Orders />
</ReadingsBoundary>;
```

Around a whole application, the same hook reads whatever is on screen — inside the
`GlobalContext`, without naming a single entity:

```tsx
function ReadOnReturn({ children }: { children: ReactNode }) {
  const reloading = useAutoReload({ onReturn: true });
  return <ReadingsBoundary readings={reloading.readings}>{children}</ReadingsBoundary>;
}
```

A query of the application's own (`useServiceQuery`) is read again when it says what it `follows`:
without it, nothing tells which entities it is about.

In a rail written by hand the control is `<RecordScreen.Reload />`. Each interval is a request per
reading on screen and per person: thirty seconds for a wall, never one for a hundred people.
Story 114.

## The trace of a message, from one screen to another

1. A colegiado sends «Ya pagué». The message is drawn at once (`pending`), and `post_message`
   travels.
2. The backend saves it and, once committed, tells
   `conversation:<context>.<Entity>:<id>` with a new position.
3. The staff's screen has the record open. Its conversation's page named that topic, so the hub
   is listening to it, and the notice arrives.
4. The position is not the one the page was read at, so `useConversation` reads the newest page,
   as the staff. «Ya pagué» appears. A note the colegiado may not read never reaches them: the
   notice carries no data, and their read leaves the note out.

## The trace of an interaction, two people at once

1. Ana and Luis open the dues assistant. `start({ id: "generar-cuotas" })` opens it for the
   first and joins it for the second: it is the same id in the same company.
2. Ana answers: `asistente.responder({ respuestas })`, with the version she read.
3. The backend stores a new version and tells the topic. Luis's screen holds the older version,
   so it calls `read` and shows Ana's answer.
4. If Luis answered on the older version, he gets 409. The hook reads again and his screen shows
   what won (`error` says it).
5. The beat goes on only for presence: who is here, and what each one is doing (`activity`).
