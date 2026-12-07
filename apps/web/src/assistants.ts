/** «دستیارهای آماده» helpers (pure, unit-tested): which role a conversation has and what the first send carries. */
export interface AssistantOpt {
  id: string;
  icon: string;
  name: string;
  desc: string;
  hint: string;
  /** The user's own assistant (has a prompt, editable in settings). */
  custom?: boolean;
}

/** The role of a conversation = the `assistant` id stored in its first user message's meta (if still in the list). */
export function roleOf(msgs: { role: string; meta: Record<string, any> | null }[], list: AssistantOpt[]): AssistantOpt | null {
  const first = msgs.find((m) => m.role === "user");
  const id = first?.meta?.assistant;
  return typeof id === "string" ? (list.find((a) => a.id === id) ?? null) : null;
}

/** The role is sent only with the very first message of a conversation. */
export function assistantToSend(isFirstMessage: boolean, picked: AssistantOpt | null): string | undefined {
  return isFirstMessage && picked ? picked.id : undefined;
}
