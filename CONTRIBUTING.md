# Contributing

## Getting set up

```bash
make init
make test
```

Node 26 (`nvm use`). `make test` runs both packages: their logic in Node, and every Storybook story of
the web, with its `play`, in the Chrome you have installed. One package: `make -C packages/<one> test`.

## Before you open a pull request

```bash
make verify-format
make typecheck
make test
```

`make verify-format` formats, lints and runs `doctor`, then fails if any of
that left the tree dirty — the same check CI runs.

## What a good change looks like

- **A test that would fail without it.**
- **Read [`AGENTS.md`](AGENTS.md) and the package's own first.** They say where things go and what the
  build enforces.
- **A reason in the code.** Exported symbols carry a JSDoc block saying why the thing is the
  way it is; a comment that repeats the signature is noise.
- **Self-imports, not relative ones.** Source inside a package imports itself by its name
  (`@sincpro/web-framework/...`), without the `.ts`/`.tsx` extension — `make doctor` catches both.
- **The client is platform-neutral.** No React, no DOM, no Node outside its generator.

## Versions

Versions are set by the release pipeline, never by hand in a pull request: one for both packages. A
breaking change says so in its title (`major(#123)!:`).
