# One frontend model on Web and Mobile

The model in MVC or MVVM is described by Client's `Entity<Row>`. Its source can be a Python
backend, a Mobile application service or another API. Each adapter maps the source into the
same row shape. A record is one instance. An ORM aggregate can stay entirely inside its backend.

Web components that ask for data take `Records<Row>`, the model composed with the operations
available in that context. The prop remains `entity`. Application services execute those operations.
The session manages loading, selection, editing and conflicts. Components only render that state.

## Migration

1. Regenerate contracts with the Client version that supports separate models and records.
   The plural export used in screen props keeps its name.
2. For hand-written declarations, move the model and metadata to `entity<Row>()`, then pass
   that declaration and the operations to `records()`. Put draft support in its third argument.
3. Use `Entity` for metadata alone and `Records` where operations or workspace links are used.
   A list requires a search. A detail view may use just a lookup.
4. Verify against a released Client package before merging this migration.

## Destructive actions

A built-in preview requires `dryRunnable: true` on the operation. The generated client reads
this from the contract. For hand-written actions, declare it only when the handler honors
`dry_run` without writing. A custom `rehearse` callback can use a dedicated read instead.
A failed preview must leave the command unsent.
