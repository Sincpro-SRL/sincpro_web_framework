# AGENTS.md — working in this repository

Two packages, released together with one version. Each has its own rules: read the ones of the package
you change.

| Package                                                            | What goes in it                                                                                           |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| [`packages/client-framework`](packages/client-framework/AGENTS.md) | What runs on every platform: use cases, bounded contexts, the typed client of a service. No React, no DOM |
| [`packages/web-framework`](packages/web-framework/AGENTS.md)       | What the web draws and holds over it: lists, records, modules, a workspace                                |

- **What both need goes down**, to `client-framework`, and the web uses it in the same pull request: it
  reads the client's source, so nothing is published in between.
- **The client knows nothing of the web** (`make doctor`).
- `make <target>` runs in every package; `make -C packages/<one> <target>`, in one.
- Versions are the release pipeline's: never by hand.
