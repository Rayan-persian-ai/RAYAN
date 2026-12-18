/** «تنظیمات»: personalisation, theme, offline model, usage, data export/delete (old site: profile.html / settings.js). */
import type { Me } from "../api";
import { api, applyTheme, clearMe, setTheme, type Prefs } from "../api";
import { navigate } from "../nav";
import { applyFontSize, FONT_LABELS, loadFontSize } from "../display";
import { applyA11y, CONTRAST_LABELS, loadA11y, MOTION_LABELS } from "../a11y";
import { applyReadWidth, loadReadWidth, READ_WIDTH_LABELS } from "../read-width";
import { loadResumeEnabled, saveResumeEnabled } from "../last-conv";
import { applyDensity, DENSITY_LABELS, loadDensity } from "../density";
import { applyFont, FONT_LABELS as FACE_LABELS, loadFont } from "../font-choice";
import { FOLLOW_LABELS, loadFollow, saveFollow } from "../follow";
import { applyLineSpacing, LINE_SPACING_LABELS, loadLineSpacing } from "../line-height";
import { applyCodeWrap, CODE_WRAP_LABELS, loadCodeWrap } from "../code-wrap";
import { ACCENT_LABELS, applyAccent, loadAccent } from "../accent";
import { COLLAPSE_LABELS, loadCollapse, saveCollapse } from "../code-collapse";
import { loadTitleNotice, saveTitleNotice } from "../tab-title";
import { CATEGORY_LABELS, clearLocalData, summarizeLocalData, type Category } from "../local-data";
import { loadSendKey, saveSendKey, SEND_KEY_LABELS } from "../send-key";
import { decodeAssistantShare, encodeAssistantShare } from "../assistants";
import * as local from "../local-llm";
import { alertBox, date, errorMessage, h, num, withBusy } from "../ui";
import { makeZip } from "../zip";
import { chatToMarkdown, saveBlob } from "./chat";

export async function renderSettings(main: HTMLElement, me: Me) {
  const out = h("div");
  main.append(h("h1", {}, "تنظیمات"), out);

  // personalisation
  const name = h("input", { maxlength: 40, placeholder: "مثلاً: تایماز" });
  const style = h(
    "select",
    {},
    h("option", { value: "balanced" }, "متعادل"),
    h("option", { value: "short" }, "کوتاه و خلاصه"),
    h("option", { value: "detailed" }, "مفصل و دقیق"),
  );
  const about = h("textarea", { rows: 3, maxlength: 300, placeholder: "دربارهٔ خودتان (اختیاری) — مثلاً شغل یا علاقه‌ها" });
  const saveP = h("button", { type: "button", class: "btn btn-primary" }, "ذخیرهٔ شخصی‌سازی");
  const pOut = h("div");
  let prefs: Prefs = {};
  try {
    prefs = (await api<{ prefs: Prefs }>("GET", "/me/prefs")).prefs;
  } catch (e) {
    out.append(alertBox(errorMessage(e)));
  }
  name.value = prefs.name ?? "";
  style.value = prefs.style ?? "balanced";
  about.value = prefs.about ?? "";
  saveP.onclick = async () => {
    saveP.disabled = true;
    try {
      prefs = { ...prefs, name: name.value.trim() || undefined, style: style.value as Prefs["style"], about: about.value.trim() || undefined };
      await api("PUT", "/me/prefs", prefs);
      pOut.replaceChildren(alertBox("ذخیره شد؛ در همهٔ پاسخ‌های بعدی اعمال می‌شود.", "ok"));
    } catch (e) {
      pOut.replaceChildren(alertBox(errorMessage(e)));
    } finally {
      saveP.disabled = false;
    }
  };
  const persona = h(
    "section",
    { class: "card stack" },
    h("h2", {}, "✨ شخصی‌سازی رایان"),
    h("p", { class: "muted" }, "رایان را متناسب با خودتان تنظیم کنید؛ در همهٔ پاسخ‌ها اعمال می‌شود."),
    h("label", {}, "اسم شما", name),
    h("label", {}, "سبک پاسخ‌ها", style),
    h("label", {}, "دربارهٔ شما", about),
    h("div", { class: "row" }, saveP),
    pOut,
  );

  // theme
  const cur = localStorage.getItem("rayan.theme") ?? prefs.theme ?? "system";
  const themeRow = h("div", { class: "row", role: "group", "aria-label": "پوسته" });
  for (const [v, label] of [
    ["light", "☀️ روشن"],
    ["dark", "🌙 تیره"],
    ["system", "🖥 مطابق سیستم"],
  ] as const) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(cur === v) }, label);
    b.onclick = () => {
      setTheme(v);
      themeRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      prefs = { ...prefs, theme: v };
      void api("PUT", "/me/prefs", prefs).catch(() => {});
    };
    themeRow.append(b);
  }
  const curSize = loadFontSize(localStorage);
  const sizeRow = h("div", { class: "row", role: "group", "aria-label": "اندازهٔ نوشته" });
  for (const [v, label] of FONT_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curSize === v) }, label);
    b.onclick = () => {
      applyFontSize(v, document.documentElement, localStorage);
      sizeRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    sizeRow.append(b);
  }
  const curWidth = loadReadWidth(localStorage);
  const widthRow = h("div", { class: "row", role: "group", "aria-label": "عرض خوانایی گفت‌وگو" });
  for (const [v, label] of READ_WIDTH_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curWidth === v) }, label);
    b.onclick = () => {
      applyReadWidth(v, document.documentElement, localStorage);
      widthRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    widthRow.append(b);
  }
  const curDensity = loadDensity(localStorage);
  const densityRow = h("div", { class: "row", role: "group", "aria-label": "فشردگی پیام‌ها" });
  for (const [v, label] of DENSITY_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curDensity === v) }, label);
    b.onclick = () => {
      applyDensity(v, document.documentElement, localStorage);
      densityRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    densityRow.append(b);
  }
  const curLh = loadLineSpacing(localStorage);
  const lhRow = h("div", { class: "row", role: "group", "aria-label": "فاصلهٔ خطوط" });
  for (const [v, label] of LINE_SPACING_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curLh === v) }, label);
    b.onclick = () => {
      applyLineSpacing(v, document.documentElement, localStorage);
      lhRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    lhRow.append(b);
  }
  const curFont = loadFont(localStorage);
  const fontRow = h("div", { class: "row", role: "group", "aria-label": "قلم" });
  for (const [v, label] of FACE_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curFont === v) }, label);
    b.onclick = () => {
      applyFont(v, document.documentElement, localStorage);
      fontRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    fontRow.append(b);
  }
  const curFollow = loadFollow(localStorage);
  const followRow = h("div", { class: "row", role: "group", "aria-label": "دنبال‌کردن پاسخ" });
  for (const [v, label] of FOLLOW_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curFollow === v) }, label);
    b.onclick = () => {
      saveFollow(v, localStorage);
      followRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    followRow.append(b);
  }
  const curWrap = loadCodeWrap(localStorage);
  const wrapRow = h("div", { class: "row", role: "group", "aria-label": "خط‌های بلند کد" });
  for (const [v, label] of CODE_WRAP_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curWrap === v) }, label);
    b.onclick = () => {
      applyCodeWrap(v, document.documentElement, localStorage);
      wrapRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    wrapRow.append(b);
  }
  const curAccent = loadAccent(localStorage);
  const accentRow = h("div", { class: "row", role: "group", "aria-label": "رنگ تأکید" });
  for (const [v, label] of ACCENT_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curAccent === v) }, label);
    b.onclick = () => {
      applyAccent(v, document.documentElement, localStorage);
      accentRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    accentRow.append(b);
  }
  const curCollapse = loadCollapse(localStorage);
  const collapseRow = h("div", { class: "row", role: "group", "aria-label": "کوتاه‌کردن کدهای بلند" });
  for (const [v, label] of COLLAPSE_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curCollapse === v) }, label);
    b.onclick = () => {
      saveCollapse(v, localStorage);
      collapseRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    collapseRow.append(b);
  }
  const noticeBox = h("input", { type: "checkbox", id: "title-notice" }) as HTMLInputElement;
  noticeBox.checked = loadTitleNotice(localStorage);
  noticeBox.onchange = () => saveTitleNotice(noticeBox.checked, localStorage);
  const noticeRow = h("label", { class: "row", for: "title-notice" }, noticeBox, h("span", {}, "وقتی پاسخ در تب پس‌زمینه آماده شد، در عنوان تب نشان بده"));
  const resumeBox = h("input", { type: "checkbox", id: "resume-last" }) as HTMLInputElement;
  resumeBox.checked = loadResumeEnabled(localStorage);
  resumeBox.onchange = () => saveResumeEnabled(localStorage, resumeBox.checked);
  const resumeRow = h("label", { class: "row", for: "resume-last" }, resumeBox, h("span", {}, "هنگام ورود، آخرین گفت‌وگو را باز کن"));
  let a11y = loadA11y(localStorage);
  const a11yRow = <K extends "contrast" | "motion">(key: K, labels: [string, string][], label: string) => {
    const row = h("div", { class: "row", role: "group", "aria-label": label });
    for (const [v, text] of labels) {
      const b = h("button", { type: "button", class: "btn", "aria-pressed": String(a11y[key] === v) }, text);
      b.onclick = () => {
        a11y = applyA11y({ ...a11y, [key]: v }, document.documentElement, localStorage);
        row.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      };
      row.append(b);
    }
    return row;
  };
  const curSend = loadSendKey(localStorage);
  const sendRow = h("div", { class: "row", role: "group", "aria-label": "کلید ارسال" });
  for (const [v, text] of SEND_KEY_LABELS) {
    const b = h("button", { type: "button", class: "btn", "aria-pressed": String(curSend === v) }, text);
    b.onclick = () => {
      saveSendKey(v, localStorage);
      sendRow.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
    sendRow.append(b);
  }
  const theme = h(
    "section",
    { class: "card stack" },
    h("h2", {}, "پوسته"),
    themeRow,
    h("h3", {}, "اندازهٔ نوشته"),
    sizeRow,
    h("h3", {}, "عرض خوانایی گفت‌وگو"),
    widthRow,
    h("h3", {}, "فشردگی پیام‌ها"),
    densityRow,
    h("h3", {}, "فاصلهٔ خطوط"),
    lhRow,
    h("h3", {}, "قلم"),
    fontRow,
    h("h3", {}, "دنبال‌کردن پاسخ در حال نوشتن"),
    followRow,
    h("h3", {}, "خط‌های بلند در بلوک کد"),
    wrapRow,
    h("h3", {}, "کوتاه‌کردن کدهای بلند"),
    collapseRow,
    h("h3", {}, "رنگ تأکید"),
    accentRow,
    h("h3", {}, "اعلان پاسخ"),
    noticeRow,
    h("h3", {}, "شروع"),
    resumeRow,
    h("h3", {}, "دسترس‌پذیری"),
    a11yRow("contrast", CONTRAST_LABELS, "کنتراست"),
    a11yRow("motion", MOTION_LABELS, "حرکت و انیمیشن"),
    h("h3", {}, "کلید ارسال پیام"),
    sendRow,
    h("p", { class: "muted small" }, "فقط روی همین دستگاه ذخیره می‌شود."),
  );

  // offline model
  const offOut = h("div");
  const meter = h("div", { class: "meter", hidden: true }, h("span", {}));
  const dl = h("button", { type: "button", class: "btn btn-primary" }, "⬇ دانلود برای استفادهٔ آفلاین (~۸۰۶ مگابایت)");
  const cancel = h("button", { type: "button", class: "btn", hidden: true }, "لغو");
  const rm = h("button", { type: "button", class: "btn btn-danger", hidden: true }, "حذف مدل از این دستگاه");
  const test = h("button", { type: "button", class: "btn", hidden: true }, "آزمایش مدل آفلاین");
  const offStatus = h("p", { class: "muted" }, "در حال بررسی…");
  let ac: AbortController | null = null;
  const refreshOff = async () => {
    if (!local.supported()) {
      offStatus.textContent = "این مرورگر از اجرای مدل در مرورگر (WebAssembly + Cache Storage) پشتیبانی نمی‌کند.";
      dl.hidden = true;
      return;
    }
    const s = await local.cacheStatus();
    offStatus.textContent = s.cached
      ? `✅ مدل آفلاین (Gemma 3 1B، ${num(Math.round(s.total / 1e6))} مگابایت) روی این دستگاه ذخیره است. در گفت‌وگو «📴 آفلاین در مرورگر» را انتخاب کنید؛ اگر سرور در دسترس نباشد هم خودکار استفاده می‌شود.`
      : s.bytes
        ? `بخشی از مدل دانلود شده است (${num(Math.round(s.bytes / 1e6))} از ${num(Math.round(s.total / 1e6))} مگابایت). برای ادامه دوباره دانلود کنید.`
        : "مدل آفلاین هنوز دانلود نشده است. پس از دانلود، رایان بدون اینترنت هم (با کیفیت کمتر) در همین مرورگر پاسخ می‌دهد.";
    dl.hidden = s.cached;
    rm.hidden = !s.bytes;
    test.hidden = !s.cached;
  };
  dl.onclick = async () => {
    ac = new AbortController();
    dl.disabled = true;
    cancel.hidden = false;
    meter.hidden = false;
    offOut.replaceChildren();
    try {
      await local.download((p) => {
        (meter.firstChild as HTMLElement).style.width = `${(p.got / p.total) * 100}%`;
        offStatus.textContent = `در حال دانلود: ${num(Math.round(p.got / 1e6))} از ${num(Math.round(p.total / 1e6))} مگابایت`;
      }, ac.signal);
      offOut.replaceChildren(alertBox("مدل آفلاین ذخیره شد.", "ok"));
    } catch (e) {
      offOut.replaceChildren(alertBox(ac.signal.aborted ? "دانلود لغو شد؛ بخش‌های دانلودشده نگه داشته شدند." : "دانلود ناموفق بود: " + errorMessage(e)));
    } finally {
      dl.disabled = false;
      cancel.hidden = true;
      meter.hidden = true;
      await refreshOff();
    }
  };
  cancel.onclick = () => ac?.abort();
  rm.onclick = async () => {
    await local.removeCached();
    offOut.replaceChildren(alertBox("مدل از این دستگاه حذف شد.", "ok"));
    await refreshOff();
  };
  test.onclick = async () => {
    test.disabled = true;
    const ans = h("p", { class: "prose" }, "بارگذاری مدل…");
    offOut.replaceChildren(ans);
    try {
      await local.chat([{ role: "user", content: "در یک جمله خودت را معرفی کن." }], { onText: (t) => (ans.textContent = t), maxTokens: 80 });
    } catch (e) {
      ans.replaceWith(alertBox(errorMessage(e)));
    } finally {
      test.disabled = false;
    }
  };
  const offline = h(
    "section",
    { class: "card stack" },
    h("h2", {}, "📴 مدل آفلاین در مرورگر"),
    offStatus,
    meter,
    h("div", { class: "row" }, dl, cancel, test, rm),
    offOut,
  );
  void refreshOff();

  // usage + data
  const stats = h("div", { class: "grid stats" });
  const dataOut = h("div");
  const exp = h("button", { type: "button", class: "btn" }, "⬇ خروجی همهٔ گفت‌وگوها (zip)");
  const expJson = h("button", { type: "button", class: "btn" }, "⬇ دریافت همهٔ داده‌های من (JSON)");
  const delAll = h("button", { type: "button", class: "btn btn-danger" }, "حذف همهٔ گفت‌وگوها");
  const quotaBox = h("div", { class: "muted small" });
  expJson.onclick = async () => {
    expJson.disabled = true;
    try {
      const d = await api<{ conversations: unknown[]; memories: unknown[] }>("GET", "/me/export");
      saveBlob(`rayan-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(d, null, 2), "application/json");
      dataOut.replaceChildren(alertBox(`${num(d.conversations.length)} گفت‌وگو و ${num(d.memories.length)} خاطره در فایل JSON ذخیره شد.`, "ok"));
    } catch (e) {
      dataOut.replaceChildren(alertBox(errorMessage(e)));
    } finally {
      expJson.disabled = false;
    }
  };
  exp.onclick = async () => {
    exp.disabled = true;
    try {
      const list = (await api<{ conversations: { id: string; title: string }[] }>("GET", "/conversations")).conversations;
      const files = [];
      for (const c of list) {
        const r = await api<{ messages: any[] }>("GET", `/conversations/${c.id}`);
        files.push({ name: `${c.title.replace(/[\\/:*?"<>|]+/g, " ").slice(0, 50)}-${c.id.slice(0, 6)}.md`, data: chatToMarkdown(c.title, r.messages) });
      }
      saveBlob("rayan-chats.zip", makeZip(files) as BlobPart, "application/zip");
      dataOut.replaceChildren(alertBox(`${num(files.length)} گفت‌وگو در فایل zip ذخیره شد.`, "ok"));
    } catch (e) {
      dataOut.replaceChildren(alertBox(errorMessage(e)));
    } finally {
      exp.disabled = false;
    }
  };
  delAll.onclick = async () => {
    if (!confirm("همهٔ گفت‌وگوهای شما برای همیشه حذف شود؟")) return;
    try {
      const r = await api<{ deleted: number }>("DELETE", "/conversations");
      dataOut.replaceChildren(alertBox(`${num(r.deleted)} گفت‌وگو حذف شد.`, "ok"));
    } catch (e) {
      dataOut.replaceChildren(alertBox(errorMessage(e)));
    }
  };
  try {
    const s = (await api<{ stats: any }>("GET", "/me/stats")).stats;
    for (const [k, v] of [
      ["گفت‌وگو", num(s.conversations)],
      ["پیام شما", num(s.messages)],
      ["پاسخ رایان", num(s.answers)],
      ["بازخورد", num(s.feedback)],
      ["عضو از", date(s.since)],
    ])
      stats.append(h("div", { class: "card center" }, h("b", {}, v), h("div", { class: "muted small" }, k)));
  } catch {
    /* stats optional */
  }
  try {
    const q = (await api<{ quota: { used: number; limit: number; remaining: number; resets_at: number } }>("GET", "/me/quota")).quota;
    const at = new Date(q.resets_at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
    quotaBox.textContent = q.remaining > 0
      ? `سهمیهٔ رایگان هوش مصنوعی امروز (مشترک میان همهٔ کاربران): ${num(q.remaining)} از ${num(q.limit)} باقی مانده؛ ساعت ${at} (به وقت دستگاه شما) دوباره پر می‌شود.`
      : `سهمیهٔ رایگان هوش مصنوعی امروز تمام شده؛ ساعت ${at} (به وقت دستگاه شما) دوباره پر می‌شود.`;
  } catch {
    /* quota optional */
  }
  const data = h("section", { class: "card stack" }, h("h2", {}, "مصرف و داده‌های من"), h("p", { class: "muted" }, me.user.email), stats, quotaBox, h("div", { class: "row" }, exp, expJson, delAll), dataOut);

  out.append(persona, memorySection(), assistantsSection(), projectsSection(), theme, offline, data, localDataSection(), deleteAccountSection(me));
  applyTheme();
}


// ---------- memory (what RAYAN remembers about the user; view / add / edit / delete) ----------
function memorySection(): HTMLElement {
  const list = h("div", { class: "stack" });
  const out = h("div");
  const input = h("textarea", { rows: 2, maxlength: 300, placeholder: "مثلاً: من برنامه‌نویس هستم و پاسخ‌های کوتاه می‌خواهم" });
  const add = h("button", { type: "button", class: "btn btn-primary" }, "افزودن به حافظه");
  const wipe = h("button", { type: "button", class: "btn btn-danger btn-small" }, "پاک کردن کل حافظه");
  type Mem = { id: string; content: string; updated_at: number };
  const paint = (ms: Mem[]) => {
    wipe.hidden = !ms.length;
    list.replaceChildren(...(ms.length ? [] : [h("p", { class: "muted" }, "حافظه خالی است.")]));
    for (const m of ms) {
      const text = h("textarea", { rows: 2, maxlength: 300, "aria-label": "متن حافظه" });
      text.value = m.content;
      const save = h("button", { type: "button", class: "btn btn-small" }, "ذخیره");
      const del = h("button", { type: "button", class: "btn btn-ghost btn-small btn-danger" }, "حذف");
      save.onclick = () =>
        withBusy(save, out, async () => {
          if (!text.value.trim()) throw new Error("متن حافظه خالی است.");
          await api("PATCH", `/memories/${m.id}`, { content: text.value.trim() });
          out.replaceChildren(alertBox("ذخیره شد.", "ok"));
        });
      del.onclick = () =>
        withBusy(del, out, async () => {
          await api("DELETE", `/memories/${m.id}`);
          await load();
        });
      list.append(h("div", { class: "card-row stack" }, text, h("div", { class: "row" }, save, del)));
    }
  };
  const load = async () => {
    try {
      paint((await api<{ memories: Mem[] }>("GET", "/memories")).memories);
    } catch (e) {
      out.replaceChildren(alertBox(errorMessage(e)));
    }
  };
  add.onclick = () =>
    withBusy(add, out, async () => {
      if (!input.value.trim()) throw new Error("چیزی بنویسید.");
      await api("POST", "/memories", { content: input.value.trim() });
      input.value = "";
      await load();
    });
  wipe.onclick = async () => {
    if (!confirm("کل حافظهٔ رایان درباره‌ی شما پاک شود؟")) return;
    await api("DELETE", "/memories").catch((e) => out.replaceChildren(alertBox(errorMessage(e))));
    await load();
  };
  void load();
  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, "🧠 حافظه"),
    h("p", { class: "muted" }, "چیزهایی که می‌خواهید رایان در همهٔ گفت‌وگوها دربارهٔ شما بداند. فقط همین‌جا و به دست خودتان اضافه، ویرایش یا حذف می‌شود."),
    list,
    input,
    h("div", { class: "row" }, add, wipe),
    out,
  );
}

// ---------- projects (folders with their own instructions) ----------
function projectsSection(): HTMLElement {
  const list = h("div", { class: "stack" });
  const out = h("div");
  const name = h("input", { maxlength: 60, placeholder: "نام پروژه، مثلاً: پایان‌نامه" });
  const ins = h("textarea", { rows: 3, maxlength: 2000, placeholder: "دستور اختصاصی پروژه (اختیاری) — در همهٔ گفت‌وگوهای این پروژه اعمال می‌شود" });
  const add = h("button", { type: "button", class: "btn btn-primary" }, "ساخت پروژه");
  type Proj = { id: string; name: string; instructions: string; conversations: number };
  const load = async () => {
    try {
      const ps = (await api<{ projects: Proj[] }>("GET", "/projects")).projects;
      list.replaceChildren(...(ps.length ? [] : [h("p", { class: "muted" }, "هنوز پروژه‌ای ندارید.")]));
      for (const p of ps) {
        const n = h("input", { maxlength: 60, value: p.name, "aria-label": "نام پروژه" });
        const t = h("textarea", { rows: 3, maxlength: 2000, "aria-label": "دستور پروژه" });
        t.value = p.instructions;
        const save = h("button", { type: "button", class: "btn btn-small" }, "ذخیره");
        const del = h("button", { type: "button", class: "btn btn-ghost btn-small btn-danger" }, "حذف پروژه");
        save.onclick = () =>
          withBusy(save, out, async () => {
            await api("PATCH", `/projects/${p.id}`, { name: n.value.trim() || p.name, instructions: t.value });
            out.replaceChildren(alertBox("ذخیره شد.", "ok"));
          });
        del.onclick = async () => {
          if (!confirm(`پروژهٔ «${p.name}» حذف شود؟ گفت‌وگوهایش می‌مانند.`)) return;
          await api("DELETE", `/projects/${p.id}`).catch((e) => out.replaceChildren(alertBox(errorMessage(e))));
          await load();
        };
        list.append(h("div", { class: "card-row stack" }, h("p", { class: "muted small" }, `${num(p.conversations)} گفت‌وگو`), n, t, h("div", { class: "row" }, save, del)));
      }
    } catch (e) {
      out.replaceChildren(alertBox(errorMessage(e)));
    }
  };
  add.onclick = () =>
    withBusy(add, out, async () => {
      if (!name.value.trim()) throw new Error("نام پروژه را بنویسید.");
      await api("POST", "/projects", { name: name.value.trim(), instructions: ins.value.trim() });
      name.value = ins.value = "";
      await load();
    });
  void load();
  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, "📁 پروژه‌ها"),
    h("p", { class: "muted" }, "گفت‌وگوها را در پروژه گروه‌بندی کنید و برای هر پروژه دستور اختصاصی بگذارید. در صفحهٔ گفت‌وگو، پروژه را از بالای فهرست انتخاب کنید؛ گفت‌وگوی تازه در همان پروژه ساخته می‌شود."),
    list,
    name,
    ins,
    h("div", { class: "row" }, add),
    out,
  );
}

// ---------- custom assistants (user-made roles; shown on the chat welcome screen next to the built-in ones) ----------
function assistantsSection(): HTMLElement {
  type Mine = { id: string; icon: string; name: string; desc: string; prompt: string; hint: string; custom?: boolean };
  const list = h("div", { class: "stack" });
  const out = h("div");
  const icon = h("input", { maxlength: 8, value: "🤖", "aria-label": "نماد", class: "assist-icon-input" });
  const name = h("input", { maxlength: 30, placeholder: "نام دستیار، مثلاً: مربی ورزش" });
  const desc = h("input", { maxlength: 80, placeholder: "توضیح یک‌خطی (اختیاری)" });
  const prompt = h("textarea", { rows: 4, maxlength: 400, placeholder: "نقش و رفتار دستیار را بنویسید (حداقل ۱۰ نویسه) — مثلاً: «تو مربی ورزشی هستی که برنامهٔ تمرین ساده و ایمن می‌دهی…»" });
  const add = h("button", { type: "button", class: "btn btn-primary" }, "ساخت دستیار");
  const load = async () => {
    try {
      const mine = (await api<{ assistants: Mine[] }>("GET", "/assistants")).assistants.filter((a) => a.custom);
      list.replaceChildren(...(mine.length ? [] : [h("p", { class: "muted" }, "هنوز دستیار شخصی نساخته‌اید.")]));
      for (const a of mine) {
        const i = h("input", { maxlength: 8, value: a.icon, "aria-label": "نماد", class: "assist-icon-input" });
        const n = h("input", { maxlength: 30, value: a.name, "aria-label": "نام" });
        const d = h("input", { maxlength: 80, value: a.desc, "aria-label": "توضیح" });
        const t = h("textarea", { rows: 4, maxlength: 400, "aria-label": "دستور دستیار" });
        t.value = a.prompt;
        const save = h("button", { type: "button", class: "btn btn-small" }, "ذخیره");
        const del = h("button", { type: "button", class: "btn btn-ghost btn-small btn-danger" }, "حذف");
        save.onclick = () =>
          withBusy(save, out, async () => {
            await api("PUT", `/assistants/custom/${a.id}`, { icon: i.value.trim() || "🤖", name: n.value.trim(), desc: d.value.trim(), prompt: t.value.trim(), hint: a.hint });
            out.replaceChildren(alertBox("ذخیره شد.", "ok"));
          });
        del.onclick = async () => {
          if (!confirm(`دستیار «${a.name}» حذف شود؟ گفت‌وگوهای قبلی می‌مانند ولی نقش دیگر اعمال نمی‌شود.`)) return;
          await api("DELETE", `/assistants/custom/${a.id}`).catch((e) => out.replaceChildren(alertBox(errorMessage(e))));
          await load();
        };
        const share = h("button", { type: "button", class: "btn btn-ghost btn-small", title: "کدی که می‌توانید برای دیگران بفرستید" }, "کپی کد اشتراک");
        share.onclick = async () => {
          const code = encodeAssistantShare({ icon: a.icon, name: a.name, desc: a.desc, prompt: a.prompt });
          try {
            await navigator.clipboard.writeText(code);
            out.replaceChildren(alertBox("کد اشتراک کپی شد؛ برای دوستتان بفرستید تا در «وارد کردن از کد» بگذارد.", "ok"));
          } catch {
            out.replaceChildren(alertBox("کپی خودکار ممکن نشد؛ این کد را دستی کپی کنید: " + code));
          }
        };
        list.append(h("div", { class: "card-row stack" }, h("div", { class: "row" }, i, n), d, t, h("div", { class: "row" }, save, share, del)));
      }
    } catch (e) {
      out.replaceChildren(alertBox(errorMessage(e)));
    }
  };
  add.onclick = () =>
    withBusy(add, out, async () => {
      if (!name.value.trim()) throw new Error("نام دستیار را بنویسید.");
      if (prompt.value.trim().length < 10) throw new Error("دستور دستیار حداقل ۱۰ نویسه باشد.");
      await api("POST", "/assistants/custom", { icon: icon.value.trim() || "🤖", name: name.value.trim(), desc: desc.value.trim(), prompt: prompt.value.trim() });
      name.value = desc.value = prompt.value = "";
      out.replaceChildren(alertBox("دستیار ساخته شد؛ در صفحهٔ خوش‌آمد گفت‌وگو می‌بینیدش.", "ok"));
      await load();
    });
  const codeIn = h("input", { dir: "ltr", placeholder: "کد اشتراک دستیار (RAYAN-ASSISTANT:…)", "aria-label": "کد اشتراک دستیار" });
  const fill = h("button", { type: "button", class: "btn btn-small" }, "وارد کردن از کد");
  fill.onclick = () => {
    const d = decodeAssistantShare(codeIn.value);
    if (!d) return void out.replaceChildren(alertBox("این کد معتبر نیست. کد کامل را که با RAYAN-ASSISTANT: شروع می‌شود بچسبانید."));
    icon.value = d.icon;
    name.value = d.name;
    desc.value = d.desc;
    prompt.value = d.prompt;
    codeIn.value = "";
    out.replaceChildren(alertBox("فرم پر شد. دستور را بخوانید و اگر موافقید «ساخت دستیار» را بزنید.", "ok"));
  };
  void load();
  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, "🤖 دستیارهای من"),
    h("p", { class: "muted" }, "تا ۸ دستیار با نقش و دستور اختصاصی خودتان بسازید. در صفحهٔ گفت‌وگو کنار دستیارهای آماده دیده می‌شوند و نقششان در تمام آن گفت‌وگو اعمال می‌شود."),
    list,
    h("div", { class: "row" }, codeIn, fill),
    h("div", { class: "row" }, icon, name),
    desc,
    prompt,
    h("div", { class: "row" }, add),
    out,
  );
}


// ---------- delete my account (permanent; email retyped + password for password accounts) ----------
/** «داده‌های این مرورگر»: counts what is kept in localStorage and lets the user wipe chosen groups (the server account is untouched). */
function localDataSection(): HTMLElement {
  const list = h("div", { class: "stack" });
  const note = h("p", { class: "muted small", role: "status" });
  const boxes = new Map<Category, HTMLInputElement>();
  const refresh = () => {
    const counts = summarizeLocalData(localStorage);
    for (const [cat, label] of CATEGORY_LABELS) {
      const box = boxes.get(cat);
      if (box) box.nextElementSibling!.textContent = `${label} (${num(counts[cat])})`;
    }
  };
  for (const [cat, label] of CATEGORY_LABELS) {
    const box = h("input", { type: "checkbox", id: "ld-" + cat }) as HTMLInputElement;
    boxes.set(cat, box);
    list.append(h("label", { class: "row", for: "ld-" + cat }, box, h("span", {}, label)));
  }
  const btn = h("button", { type: "button", class: "btn btn-danger" }, "پاک کردن موارد انتخاب‌شده");
  btn.onclick = () => {
    const chosen = [...boxes].filter(([, b]) => b.checked).map(([c]) => c);
    if (!chosen.length) {
      note.textContent = "ابتدا دست‌کم یک مورد را انتخاب کنید.";
      return;
    }
    if (!confirm("موارد انتخاب‌شده فقط از همین مرورگر پاک می‌شوند و بازگشت ندارند. ادامه می‌دهید؟")) return;
    const n = clearLocalData(localStorage, chosen);
    note.textContent = `${num(n)} مورد از این مرورگر پاک شد.` + (chosen.includes("prefs") ? " صفحه دوباره بارگذاری می‌شود…" : "");
    boxes.forEach((b) => (b.checked = false));
    refresh();
    if (chosen.includes("prefs")) setTimeout(() => location.reload(), 900);
  };
  refresh();
  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, "🧹 داده‌های این مرورگر"),
    h("p", { class: "muted small" }, "پیش‌نویس‌ها، نشانک‌ها، بایگانی و تنظیمات ظاهر فقط روی همین دستگاه ذخیره می‌شوند. با این بخش می‌توانید آن‌ها را پاک کنید؛ حساب و گفت‌وگوهای شما در سرور دست‌نخورده می‌ماند و مدل آفلاین دانلودشده هم پاک نمی‌شود."),
    list,
    h("div", { class: "row" }, btn),
    note,
  );
}

function deleteAccountSection(me: Me): HTMLElement {
  const out = h("div");
  const email = h("input", { type: "email", autocomplete: "off", placeholder: me.user.email, dir: "ltr", "aria-label": "ایمیل حساب برای تأیید" });
  const pass = h("input", { type: "password", autocomplete: "current-password", maxlength: 128, dir: "ltr", "aria-label": "رمز عبور" });
  const btn = h("button", { type: "button", class: "btn btn-danger" }, "حذف همیشگی حساب من");
  btn.onclick = () =>
    withBusy(btn, out, async () => {
      if (email.value.trim().toLowerCase() !== me.user.email.toLowerCase()) throw new Error("برای تأیید، ایمیل حساب را دقیقاً وارد کنید.");
      if (!confirm("حساب و همهٔ گفت‌وگوها، حافظه‌ها، پروژه‌ها و دستیارهای شما برای همیشه حذف می‌شود و قابل بازگشت نیست. ادامه می‌دهید؟")) return;
      await api("POST", "/me/delete", { confirm_email: email.value.trim(), ...(pass.value ? { password: pass.value } : {}) });
      clearMe();
      navigate("#/");
    });
  return h(
    "section",
    { class: "card stack" },
    h("h2", {}, "⚠️ حذف حساب"),
    h("p", { class: "muted small" }, "حساب شما و همهٔ داده‌هایتان (گفت‌وگوها، حافظه، پروژه‌ها، دستیارها، پیوست‌ها) برای همیشه پاک می‌شود. پیش از آن می‌توانید با دکمهٔ «دریافت همهٔ داده‌های من» نسخهٔ پشتیبان بگیرید."),
    h("p", { class: "muted small" }, "یادداشت حریم خصوصی: ایمیل، گفت‌وگوها، حافظه و دستیارهای شما پاک می‌شوند. فقط ردپای حسابرسی امنیتی (شناسهٔ داخلی کاربر، نوع رویداد، زمان و وضعیت؛ بدون ایمیل و بدون متن گفت‌وگو) در یک زنجیرهٔ هش‌دار فقط‌افزودنی می‌ماند تا دستکاری در سوابق قابل تشخیص باشد؛ پس از حذف حساب دیگر به هیچ پروفایلی وصل نیست."),
    h("label", {}, "ایمیل حساب (برای تأیید)", email),
    h("label", {}, "رمز عبور (اگر با گوگل وارد شده‌اید خالی بگذارید)", pass),
    btn,
    out,
  );
}
