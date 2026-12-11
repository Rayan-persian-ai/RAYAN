/** «ایجنت‌های مدیریت‌شده»: create/edit agents, run a tool, review the approval queue and the run log. All data from /api/admin/agent-*. */
import { api, can, type Me } from "../api";
import { alertBox, badge, date, errorMessage, h, ltrText, text, withBusy } from "../ui";
import { ACTION_STATUS_FA, buildRunInput, canDecide, errorFa, previewPayload, RUN_FIELDS, RUN_STATUS_FA, type AgentTool } from "./agent-bots-model";

interface Bot { id: string; name: string; role: string; tools: string[]; approval_rule: "external" | "all"; enabled: boolean; runs: number; pending: number }
interface Meta { tools: { id: AgentTool; label: string }[]; gmail_connected: boolean }
interface Action { id: string; agent_name: string; tool: string; payload: Record<string, unknown>; content_hash: string; status: string; created_at: number }
interface Run { id: string; agent_name: string; tool: string; status: string; error: string | null; created_at: number; finished_at: number | null; output: Record<string, unknown> | null; steps: { step: string; detail?: string }[] }

const table = (headers: string[], rows: Node[][]) => {
  const body = rows.length
    ? rows.map((r) => h("tr", {}, ...r.map((c) => h("td", {}, c))))
    : [h("tr", {}, h("td", { colspan: headers.length, class: "muted center" }, "موردی یافت نشد."))];
  return h("div", { class: "table-wrap" }, h("table", {}, h("thead", {}, h("tr", {}, ...headers.map((x) => h("th", {}, x)))), h("tbody", {}, ...body)));
};

export async function agentBotsTab(el: HTMLElement, me: Me) {
  const [meta, { agents }, { actions }, { runs }] = await Promise.all([
    api<Meta>("GET", "/admin/agent-bots/meta"),
    api<{ agents: Bot[] }>("GET", "/admin/agent-bots"),
    api<{ actions: Action[] }>("GET", "/admin/agent-actions?status=pending"),
    api<{ runs: Run[] }>("GET", "/admin/agent-runs"),
  ]);
  const reload = () => agentBotsTab(el, me);
  const msg = h("div", { role: "status" });
  const manage = can(me, "agents:manage");
  const owner = canDecide(me.roles);
  const toolLabel = (id: string) => meta.tools.find((t) => t.id === id)?.label ?? id;

  const intro = h(
    "p",
    { class: "muted" },
    "ایجنت‌ها فقط کارهای تعریف‌شده را انجام می‌دهند. هر ارسال ایمیل بیرونی ابتدا در «صف تأیید» می‌ماند و فقط مالک می‌تواند همان متن بازبینی‌شده را بفرستد.",
    meta.gmail_connected ? "" : " ⚠️ Gmail هنوز وصل نشده؛ تا آن زمان ارسال انجام نمی‌شود (از تب «ایمیل (Gmail)» وصل کنید).",
  );

  // ---- approval queue
  const queue = actions.map((a) => {
    const rows = previewPayload(a.tool, a.payload).filter((r) => r.value);
    const body = h("div", { class: "stack" }, ...rows.map((r) => h("div", {}, h("strong", {}, r.label + ": "), h("span", { dir: "auto", style: "white-space:pre-wrap" }, r.value))));
    const out = h("div");
    const ctl = h("div", { class: "row" });
    if (owner) {
      const ok = h("button", { type: "button", class: "btn btn-primary btn-small" }, "تأیید و ارسال");
      ok.onclick = () =>
        withBusy(ok, out, async () => {
          if (!confirm("این متن دقیقاً همین‌طور ارسال می‌شود. ادامه می‌دهید؟")) return;
          await api("POST", `/admin/agent-actions/${a.id}/approve`, { content_hash: a.content_hash });
          await reload();
          el.prepend(alertBox("ارسال شد.", "ok"));
        });
      const no = h("button", { type: "button", class: "btn btn-danger btn-small" }, "رد کردن");
      no.onclick = () =>
        withBusy(no, out, async () => {
          await api("POST", `/admin/agent-actions/${a.id}/reject`, {});
          await reload();
        });
      ctl.append(ok, no);
    } else ctl.append(h("small", { class: "muted" }, "فقط مالک (super_admin) می‌تواند تأیید یا رد کند."));
    return h("div", { class: "card stack" }, h("div", { class: "row" }, h("strong", {}, a.agent_name), badge("pending_approval"), h("small", { class: "muted" }, ` ${toolLabel(a.tool)} · ${date(a.created_at)}`)), body, ctl, out);
  });
  const queueSec = h("section", { class: "stack" }, h("h3", {}, `صف تأیید (${queue.length})`), ...(queue.length ? queue : [h("p", { class: "muted" }, "موردی منتظر تأیید نیست.")]));

  // ---- agents list + run form
  const runBox = h("div", { class: "card stack", hidden: true });
  const openRun = (b: Bot) => {
    const sel = h("select", { "aria-label": "ابزار" }, ...b.tools.map((t) => h("option", { value: t }, toolLabel(t))));
    const fields = h("div", { class: "stack" });
    const inputs: Record<string, HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement> = {};
    const draw = () => {
      for (const k of Object.keys(inputs)) delete inputs[k];
      fields.replaceChildren(
        ...RUN_FIELDS[sel.value as AgentTool].map((f) => {
          const c =
            f.kind === "textarea"
              ? h("textarea", { rows: "4", maxlength: "12000" })
              : f.kind === "select"
                ? h("select", {}, ...(f.options ?? []).map(([v, l]) => h("option", { value: v }, l)))
                : h("input", { type: "text", maxlength: "500" });
          if (f.dir) c.setAttribute("dir", f.dir);
          inputs[f.key] = c;
          return h("label", { class: "field" }, h("span", {}, f.label + (f.required ? " *" : "")), c);
        }),
      );
    };
    sel.onchange = draw;
    draw();
    const out = h("div");
    const go = h("button", { type: "button", class: "btn btn-primary" }, "اجرا");
    go.onclick = () =>
      withBusy(go, out, async () => {
        const values: Record<string, string> = {};
        for (const [k, c] of Object.entries(inputs)) values[k] = c.value;
        const { input, missing } = buildRunInput(sel.value as AgentTool, values);
        if (missing) throw new Error(`«${missing}» لازم است.`);
        const r = await api<{ run: { status: string; output: Record<string, unknown> | null; error: string | null }; action: unknown }>("POST", `/admin/agent-bots/${b.id}/run`, { tool: sel.value, input });
        const o = r.run.output;
        const res = h("div", { class: "stack" }, alertBox(`${RUN_STATUS_FA[r.run.status] ?? r.run.status}${r.run.error ? " — " + errorFa(r.run.error) : ""}`, r.run.status === "failed" ? "error" : "ok"));
        const body = o ? (o.summary ?? o.content ?? (o.draft ? JSON.stringify(o.draft, null, 1) : null)) : null;
        if (body) res.append(h("pre", { dir: "auto", style: "white-space:pre-wrap" }, String(body)));
        if (r.action) res.append(h("p", { class: "muted" }, "پیش‌نویس در «صف تأیید» بالا ثبت شد."));
        out.replaceChildren(res);
      });
    runBox.hidden = false;
    runBox.replaceChildren(h("h3", {}, `اجرای ایجنت «${b.name}»`), h("label", { class: "field" }, h("span", {}, "ابزار"), sel), fields, h("div", { class: "row" }, go), out);
    runBox.scrollIntoView?.({ block: "nearest" });
  };

  const list = agents.map((b) => {
    const cb = h("input", { type: "checkbox", "aria-label": `فعال بودن ${b.name}` });
    cb.checked = b.enabled;
    cb.disabled = !manage;
    cb.onchange = async () => {
      cb.disabled = true;
      try {
        await api("PATCH", `/admin/agent-bots/${b.id}`, { enabled: cb.checked });
        msg.replaceChildren(alertBox(`${b.name} ${cb.checked ? "فعال" : "غیرفعال"} شد.`, "ok"));
      } catch (e) {
        cb.checked = !cb.checked;
        msg.replaceChildren(alertBox(errorMessage(e)));
      } finally {
        cb.disabled = !manage;
      }
    };
    const run = h("button", { type: "button", class: "btn btn-small" }, "اجرا");
    run.onclick = () => openRun(b);
    const del = h("button", { type: "button", class: "btn btn-small btn-danger" }, "حذف");
    del.onclick = () =>
      withBusy(del, msg, async () => {
        if (!confirm(`ایجنت «${b.name}» و تاریخچه‌اش حذف شود؟`)) return;
        await api("DELETE", `/admin/agent-bots/${b.id}`);
        await reload();
      });
    return [
      h("strong", {}, b.name),
      h("span", { dir: "auto" }, b.role.length > 120 ? b.role.slice(0, 120) + "…" : b.role),
      h("span", { class: "chips" }, ...b.tools.map((t) => h("code", {}, t))),
      text(b.approval_rule === "all" ? "همهٔ ارسال‌ها" : "فقط ارسال بیرونی"),
      text(`${b.runs} اجرا · ${b.pending} منتظر`),
      h("span", { class: "row" }, h("label", { class: "switch" }, cb, h("span", {}, "فعال")), ...(manage ? [run, del] : [])),
    ];
  });

  // ---- create form
  const name = h("input", { type: "text", maxlength: "60", placeholder: "مثلاً دستیار پشتیبانی" });
  const role = h("textarea", { rows: "3", maxlength: "2000", placeholder: "نقش و لحن ایجنت (حداقل ۵ حرف)" });
  const toolBoxes = meta.tools.map((t) => {
    const c = h("input", { type: "checkbox", value: t.id });
    c.checked = t.id === "summarize" || t.id === "content.write";
    return { c, node: h("label", { class: "switch" }, c, h("span", {}, t.label)) };
  });
  const rule = h("select", {}, h("option", { value: "external" }, "تأیید فقط برای ارسال بیرونی"), h("option", { value: "all" }, "تأیید برای همهٔ ارسال‌ها (ازجمله به خود مالک)"));
  const create = h("button", { type: "button", class: "btn btn-primary" }, "ساخت ایجنت");
  const cOut = h("div");
  create.onclick = () =>
    withBusy(create, cOut, async () => {
      const tools = toolBoxes.filter((t) => t.c.checked).map((t) => t.c.value);
      if (name.value.trim().length < 2) throw new Error("نام ایجنت لازم است.");
      if (role.value.trim().length < 5) throw new Error("نقش ایجنت لازم است.");
      if (!tools.length) throw new Error("دست‌کم یک ابزار انتخاب کنید.");
      await api("POST", "/admin/agent-bots", { name: name.value.trim(), role: role.value.trim(), tools, approval_rule: rule.value });
      await reload();
      el.prepend(alertBox("ایجنت ساخته شد.", "ok"));
    });
  const form = h(
    "details",
    {},
    h("summary", {}, "ساخت ایجنت تازه"),
    h("div", { class: "stack" }, h("label", { class: "field" }, h("span", {}, "نام"), name), h("label", { class: "field" }, h("span", {}, "نقش"), role), h("div", { class: "row" }, ...toolBoxes.map((t) => t.node)), h("label", { class: "field" }, h("span", {}, "قاعدهٔ تأیید"), rule), h("div", { class: "row" }, create), cOut),
  );

  // ---- run log
  const log = runs.slice(0, 30).map((r) => [
    text(r.agent_name),
    text(toolLabel(r.tool)),
    badge(r.status),
    text(r.error ? errorFa(r.error) : RUN_STATUS_FA[r.status] ?? r.status),
    ltrText(date(r.created_at)),
  ]);

  el.replaceChildren(
    h("h2", {}, "ایجنت‌های مدیریت‌شده"),
    intro,
    msg,
    queueSec,
    h("h3", {}, `ایجنت‌ها (${agents.length})`),
    table(["نام", "نقش", "ابزارها", "قاعدهٔ تأیید", "آمار", "کنترل"], list),
    ...(manage ? [form] : []),
    runBox,
    h("h3", {}, "آخرین اجراها"),
    table(["ایجنت", "ابزار", "وضعیت", "نتیجه", "زمان"], log),
  );
}
