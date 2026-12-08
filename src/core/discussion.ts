import {
  type Entity,
  type EntityOperations,
  type Operation,
  type OperationTransport,
  targeted,
  type Transport,
} from "@sincpro/client-framework";
import { type AnyRecord, type Criteria, pageFrom, resumingFrom } from "@sincpro/criteria";
import type {
  ConversationMessage,
  ConversationSource,
} from "@sincpro/web-framework/core/conversation";
import { sendFile, type Uploads } from "@sincpro/web-framework/core/files";

/**
 * A RECORD'S DISCUSSION — the conversation sincpro_framework publishes on its entity.
 *
 * Context: sincpro_framework ≥ 3.47 holds a record's conversation itself (`EntityDiscussion`):
 * three operations of the record, each with its role in the contract — `timeline` (its facts and
 * comments, newest first, a page at a time), `post_comment` and `amend_comment` (an edit, a
 * deletion and its undo, a pin, a reaction). A generated entity carries them like `events`
 * (@sincpro/client-framework ≥ 3.8). Before, every application wrote its own
 * `ConversationSource` over its own routes; now the source is read off the entity, and an
 * application only says who the viewer is and whether they write notes.
 *
 *     const source = discussionSource(operations, orders, { viewer: "ana", notes: true });
 *     source?.read("0192…", {}, { signal })     -> the newest fifty comments, oldest first
 *
 * The timeline is read with `facts: false`: the comments alone, filtered by the server, so a
 * page is a full page and its cursor right — the history is drawn apart, by `useHistory`.
 */

/** What an entity holds of its discussion: the operations of each of its roles. */
export type DiscussionRoles = {
  readonly timeline?: Operation;
  readonly post_comment?: Operation;
  readonly amend_comment?: Operation;
};

/** An entity whose discussion is read and written — any entity: one without a `timeline` has
 *  none. */
export type DiscussedEntity = Pick<
  Entity<AnyRecord, EntityOperations & DiscussionRoles>,
  "model" | "operations"
>;

/** A comment as the timeline answers it — sincpro_framework's `CommentPosted`, folded with its
 *  amendments. */
export type DiscussionComment = {
  id: string;
  actor?: string | null;
  author_name?: string;
  created_at: string;
  body?: string;
  format?: string;
  internal?: boolean;
  files?: readonly {
    key: string;
    name: string;
    content_type?: string;
    size?: number;
    url?: string | null;
  }[];
  blocks?: readonly unknown[];
  reply_to?: { id: string; author?: string; excerpt?: string } | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  pinned?: boolean;
  reactions?: readonly { emoji: string; count: number; by: readonly string[] }[];
};

export type DiscussionOptions = {
  /** Who reads — the `actor` the server stamps a comment with: what makes a message `mine` and a
   *  reaction the viewer's. */
  viewer?: string | undefined;
  /** The viewer writes internal notes. The server keeps the rule (`writes_internal`); this only
   *  offers the box. */
  notes?: boolean | undefined;
  /** Where a message's files go before the comment names them: the application's uploads and
   *  REST's transport, as a file field's. Without them, a message with files is refused. */
  files?: { transport: Transport; uploads: Uploads } | undefined;
  /** How many comments a page reads. */
  size?: number | undefined;
};

const PAGE = 50;

/** Which amendment a reaction is: taking back the viewer's own, or giving one. */
function reactionOf(message: ConversationMessage, emoji: string): "reacted" | "unreacted" {
  const mine = message.reactions?.find((one) => one.emoji === emoji)?.mine === true;
  return mine ? "unreacted" : "reacted";
}

/**
 * A comment as web-ui draws a message: by name, its files by the links the server wrote, the
 * viewer's own on their side.
 *
 *     messageOf({ id: "01", actor: "ana", author_name: "Ana", body: "Pagado", … }, "ana")
 *         -> { id: "01", author: "Ana", authorId: "ana", mine: true, body: "Pagado", … }
 */
export function messageOf(
  comment: DiscussionComment,
  viewer: string | undefined,
): ConversationMessage {
  const actor = comment.actor ?? undefined;
  return {
    id: comment.id,
    author: comment.author_name || actor || "",
    authorId: actor,
    at: comment.created_at,
    body: comment.body ?? "",
    format: comment.format === "html" ? "html" : "plain",
    internal: comment.internal === true,
    mine: viewer !== undefined && actor === viewer,
    files: comment.files?.map((file) => ({
      id: file.key,
      name: file.name,
      url: file.url ?? undefined,
      type: file.content_type,
      size: file.size,
    })),
    blocks:
      comment.blocks === undefined || comment.blocks.length === 0
        ? undefined
        : comment.blocks,
    reply:
      comment.reply_to == null
        ? undefined
        : { author: comment.reply_to.author ?? "", excerpt: comment.reply_to.excerpt ?? "" },
    editedAt: comment.edited_at ?? undefined,
    deleted: comment.deleted_at != null,
    pinned: comment.pinned === true,
    reactions: comment.reactions?.map((one) => ({
      emoji: one.emoji,
      count: one.count,
      mine: viewer !== undefined && one.by.includes(viewer),
    })),
  };
}

/**
 * The conversation of `entity`'s records, through the operations its discussion publishes —
 * `undefined` when it publishes none (no `timeline`). Each gesture is there when its operation
 * is: no `post_comment`, nobody writes; no `amend_comment`, nobody edits, deletes, pins or
 * reacts.
 *
 * 1. `read`: the timeline of the record with `facts: false`, a page of `size`, older pages by the
 *    cursor the last one answered; turned oldest first, as a conversation reads.
 * 2. `post`: each file sent to the application's uploads first (`sendFile`), then the comment
 *    naming them — its text, its format, its note, the message it answers, its cards.
 * 3. Each change is one `amend_comment`: `edited` with its text, `deleted` / `restored`,
 *    `pinned` / `unpinned`, `reacted` / `unreacted` (the viewer's own taken back).
 * Final: the source follows the entity — a write to it reads the conversation again.
 */
export function discussionSource(
  operations: OperationTransport,
  entity: DiscussedEntity,
  options: DiscussionOptions = {},
): ConversationSource | undefined {
  const { timeline, post_comment: post, amend_comment: amend } = entity.operations;
  if (timeline === undefined) return undefined;
  const size = options.size ?? PAGE;
  const amended =
    amend === undefined
      ? undefined
      : (id: string, message: ConversationMessage, change: AnyRecord) =>
          operations.call(
            amend,
            targeted(entity, amend, id, { comment_id: message.id, ...change }),
          );

  return {
    async read(id, page, { signal }) {
      const asked: Criteria = { pagination: { limit: size } };
      const answer = await operations.call<Record<string, unknown>>(
        timeline,
        targeted(entity, timeline, id, {
          facts: false,
          criteria: resumingFrom(asked, page.before ?? null),
        }),
        { signal },
      );
      const read = pageFrom<DiscussionComment>(answer as never);
      return {
        messages: read.rows.map((one) => messageOf(one, options.viewer)).reverse(),
        older: read.cursor ?? undefined,
        notes: options.notes === true,
      };
    },
    post:
      post === undefined
        ? undefined
        : async (id, message) => {
            const files: string[] = [];
            for (const file of message.files) {
              if (options.files === undefined)
                throw new Error(
                  `${entity.model}'s discussion received a file and has no uploads: give the FrameworkProvider its uploads and transport`,
                );
              const published = await sendFile(
                options.files.transport,
                options.files.uploads,
                file,
                { entity: entity.model, id, field: "files" },
                { signal: new AbortController().signal },
              );
              if (typeof published.value !== "string")
                throw new Error(
                  `the upload of ${file.name} answered no id: a comment names its files by the id their upload answers (\`value\`)`,
                );
              files.push(published.value);
            }
            return operations.call(
              post,
              targeted(entity, post, id, {
                body: message.text,
                format: message.format === "html" ? "html" : "text",
                files,
                blocks: message.blocks,
                internal: message.internal,
                reply_to: message.replyTo ?? "",
              }),
            );
          },
    edit:
      amended === undefined
        ? undefined
        : (id, message, body) =>
            amended(id, message, {
              amendment: "edited",
              body,
              format: message.format === "html" ? "html" : "text",
            }),
    remove:
      amended === undefined
        ? undefined
        : (id, message) => amended(id, message, { amendment: "deleted" }),
    restore:
      amended === undefined
        ? undefined
        : (id, message) => amended(id, message, { amendment: "restored" }),
    pin:
      amended === undefined
        ? undefined
        : (id, message, pinned) =>
            amended(id, message, { amendment: pinned ? "pinned" : "unpinned" }),
    react:
      amended === undefined
        ? undefined
        : (id, message, emoji) =>
            amended(id, message, { amendment: reactionOf(message, emoji), emoji }),
    follows: entity,
  };
}
