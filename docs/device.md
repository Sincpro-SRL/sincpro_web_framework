# The browser as a device

A use case gives a person a file, tells them that a job ended, or reads what they chose on this
computer. It asks for each by a port of
[`@sincpro/client-framework`](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/device.md),
and here are the browser's: `browserDownloads`, `toastNotifier`, `browserPreferences` and
`browserNetwork`. The same use case runs on a phone over the phone's.

## The problem: the statement that only the web could give

«Prepare the month's statement» was written in the list's screen: it built the file, made a link,
pressed it, and showed a notice. The phone wrote it again, and its statement had other columns. When
it became a job of the night, there was no screen to press the link nor to show the notice, so it was
written a third time.

What belongs to the browser is four lines of it. The rest is the business's, and it was in the screen.

## The engineering concept

- **Ports and adapters** ([Cockburn](https://alistair.cockburn.us/hexagonal-architecture/)): the use
  case asks in its own words, and each platform answers with its own technology.
- **The platform's own pieces**: a download is a link with
  [`download`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLAnchorElement/download), what is
  remembered is [`localStorage`](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage), and the
  connection is [`navigator.onLine`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine),
  which says that there is a network and not that there is internet.

## How the industry solves it, and the alternatives

| Approach                           | How                                        | Trade-off                                                                 |
| ---------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| The browser's API in the component | `createObjectURL`, `localStorage`          | Nothing to learn; the use case lives in the screen, and runs nowhere else |
| A hook per capability              | `useLocalStorage`, `useNetwork`            | Short in a component; a job with no component cannot use it               |
| One runtime for every platform     | Capacitor's plugins                        | One API everywhere, and its shell with it                                 |
| Sincpro: an adapter per port       | The use case holds the port; this gives it | One more name to give where the application is put together               |

## How Sincpro does it, and why

- **The rule is the client's.** When there is internet, whose a preference is and in which order it is
  kept are decided there, once. Here is only what the browser does.
- **A notice told before anybody draws waits.** A bounded context starts before the first screen: what
  it tells meanwhile is drawn when `UserNotices` is.
- **Two notices of one `key` are one.** «Preparing…» becomes «Ready» in its place, and a step of
  something still going stays until the next.
- **A notice leads to an intent.** The use case says `"dues"`; which screen that is, the application
  says (`onIntent`).
- **The framework uses them too**: the export of a list is a download, and reading again by itself waits
  for the network.

## Executable example

The use case knows no browser. What it told before the application was drawn is there when it is:

```tsx runnable
import assert from "node:assert/strict";

import { BoundedContext, Command, servicesWith } from "@sincpro/client-framework";
import type { FileSharing, UserNotifier } from "@sincpro/client-framework/device";
import { memoryFileSharing } from "@sincpro/client-framework/testing";
import { toastNotifier } from "@sincpro/web-framework";

class CommandExportStatement extends Command<void> {
  constructor(readonly month: string) {
    super();
  }
}
type PaymentsDependencies = { notifier: UserNotifier; files: FileSharing };
const { Feature } = servicesWith<PaymentsDependencies>();
class ExportStatement extends Feature<CommandExportStatement, void> {
  async execute({ month }: CommandExportStatement) {
    const key = `statement:${month}`;
    this.notifier.notify({ key, title: "Preparing the statement", variant: "loading" });
    await this.files.share({
      name: `statement-${month}.csv`,
      type: "text/csv",
      content: "due;amount\ndue-1;60.00",
    });
    this.notifier.notify({ key, title: "Statement ready", variant: "success" });
  }
}

// infrastructure/ — in the browser, `files` is browserDownloads(); here, a device in memory
const notifier = toastNotifier();
const files = memoryFileSharing();
const paymentsBoundedContext = new BoundedContext<PaymentsDependencies>("payments")
  .addDependency("notifier", notifier)
  .addDependency("files", files);
paymentsBoundedContext.feature(CommandExportStatement, ExportStatement);

await paymentsBoundedContext.execute(new CommandExportStatement("2026-12"));
assert.equal(files.shared[0]?.name, "statement-2026-12.csv");

// What <UserNotices notifier={notifier} /> does when the application is drawn
const drawn: string[] = [];
notifier.watch(({ title }) => drawn.push(title));
assert.deepEqual(drawn, ["Preparing the statement", "Statement ready"]);
```

Story `140 · El navegador como dispositivo` runs the whole of it in Chrome: the file, the notice, the
preference of each person and a server that does not answer.

## Reference

| Piece                             | Port of the client | What the browser does                                                              |
| --------------------------------- | ------------------ | ---------------------------------------------------------------------------------- |
| `browserDownloads()`              | `FileSharing`      | Downloads the file, with its name                                                  |
| `toastNotifier()`                 | `UserNotifier`     | Tells `UserNotices`; until it is drawn, keeps what it is told                      |
| `<UserNotices notifier onIntent>` | —                  | Draws them in the stack of notices around: `UserWorkspace`'s, or a `ToastProvider` |
| `browserPreferences()`            | `PreferenceStore`  | Keeps them in `localStorage`, under whose they are; one it cannot read is left out |
| `browserNetwork()`                | `Network`          | `navigator.onLine`, and its `online` and `offline`                                 |

Where the application is put together:

```tsx
export const connectivity = new Connectivity(browserNetwork(), {
  serverAnswers: async () => (await fetch("/health", { cache: "no-store" })).ok,
});
export const preferences = new Preferences(browserPreferences());
export const notifier = toastNotifier();

<UserWorkspace
  modules={modules}
  workspace={workspace}
  bar={
    <UserNotices notifier={notifier} onIntent={(intent) => workspace.push(LEADS[intent])} />
  }
/>;
```

A component follows a value with React's own hook:

```tsx
const online = useSyncExternalStore(connectivity.watch, () => connectivity.online);
```

## What it does not do

- **A toast offers one action**: of a notice's `actions`, the first.
- **It does not hear another tab.** A preference changed there is read when the person is loaded again.
- **It keeps nothing for another computer.** What a person expects to find there is data, and goes to the
  server.
- **Printing, the camera, the location and a local database are not here**: each platform has its own.
