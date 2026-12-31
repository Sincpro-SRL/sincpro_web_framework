# Sincpro frontend

The client of a [sincpro_framework](https://github.com/Sincpro-SRL/sincpro_framework) service, and its
screens on the web. Two packages, released together with the same version:

| Package                                                  | What it is                                                                                   | Needs                 |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------- |
| [`@sincpro/client-framework`](packages/client-framework) | Use cases, bounded contexts and the typed client of a service: a browser, a phone, a console | nothing of a platform |
| [`@sincpro/web-framework`](packages/web-framework)       | Lists, records, modules and a workspace on the web, over it                                  | React, web-ui         |

[The levels](packages/client-framework/docs/levels.md), from a contract to a product, say what each one
adds and what may know what.

## Work on it

```bash
make init            # once
make dev             # the web's use cases, on http://localhost:6008
make test            # both packages
make verify-format   # what CI checks
```

One package: `make -C packages/web-framework test`. The web reads the client's **source** — its types, its
tests and Storybook —, so what changes in one is seen in the other with nothing built nor published.
