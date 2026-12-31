"use client";

import type { InteractionGroup, InteractionMembers } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { isLate } from "@sincpro/web-framework/core/late";
import {
  type Interaction,
  type StateOf,
  useInteraction,
} from "@sincpro/web-framework/react/useInteraction";
import { useLatest } from "@sincpro/web-framework/react/useLatest";
import { Refused } from "@sincpro/web-framework/web/Refused";
import { Avatar, Button, Callout, Skeleton } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/** What the parts read of the root. The group is kept to tell one interaction from another. */
type Root = {
  group: InteractionGroup;
  interaction: Interaction<InteractionGroup, AnyRecord>;
  status: string | undefined;
  client: string;
  /** The gesture on its way, so only its button says so. */
  running: string | null;
  /** Joining it again was refused: until it is joined, no step can be made. */
  isOut: boolean;
  gesture: (name: string, input?: AnyRecord) => Promise<unknown>;
};

const InteractionContext = createContext<Root | null>(null);

function useRoot(part: string): Root {
  const root = useContext(InteractionContext);
  if (root === null) throw new Error(`${part} is drawn inside its <InteractionScreen>`);
  return root;
}

/** The interaction of the screen around, with a state that is already there. */
export type ScreenInteraction<Group extends InteractionGroup, State = StateOf<Group>> = Omit<
  Interaction<Group, State>,
  "state" | "id"
> & { id: string; state: State };

/**
 * The interaction of the `InteractionScreen` around, for the application's own blocks:
 *
 *     const review = useScreenInteraction(api.paymentReviewInteraction);
 *     <p>{review.state.notes.length} notes</p>
 *
 * `state` is never missing here — the root draws its children once there is one — and its type is
 * what the generated client says (`StateOf`).
 */
export function useScreenInteraction<Group extends InteractionGroup, State = StateOf<Group>>(
  group: Group,
): ScreenInteraction<Group, State> {
  const root = useRoot("useScreenInteraction");
  if (root.group !== group)
    throw new Error("useScreenInteraction: the screen around is of another interaction");
  return root.interaction as ScreenInteraction<Group, State>;
}

/**
 * What an `<InteractionScreen>` takes: the generated group, which process, and what is drawn of
 * its state.
 */
export type InteractionScreenProps<Group extends InteractionGroup, State = StateOf<Group>> = {
  /** The generated group: `api.paymentReviewInteraction`. */
  interaction: Group;
  /** Which one: clients that say the same id share it. */
  id?: string;
  /** What `start` takes besides the id. Read once, when it opens. */
  start?: AnyRecord;
  /** What this client is doing, for the others' presence: one of the interaction's
   *  `activities`. */
  activity?: string;
  /** Where the process stands. Absent, `state.status`, the field its `transitions` read. */
  statusOf?: (state: State) => string | undefined;
  children: ReactNode;
};

/**
 * The screen of ONE INTERACTION: a process several calls — and several people — build, whose
 * state lives on the server.
 *
 * Context: the framework had a root for one record (`RecordScreen`) and one for many
 * (`ListScreen`); a process was the hook alone, and every screen wrote again the same around it:
 * opening it, waiting, the refusal, who else is here, a button for each step, and what to say
 * when somebody answered first. This is that, once.
 *
 *     <InteractionScreen interaction={api.paymentReviewInteraction} id="PAY-7">
 *       <InteractionScreen.Presence />
 *       <PaymentData />
 *       <InteractionScreen.At status="open">
 *         <InteractionScreen.Gesture name="approve" label="Approve" primary />
 *         <InteractionScreen.Gesture name="refuse" label="Refuse" input={{ reason }} />
 *       </InteractionScreen.At>
 *       <InteractionScreen.At status="approved">…</InteractionScreen.At>
 *     </InteractionScreen>
 *
 * 1. It opens it on mount, or joins it when it is open (`start`), and beats so the others see
 *    this client.
 * 2. Its children are drawn once there is a state: no `state === undefined` in every block.
 * 3. Which step may be taken is the SERVER's (`allowed`, from the class's `transitions`): a
 *    gesture it does not allow is not drawn. No screen repeats the rules of the process.
 * 4. Somebody wrote first (a 409 whose state moved): nothing was overwritten, the state is
 *    already the new one, and it is said over the blocks. Any other refusal — a 409 too: a receipt
 *    used twice, a step not allowed there — is said in its own words. Either is brought into view:
 *    the step may have been pressed far below.
 *
 * What is written to a record stays the record's (`RecordScreen`); this is for what is decided
 * between calls. It imports no composer: a process works in a page, a modal or a kiosk.
 */
export function InteractionScreen<Group extends InteractionGroup, State = StateOf<Group>>(
  props: InteractionScreenProps<Group, State>,
) {
  /* Another process is another screen: kept mounted, it would show the one before until the
     server answers, and a gesture pressed meanwhile would move that one. */
  const which = `${props.interaction["start"]?.identity} ${props.id ?? ""}`;
  return <OpenInteraction key={which} {...props} />;
}

function OpenInteraction<Group extends InteractionGroup, State = StateOf<Group>>({
  interaction: group,
  id,
  start,
  activity,
  statusOf,
  children,
}: InteractionScreenProps<Group, State>) {
  const copy = frameworkCopy().interaction;
  /* One per screen and not per person: the same person on two tabs is two clients. */
  const [client] = useState(() => globalThis.crypto.randomUUID());
  const interaction = useInteraction<Group, State>(group, { client, activity });
  const [running, setRunning] = useState<string | null>(null);

  const members = interaction as InteractionMembers<InteractionGroup>;
  const gesture = async (name: string, input?: AnyRecord) => {
    setRunning(name);
    try {
      return await members[name]!(input);
    } finally {
      setRunning(null);
    }
  };
  /* Opened again — the provider got new operations, a session token renewed —, it is the same
     process: started without its id it would be another one. */
  const inPlay = id ?? interaction.id;
  /* Joining was refused: with no network when the session was renewed, say. What is on screen
     stays, and until it is joined no step of it can be made. */
  const [isOut, setIsOut] = useState(false);
  const open = async () => {
    const joined = await gesture("start", {
      ...start,
      ...(inPlay === undefined ? {} : { id: inPlay }),
    });
    setIsOut(joined === undefined);
  };
  const opening = useLatest(open);
  const starts = members["start"];
  useEffect(() => void opening.current(), [starts, id, opening]);

  const someoneFirst = isLate(interaction.error);
  /* The answer is written over the process, and the step was pressed wherever it is: at the foot
     of a long one it would be out of sight, and the button would look dead. */
  const answer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (interaction.error !== null) answer.current?.scrollIntoView({ block: "nearest" });
  }, [interaction.error]);

  if (interaction.state === undefined) {
    return interaction.error === null ? (
      <Skeleton rows={4} label={copy.opening} />
    ) : (
      <Refused error={interaction.error} onRetry={() => void opening.current()} />
    );
  }

  return (
    <InteractionContext.Provider
      value={{
        group,
        interaction: interaction as Root["interaction"],
        status:
          statusOf === undefined ? statusIn(interaction.state) : statusOf(interaction.state),
        client,
        running,
        isOut,
        gesture,
      }}
    >
      {interaction.error === null ? null : (
        <div
          ref={answer}
          /* A `Callout` waits for a pause to be read, and this answers what was just pressed. */
          role={someoneFirst ? "alert" : undefined}
          className="scroll-mt-(--size-appbar)"
        >
          {someoneFirst ? (
            <Callout tone="warn">{copy.someoneFirst}</Callout>
          ) : (
            <Refused
              error={interaction.error}
              onRetry={isOut ? () => void opening.current() : undefined}
            />
          )}
        </div>
      )}
      {children}
    </InteractionContext.Provider>
  );
}

function statusIn(state: unknown): string | undefined {
  const status = (state as { status?: unknown } | null)?.status;
  return typeof status === "string" ? status : undefined;
}

/** What is drawn only while the process stands there: one status, or several. */
function At({
  status,
  children,
}: {
  status: string | readonly string[];
  children: ReactNode;
}) {
  const root = useRoot("InteractionScreen.At");
  const places = typeof status === "string" ? [status] : status;
  return root.status !== undefined && places.includes(root.status) ? <>{children}</> : null;
}

/** Who else is here, and what each is doing. Nothing while nobody is. */
function Presence({
  activityOf,
}: {
  /** An activity in the application's words: `approving` → «aprobando». */
  activityOf?: (activity: string) => string;
}) {
  const root = useRoot("InteractionScreen.Presence");
  const copy = frameworkCopy().interaction;
  const others = root.interaction.present.filter((one) => one.client_id !== root.client);
  /* The region stays, empty, so the arrival of somebody is announced. */
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-meta text-muted">
      {others.map((one) => (
        <span key={one.client_id} className="inline-flex items-center gap-1.5">
          <Avatar name={one.user} size="sm" decorative />
          {copy.here(
            one.user,
            one.activity === "" ? undefined : (activityOf?.(one.activity) ?? one.activity),
          )}
        </span>
      ))}
    </div>
  );
}

type GestureProps = {
  /** The member it calls: the backend's method. */
  name: string;
  label: string;
  icon?: LucideIcon;
  /** What the member takes, or how to say it when it is pressed. */
  input?: AnyRecord | (() => AnyRecord);
  primary?: boolean;
  danger?: boolean;
  /** Why it waits, by the screen: a reason not written yet. Said beside it. */
  blocked?: string;
  /** Once the server answered: `undefined` when it was refused, and then it is not called. */
  onDone?: (answer: unknown) => void;
};

/**
 * One step of the process as a button. It is there while the server allows it (`allowed`) and
 * not otherwise; while one is on its way the others wait: what it answers may take them
 * away. Out of the process — joining it again failed — every step
 * waits: the root says why and offers to join.
 */
function Gesture({
  name,
  label,
  icon,
  input,
  primary = false,
  danger = false,
  blocked,
  onDone,
}: GestureProps) {
  const root = useRoot("InteractionScreen.Gesture");
  if (!(name in root.group))
    throw new Error(
      `InteractionScreen.Gesture: this interaction has no «${name}». ` +
        `It has ${Object.keys(root.group).join(", ")}.`,
    );
  if (!root.interaction.allowed.includes(name)) return null;
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        role={danger ? "danger" : primary ? "primary" : "secondary"}
        icon={icon}
        busy={root.running === name}
        disabled={
          root.isOut ||
          blocked !== undefined ||
          (root.running !== null && root.running !== name)
        }
        onClick={() => {
          void root
            .gesture(name, typeof input === "function" ? input() : input)
            .then((answer) => {
              if (answer !== undefined) onDone?.(answer);
            });
        }}
      >
        {label}
      </Button>
      {blocked === undefined ? null : (
        <span className="text-micro text-muted">{blocked}</span>
      )}
    </span>
  );
}

InteractionScreen.At = At;
InteractionScreen.Presence = Presence;
InteractionScreen.Gesture = Gesture;
