"use client";

import type {
  ConversationMessage,
  ConversationSource,
} from "@sincpro/web-framework/core/conversation";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import {
  type Conversation,
  useConversation,
} from "@sincpro/web-framework/react/useConversation";
import {
  Activity,
  type ActivityLayout,
  type ChatReply,
  type ComposerAttach,
  type Message,
  MessageComposer,
  type MessageKind,
  replyTo,
  useActivity,
  useUiCopy,
  writeANote,
} from "@sincpro/web-ui";
import { type ReactNode, useState } from "react";

/**
 * A record's conversation, declared once: where it is read and written, and what its box takes.
 * `RecordScreen conversation` draws it in the record's activity, beside its history;
 * `EntityConversation` draws it alone (a portal, where the history is not shown).
 */
export type ConversationSetup = {
  /** Where it is read and written: `entityConversation(…)`, or the application's own. */
  source: ConversationSource;
  /** Who is writing — the name a message shows while it is being sent. */
  author?: string | undefined;
  /** Files: the paperclip, dropping and pasting, as web-ui's composer takes them. */
  attach?: boolean | ComposerAttach | undefined;
  /** A voice note recorded in the box. */
  voice?: boolean | undefined;
  /** Bold, lists and links: the text is sent as HTML (`ConversationPost.format`). */
  rich?: boolean | undefined;
  /** The message that reaches the other side, in the application's words — «Mensaje al
   *  colegiado», its placeholder, the hint of who reads it. «Enviar mensaje» by default; the
   *  note («Registrar una nota») is added when the source says the reader may log one. */
  message?: Partial<Omit<MessageKind, "id" | "internal">> | undefined;
  /** Every way of writing, the application's (WhatsApp, a mail) — replaces the message and the
   *  note. */
  kinds?: readonly MessageKind[] | undefined;
};

/** What `Record.Activity` / web-ui's `Activity` take from a conversation. */
export type ConversationActivity = {
  messages: Message[] | undefined;
  composer: ReactNode;
  onReply?: ((message: Message) => void) | undefined;
  onEdit?: ((message: Message, body: string) => Promise<void>) | undefined;
  onDelete?: ((message: Message) => Promise<(() => void) | undefined>) | undefined;
  onRetry?: ((message: Message) => void) | undefined;
  onPin?: ((message: Message, pinned: boolean) => void) | undefined;
  onReact?: ((message: Message, emoji: string) => void) | undefined;
};

/* web-ui's `Message` is the same shape (`core/conversation`): its blocks are typed there. */
const asMessages = (messages: ConversationMessage[] | undefined) =>
  messages as Message[] | undefined;
const asEntry = (message: Message) => message;

/**
 * A conversation as `Record.Activity`'s props — the messages, the box under them, and each
 * gesture the source answers. `undefined` without a setup.
 *
 * Context: before this, an application wrote it — cauor's `conversacion.tsx`, three copies
 * around it: the message kinds, the chips of the attached files, the five-file cap, the send
 * and its failure, reading again after. The box is web-ui's (`MessageComposer`): files, voice,
 * «/» and its parts; the words are web-ui's and the framework's tables.
 */
export function useConversationActivity(
  setup: ConversationSetup | undefined,
  id: string,
): (ConversationActivity & { conversation: Conversation }) | undefined {
  const conversation = useConversation(setup?.source, id, { author: setup?.author });
  const ui = useUiCopy();
  const [replying, setReplying] = useState<{ id: string; quote: ChatReply } | undefined>(
    undefined,
  );
  if (setup === undefined) return undefined;
  const words = frameworkCopy().conversation;
  const kinds: readonly MessageKind[] = setup.kinds ?? [
    { id: "message", label: words.send, channel: "message", ...setup.message },
    ...(conversation.notes ? [writeANote(ui)] : []),
  ];
  const { post } = conversation;
  const composer =
    post === undefined || conversation.messages === undefined ? undefined : (
      <MessageComposer
        kinds={kinds}
        attach={setup.attach}
        voice={setup.voice}
        rich={setup.rich}
        allowEmpty={setup.attach !== undefined && setup.attach !== false}
        replying={replying?.quote}
        onCancelReply={() => setReplying(undefined)}
        onSend={(text, kind, draft) => {
          const files = [
            ...draft.files,
            ...(draft.voice === undefined ? [] : [draft.voice.file]),
          ];
          const answered = replying?.id;
          setReplying(undefined);
          return post({
            text,
            format: draft.format,
            files,
            internal: kind.internal === true || kind.channel === "note",
            replyTo: answered,
            blocks: draft.blocks,
          });
        }}
      />
    );
  const { edit, remove, retry, pin, react } = conversation;
  return {
    conversation,
    messages: asMessages(conversation.messages),
    composer,
    onReply:
      post === undefined
        ? undefined
        : (message) => setReplying({ id: message.id, quote: replyTo(message) }),
    onEdit: edit === undefined ? undefined : (message, body) => edit(asEntry(message), body),
    onDelete: remove === undefined ? undefined : (message) => remove(asEntry(message)),
    onRetry: retry === undefined ? undefined : (message) => retry(asEntry(message)),
    onPin: pin === undefined ? undefined : (message, pinned) => pin(asEntry(message), pinned),
    onReact:
      react === undefined ? undefined : (message, emoji) => react(asEntry(message), emoji),
  };
}

/**
 * What an `<EntityConversation>` takes: how it is read and written, and the record it is about.
 */
export type EntityConversationProps = ConversationSetup & {
  /** The record it is about. */
  id: string;
  /** The panel's name. «Actividad» by default. */
  label?: string | undefined;
  /** `below` by default: alone, the conversation is the column. */
  layout?: ActivityLayout | undefined;
};

/**
 * A record's conversation on its own — where its history is not shown (a customer's portal):
 * web-ui's `Activity` with the messages and the box, open.
 *
 *     <EntityConversation source={orderMessages} id={order.id} author={me.name} attach={{ max: 5 }} />
 */
export function EntityConversation({
  id,
  label,
  layout = "below",
  ...setup
}: EntityConversationProps) {
  const panel = useActivity(true);
  const activity = useConversationActivity(setup, id);
  if (activity === undefined) return null;
  const { conversation: _conversation, ...props } = activity;
  return (
    <Activity
      {...props}
      label={label}
      layout={layout}
      open={panel.open}
      onToggle={panel.toggle}
    />
  );
}
