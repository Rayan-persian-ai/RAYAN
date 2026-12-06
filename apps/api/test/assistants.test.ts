import { describe, expect, it } from "vitest";
import { ASSISTANTS, assistantById } from "@rayan/shared";
import type { AiProvider, ChatCallOptions, ChatTurn } from "../src/deps";
import { client, makeDeps as baseDeps, registeredClient } from "./helpers";

let dayN = 0;
const makeDeps: typeof baseDeps = (over = {}) => {
  const now = Date.UTC(2041, 0, 1 + ++dayN * 3, 12); // each test gets its own UTC day (shared AI daily cap)
  const offline = (async () => {
    throw new Error("offline test");
  }) as unknown as typeof fetch;
  return baseDeps({ now: () => now, fetch: offline, ...over });
};

function recAi() {
  const calls: { messages: ChatTurn[]; opts?: ChatCallOptions }[] = [];
  const provider: AiProvider = {
    name: "rec",
    isAvailable: () => true,
    async chat(_e, messages, opts) {
      calls.push({ messages, opts });
      return "پاسخ آزمایشی";
    },
  };
  return { provider, calls };
}

async function drain(res: Response) {
  expect(res.status).toBe(200);
  await res.text();
}
const TRANSLATOR = assistantById("translator")!;

describe("ready-made assistants (دستیارهای آماده)", () => {
  it("lists the built-in roles for signed-in users without leaking their prompts", async () => {
    expect((await client().json("GET", "/api/assistants")).status).toBe(401);
    const { c } = await registeredClient({ deps: makeDeps() });
    const r = await c.json("GET", "/api/assistants");
    expect(r.status).toBe(200);
    expect(r.body.assistants).toHaveLength(ASSISTANTS.length);
    expect(r.body.assistants[0]).toMatchObject({ id: "translator", name: "مترجم" });
    expect(JSON.stringify(r.body)).not.toContain("prompt");
    expect(JSON.stringify(r.body)).not.toContain(TRANSLATOR.prompt.slice(0, 30));
  });

  it("every role has a short prompt, a unique id and a hint", () => {
    expect(new Set(ASSISTANTS.map((a) => a.id)).size).toBe(ASSISTANTS.length);
    for (const a of ASSISTANTS) {
      expect(a.prompt.length).toBeGreaterThan(40);
      expect(a.prompt.length).toBeLessThanOrEqual(400);
      expect(a.hint.length).toBeGreaterThan(5);
    }
    expect(assistantById("nope")).toBeNull();
    expect(assistantById(undefined)).toBeNull();
  });

  it("applies the chosen role to the whole conversation, only when chosen on the first message", async () => {
    const ai = recAi();
    const { c } = await registeredClient({ deps: makeDeps({ ai: ai.provider }), env: { AI_DAILY_LIMIT: "100" } });
    const id = (await c.json("POST", "/api/conversations", {})).body.conversation.id as string;
    await drain(await c.request("POST", `/api/conversations/${id}/messages`, { content: "سلام دنیا", assistant: "translator" }));
    expect(ai.calls[0]!.messages[0]!.content).toContain(TRANSLATOR.prompt);
    // later turns keep the role even though the client does not resend it
    await drain(await c.request("POST", `/api/conversations/${id}/messages`, { content: "و این یکی" }));
    expect(ai.calls[1]!.messages[0]!.content).toContain(TRANSLATOR.prompt);
    const one = await c.json("GET", `/api/conversations/${id}`);
    expect(one.body.messages[0].meta).toMatchObject({ assistant: "translator" });
    expect(one.body.messages[2].meta?.assistant).toBeUndefined();

    // a role named on a later message is ignored; unknown ids are ignored too
    const id2 = (await c.json("POST", "/api/conversations", {})).body.conversation.id as string;
    await drain(await c.request("POST", `/api/conversations/${id2}/messages`, { content: "یک پرسش", assistant: "does-not-exist" }));
    await drain(await c.request("POST", `/api/conversations/${id2}/messages`, { content: "پرسش دوم", assistant: "coder" }));
    for (const call of ai.calls.slice(2)) expect(call.messages[0]!.content).not.toContain("نقش این گفت‌وگو");
    const two = await c.json("GET", `/api/conversations/${id2}`);
    expect(two.body.messages.every((m: any) => !m.meta?.assistant)).toBe(true);
  });

  it("keeps the role when the first message is edited, and a plain chat gets no role", async () => {
    const ai = recAi();
    const { c } = await registeredClient({ deps: makeDeps({ ai: ai.provider }), env: { AI_DAILY_LIMIT: "100" } });
    const id = (await c.json("POST", "/api/conversations", {})).body.conversation.id as string;
    await drain(await c.request("POST", `/api/conversations/${id}/messages`, { content: "متن اول", assistant: "editor" }));
    const first = (await c.json("GET", `/api/conversations/${id}`)).body.messages[0];
    await drain(await c.request("POST", `/api/conversations/${id}/edit`, { from_message_id: first.id, content: "متن اصلاح‌شده" }));
    expect(ai.calls[1]!.messages[0]!.content).toContain(assistantById("editor")!.prompt);
    const after = (await c.json("GET", `/api/conversations/${id}`)).body.messages[0];
    expect(after.content).toBe("متن اصلاح‌شده");
    expect(after.meta).toMatchObject({ assistant: "editor" });

    const plain = (await c.json("POST", "/api/conversations", {})).body.conversation.id as string;
    await drain(await c.request("POST", `/api/conversations/${plain}/messages`, { content: "سلام" }));
    expect(ai.calls[2]!.messages[0]!.content).not.toContain("نقش این گفت‌وگو");
  });
});
