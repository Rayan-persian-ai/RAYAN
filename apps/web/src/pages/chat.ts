/**
 * RAYAN chat — parity with the old Space's chat.html/chat.js on the Worker + D1 stack:
 * conversation history (search / rename / delete / delete-all), streaming answers with stop,
 * regenerate and edit-message, web search (Persian Wikipedia) with sources, «تفکر عمیق»,
 * image generation (Pollinations), voice input + read-aloud, emoji picker, Markdown with code
 * highlighting / copy / download / live HTML preview / zip / Word / PDF, clarifying question boxes,
 * 👍/👎 feedback, share links, Markdown export, keyboard shortcuts, support inbox, and the in-browser
 * offline model (wllama + Gemma 3 1B) as a manual engine or automatic fallback.
 */
import { assistantToSend, roleOf, type AssistantOpt } from "../assistants";
import { dayGroup, GROUP_LABEL, type DayGroup } from "../history-groups";
import { loadDraft, saveDraft } from "../drafts";
import { MIN_QUERY, normalizeFa, searchMessages, stepHit, type Hit } from "../chat-search";
import { addTemplate, insertTemplate, loadTemplates, removeTemplate } from "../templates";
import { loadArchive, partitionArchived, pruneArchive, setArchived } from "../archive";
import { loadSent, mayStep, pushSent, stepSent } from "../input-history";
import { farFromBottom } from "../scroll-jump";
import { composeStats } from "../compose-stats";
import { isBookmarked, loadBookmarks, pruneBookmarks, removeBookmark, toggleBookmark } from "../bookmarks";
import { insertQuote, quoteBlock } from "../quote";
import { filterTemplates, slashQuery, stepIndex } from "../slash";
import { rememberConv, resumeTarget } from "../last-conv";
import { statsLabel, threadStats } from "../thread-stats";
import { loadSendKey, shouldSend } from "../send-key";
import { branchInfo, mergeAtts, stepBranch } from "../branches";
import { collapsedLines, lineCount, loadCollapse } from "../code-collapse";
import { loadTitleNotice, noticeTitle, stripNotice } from "../tab-title";
import { stepVersion, versionInfo } from "../versions";
import type { Me } from "../api";
import { api, ApiError, apiStream } from "../api";
import { markdownToDocx } from "../docx";
import * as local from "../local-llm";
import { extractPdfText, PDF_MAX_BYTES } from "../pdf-text";
import { highlight, plainText, renderMarkdown, type CodeFile, type Question } from "../markdown";
import { loadFollow, shouldFollow } from "../follow";
import { readSse } from "../sse";
import { alertBox, errorMessage, h, num } from "../ui";
import { makeZip } from "../zip";

interface Msg {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta: Record<string, any> | null;
  rating: number | null;
}
interface Conv {
  id: string;
  title: string;
  share_id: string | null;
  updated_at: number;
  pinned_at?: number | null;
  project_id?: string | null;
}
interface ModelOpt {
  id: string;
  label: string;
  desc: string;
  vision: boolean;
}
interface ProjectOpt {
  id: string;
  name: string;
  instructions: string;
}
interface Att {
  id: string;
  kind: "text" | "image";
  name: string;
}

const MAX_ATTACH = 4;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|xml|html?|css|js|jsx|ts|tsx|py|java|c|cpp|h|cs|go|rs|php|rb|sql|sh|yaml|yml|toml|ini|log|srt)$/i;

/** Shrinks an image in the browser until its JPEG is small enough for the server (≤ ~400 KB). */
async function downscaleImage(file: File): Promise<{ data: string; mime: "image/jpeg" }> {
  const bmp = await createImageBitmap(file);
  let max = 1280;
  for (let attempt = 0; attempt < 6; attempt++) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(bmp.width * k));
    cv.height = Math.max(1, Math.round(bmp.height * k));
    const g = cv.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(bmp, 0, 0, cv.width, cv.height);
    const url = cv.toDataURL("image/jpeg", attempt < 3 ? 0.82 : 0.65);
    const data = url.slice(url.indexOf(",") + 1);
    if (Math.floor((data.length * 3) / 4) <= 380_000) return { data, mime: "image/jpeg" };
    max = Math.round(max * 0.75);
  }
  throw new Error("تصویر خیلی بزرگ است؛ تصویر کوچک‌تری انتخاب کنید.");
}

const LS = "rayan.chat.settings.v1";
const S: { search: boolean; deep: boolean; image: boolean; size: string; engine: "server" | "local"; side: boolean; model: string; project: string } = Object.assign(
  { search: true, deep: false, image: false, size: "square", engine: "server", side: true, model: "auto", project: "" },
  JSON.parse(localStorage.getItem(LS) ?? "{}"),
);
const saveS = () => localStorage.setItem(LS, JSON.stringify(S));

const EMOJI = "😊 😂 🥰 😍 🤔 😎 🙏 👍 👏 🎉 ❤️ 🔥 ✨ 🌹 🌙 ☀️ 🌧️ 📚 💡 🧠 💻 📱 🎨 🎵 ⚽ 🍵 🍎 🚀 ✅ ❌ ⚠️ 🇮🇷".split(" ");
const SHORTCUTS: [string, string][] = [
  ["Ctrl + Shift + O", "گفت‌وگوی جدید"],
  ["Ctrl + K", "جست‌وجو در گفت‌وگوها"],
  ["Ctrl + Shift + S", "باز/بسته کردن نوار کناری"],
  ["Ctrl + Shift + C", "کپی آخرین پاسخ"],
  ["Ctrl + Shift + E", "خروجی Markdown گفت‌وگو"],
  ["Ctrl + Shift + F", "جست‌وجو در همین گفت‌وگو (Enter بعدی · Shift+Enter قبلی)"],
  ["❝ · ⭐", "زیر هر پاسخ: نقل‌قول متن انتخاب‌شده در کادر پیام · نشانک‌کردن پاسخ"],
  ["/", "رفتن به کادر پیام"],
  ["Enter · Shift + Enter", "ارسال · خط جدید (در تنظیمات می‌توانید Ctrl+Enter را برای ارسال بگذارید)"],
  ["Esc", "توقف پاسخ / بستن پنجره"],
  ["?", "نمایش میان‌برها"],
];

const SpeechRec: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
const safeName = (s: string) => (s || "rayan-chat").replace(/[\\/:*?"<>|\n\r]+/g, " ").trim().slice(0, 60) || "rayan-chat";

let titleWatch = false;
export function saveBlob(name: string, data: BlobPart, type: string) {
  const a = h("a", { href: URL.createObjectURL(new Blob([data], { type })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
}

export function chatToMarkdown(title: string, msgs: Msg[]): string {
  return (
    `# ${title}\n\n` +
    msgs
      .map((m) => `**${m.role === "user" ? "شما" : "رایان"}:**\n\n${m.meta?.image ? `![${m.meta.image.prompt}](${m.meta.image.url})` : m.content}`)
      .join("\n\n---\n\n") +
    "\n"
  );
}

export async function renderChat(main: HTMLElement, me: Me) {
  main.classList.add("chat-main");
  let convs: Conv[] = [];
  let currentId: string | null = null;
  let msgs: Msg[] = [];
  let busy = false;
  let abort: AbortController | null = null;
  let filter = "";
  let archivedIds: string[] = loadArchive(localStorage);
  let showArchived = false;
  let localReady = false;

  // ---------- layout ----------
  const status = h("div", { class: "status", role: "status" });
  const setStatus = (s: string, err = false) => {
    status.textContent = s;
    status.classList.toggle("err", err);
  };
  const histSearch = h("input", { type: "search", placeholder: "جست‌وجو در گفت‌وگوها…", "aria-label": "جست‌وجو در گفت‌وگوها" });
  const histList = h("nav", { class: "hist", "aria-label": "گفت‌وگوها" });
  const projSel = h("select", { "aria-label": "پروژه", class: "small-select proj-sel", hidden: true, title: "گفت‌وگوهای یک پروژه را ببینید؛ گفت‌وگوی تازه در آن پروژه ساخته می‌شود" }, h("option", { value: "" }, "همهٔ گفت‌وگوها"));
  const newBtn = h("button", { type: "button", class: "btn btn-primary btn-block", title: "Ctrl+Shift+O" }, "＋ گفت‌وگوی جدید");
  const imgSideBtn = h("button", { type: "button", class: "btn btn-ghost btn-block" }, "🎨 ساخت تصویر");
  const archBtn = h("button", { type: "button", class: "btn btn-ghost btn-small", "aria-pressed": "false", title: "گفت‌وگوهای بایگانی‌شده (فقط در همین مرورگر)" }, "📦 بایگانی");
  const bmBtn = h("button", { type: "button", class: "btn btn-ghost btn-small", title: "پاسخ‌های نشانک‌شده (فقط در همین مرورگر)" }, "⭐ نشانک‌ها");
  const clearAll = h("button", { type: "button", class: "btn btn-ghost btn-small btn-danger" }, "پاک کردن همه");
  const keysBtn = h("button", { type: "button", class: "btn btn-ghost btn-small" }, "میان‌برها");
  const supBtn = h("button", { type: "button", class: "btn btn-ghost btn-small" }, "پشتیبانی");
  const isMobile = () => matchMedia("(max-width: 860px)").matches;
  const sideClose = h("button", { type: "button", class: "icon-btn side-close", "aria-label": "بستن نوار کناری" }, "✕");
  const side = h(
    "aside",
    { class: "side" },
    sideClose,
    newBtn,
    imgSideBtn,
    projSel,
    histSearch,
    histList,
    h("div", { class: "side-foot" }, archBtn, bmBtn, supBtn, keysBtn, h("a", { class: "btn btn-ghost btn-small", href: "#/settings" }, "تنظیمات"), clearAll),
  );
  const toggleSide = h("button", { type: "button", class: "btn btn-ghost btn-small", title: "نوار کناری (Ctrl+Shift+S)", "aria-label": "نوار کناری" }, "☰");
  const title = h("h1", { class: "chat-title" }, "گفت‌وگو با رایان");
  const roleTag = h("span", { class: "badge", hidden: true });
  const statsTag = h("span", { class: "meta-tag stats-tag", hidden: true, title: "آمار این گفت‌وگو (پیام‌ها، واژه‌ها، زمان تقریبی مطالعه)" });
  const shareBtn = h("button", { type: "button", class: "btn btn-ghost btn-small", hidden: true }, "اشتراک‌گذاری");
  const exportBtn = h("button", { type: "button", class: "btn btn-ghost btn-small", hidden: true, title: "Ctrl+Shift+E" }, "خروجی Markdown");
  const findBtn = h("button", { type: "button", class: "btn btn-ghost btn-small", hidden: true, title: "جست‌وجو در همین گفت‌وگو (Ctrl+Shift+F)", "aria-label": "جست‌وجو در گفت‌وگو" }, "🔍");
  const top = h("div", { class: "chat-top" }, toggleSide, title, roleTag, statsTag, h("div", { class: "row" }, findBtn, shareBtn, exportBtn));
  const findInput = h("input", { type: "search", maxlength: 100, placeholder: "جست‌وجو در پیام‌های این گفت‌وگو…", "aria-label": "جست‌وجو در گفت‌وگو" });
  const findCount = h("span", { class: "find-count", role: "status", "aria-live": "polite" });
  const findPrev = h("button", { type: "button", class: "icon-btn", title: "نتیجهٔ قبلی", "aria-label": "نتیجهٔ قبلی" }, "›");
  const findNext = h("button", { type: "button", class: "icon-btn", title: "نتیجهٔ بعدی", "aria-label": "نتیجهٔ بعدی" }, "‹");
  const findClose = h("button", { type: "button", class: "icon-btn", title: "بستن (Esc)", "aria-label": "بستن جست‌وجو" }, "✕");
  const findBar = h("div", { class: "find-bar", hidden: true }, findInput, findCount, findPrev, findNext, findClose);

  const thread = h("div", { class: "thread", role: "log", "aria-live": "polite" });
  const welcome = h(
    "div",
    { class: "welcome" },
    h("img", { src: "/brand/orb.png", alt: "", width: 96, height: 96, class: "welcome-orb" }),
    h("h2", {}, `سلام ${me.user.display_name ?? ""}! امروز چه کمکی از دستم برمی‌آید؟`),
  );
  const chips = h("div", { class: "chips welcome-chips" });
  for (const [label, q, img] of [
    ["✍️ یک ایمیل اداری بنویس", "یک ایمیل اداری کوتاه و مؤدبانه برای درخواست مرخصی یک‌روزه بنویس.", false],
    ["💻 یک صفحهٔ وب بساز", "یک صفحهٔ فرود ساده و زیبا برای یک کافه به فارسی بساز.", false],
    ["📊 جدول مقایسه", "تفاوت‌های انرژی خورشیدی و بادی را در یک جدول مقایسه کن.", false],
    ["🎨 ساخت تصویر", "منظرهٔ کویر لوت در غروب با شترها", true],
  ] as [string, string, boolean][]) {
    chips.append(
      h("button", {
        type: "button",
        class: "btn btn-ghost btn-small",
        onclick: () => {
          setImageMode(img);
          void ask(q);
        },
      }, label),
    );
  }
  welcome.append(chips);
  let assistants: AssistantOpt[] = [];
  let picked: AssistantOpt | null = null;
  const assistRow = h("div", { class: "assist-row" });
  const assistBox = h("div", { class: "assist-box", hidden: true }, h("p", { class: "muted small" }, "یا با یک دستیار آماده شروع کنید"), assistRow);
  welcome.append(assistBox);
  const roleBar = h("div", { class: "role-bar", hidden: true });
  const jumpBtn = h("button", { type: "button", class: "btn btn-ghost btn-small jump-btn", hidden: true, title: "رفتن به آخرین پیام", "aria-label": "رفتن به آخرین پیام" }, "⬇ آخرین پیام");
  const scroll = h("div", { class: "scroll" }, welcome, thread, jumpBtn);
  const updateJump = () => {
    jumpBtn.hidden = !(msgs.length && farFromBottom(scroll.scrollHeight, scroll.scrollTop, scroll.clientHeight));
  };
  scroll.addEventListener("scroll", updateJump, { passive: true });
  jumpBtn.onclick = () => {
    scroll.scrollTo({ top: scroll.scrollHeight, behavior: "smooth" });
    jumpBtn.hidden = true;
  };

  const input = h("textarea", { rows: 1, maxlength: 4000, placeholder: "پیام خود را بنویسید…", "aria-label": "پیام" });
  const send = h("button", { type: "submit", class: "btn btn-primary", disabled: true }, "ارسال");
  const stop = h("button", { type: "button", class: "btn btn-danger", hidden: true }, "■ توقف");
  const tSearch = h("button", { type: "button", class: "toggle", "aria-pressed": String(S.search), title: "جست‌وجو در ویکی‌پدیای فارسی برای پرسش‌های واقعی" }, "🔎 جست‌وجو");
  const tDeep = h("button", { type: "button", class: "toggle", "aria-pressed": String(S.deep), title: "پاسخ دقیق‌تر و مفصل‌تر" }, "🧠 تفکر عمیق");
  const tImage = h("button", { type: "button", class: "toggle", "aria-pressed": String(S.image) }, "🎨 ساخت تصویر");
  const imgSize = h(
    "select",
    { "aria-label": "اندازهٔ تصویر", class: "small-select" },
    h("option", { value: "square" }, "مربع"),
    h("option", { value: "wide" }, "افقی"),
    h("option", { value: "tall" }, "عمودی"),
  );
  imgSize.value = S.size;
  const engineSel = h(
    "select",
    { "aria-label": "موتور پاسخ", class: "small-select", hidden: true },
    h("option", { value: "server" }, "☁️ رایان (سرور)"),
    h("option", { value: "local" }, "📴 آفلاین در مرورگر"),
  );
  const modelSel = h("select", { "aria-label": "مدل", class: "small-select", title: "انتخاب مدل" }, h("option", { value: "auto" }, "رایان"));
  const fileInput = h("input", { type: "file", multiple: true, hidden: true, accept: "image/png,image/jpeg,image/webp,application/pdf,.pdf,text/*,.md,.csv,.json,.js,.ts,.py,.html,.css,.sql,.yaml,.yml,.log,.srt" });
  const attachBtn = h("button", { type: "button", class: "icon-btn", "aria-label": "پیوست فایل یا تصویر", title: "پیوست فایل متنی یا تصویر" }, "📎");
  const attachRow = h("div", { class: "attach-row", hidden: true });
  const tplBtn = h("button", { type: "button", class: "icon-btn", "aria-label": "قالب‌های پیام", title: "قالب‌های پیام: درج یا ذخیرهٔ متن‌های پرکاربرد" }, "📋");
  const emojiBtn = h("button", { type: "button", class: "icon-btn", "aria-label": "شکلک", title: "شکلک" }, "😊");
  const emojiPanel = h("div", { class: "emoji-panel", hidden: true });
  for (const e of EMOJI) emojiPanel.append(h("button", { type: "button" }, e));
  const micBtn = SpeechRec ? h("button", { type: "button", class: "icon-btn", "aria-label": "ورودی صوتی", title: "گفتن به‌جای نوشتن" }, "🎤") : null;
  const usage = h("small", { class: "muted" });
  const counter = h("small", { class: "composer-count muted", "aria-live": "polite" });
  const slashMenu = h("ul", { class: "slash-menu", role: "listbox", "aria-label": "قالب‌های پیام", hidden: true });
  const form = h(
    "form",
    { class: "composer" },
    slashMenu,
    emojiPanel,
    attachRow,
    input,
    fileInput,
    counter,
    h("div", { class: "composer-bar" }, h("div", { class: "row" }, tSearch, tDeep, tImage, imgSize, engineSel, modelSel), h("div", { class: "row" }, attachBtn, tplBtn, emojiBtn, micBtn, send, stop)),
  );
  const disclaimer = h("p", { class: "disclaimer muted" }, "رایان ممکن است اشتباه کند؛ اطلاعات مهم را بررسی کنید.", " ", usage);
  const pane = h("section", { class: "pane" }, top, findBar, scroll, status, roleBar, form, disclaimer);
  const scrim = h("div", { class: "scrim" });
  const shell = h("div", { class: "chat-shell" + (S.side && !isMobile() ? "" : " side-closed") }, side, scrim, pane);
  sideClose.onclick = scrim.onclick = () => shell.classList.add("side-closed");
  main.append(shell);

  const refreshToggles = () => {
    tSearch.setAttribute("aria-pressed", String(S.search));
    tDeep.setAttribute("aria-pressed", String(S.deep));
    tImage.setAttribute("aria-pressed", String(S.image));
    tSearch.hidden = S.image;
    tDeep.hidden = S.image;
    imgSize.hidden = !S.image;
    engineSel.hidden = S.image || !localReady;
    modelSel.hidden = S.image || (S.engine === "local" && localReady);
    attachBtn.hidden = S.image;
    input.placeholder = S.image ? "تصویری که می‌خواهید را توصیف کنید (فارسی یا انگلیسی)…" : "پیام خود را بنویسید…";
  };
  const setImageMode = (v: boolean) => {
    S.image = v;
    saveS();
    refreshToggles();
  };
  tSearch.onclick = () => {
    S.search = !S.search;
    saveS();
    refreshToggles();
  };
  tDeep.onclick = () => {
    S.deep = !S.deep;
    saveS();
    refreshToggles();
  };
  tImage.onclick = () => setImageMode(!S.image);
  imgSideBtn.onclick = () => {
    openChat(null);
    setImageMode(true);
    input.focus();
  };
  imgSize.onchange = () => {
    S.size = imgSize.value;
    saveS();
  };
  engineSel.onchange = () => {
    S.engine = engineSel.value as "server" | "local";
    saveS();
  };
  toggleSide.onclick = () => {
    const open = shell.classList.contains("side-closed");
    shell.classList.toggle("side-closed", !open);
    if (!isMobile()) {
      S.side = open;
      saveS();
    }
  };
  emojiBtn.onclick = () => (emojiPanel.hidden = !emojiPanel.hidden);
  emojiPanel.onclick = (ev) => {
    const b = (ev.target as HTMLElement).closest("button");
    if (!b) return;
    const s = input.selectionStart ?? input.value.length;
    input.value = input.value.slice(0, s) + b.textContent + input.value.slice(input.selectionEnd ?? s);
    input.dispatchEvent(new Event("input"));
    emojiPanel.hidden = true;
    input.focus();
  };
  if (micBtn) {
    let rec: any = null;
    micBtn.onclick = () => {
      if (rec) {
        rec.stop();
        return;
      }
      rec = new SpeechRec();
      rec.lang = "fa-IR";
      rec.interimResults = true;
      const base = input.value ? input.value + " " : "";
      rec.onresult = (e: any) => {
        let t = "";
        for (const r of e.results) t += r[0].transcript;
        input.value = base + t;
        input.dispatchEvent(new Event("input"));
      };
      rec.onerror = (e: any) => setStatus(e.error === "not-allowed" ? "اجازهٔ دسترسی به میکروفون داده نشد." : "ورودی صوتی متوقف شد.", true);
      rec.onend = () => {
        rec = null;
        micBtn.classList.remove("on");
      };
      micBtn.classList.add("on");
      setStatus("در حال گوش دادن… صحبت کنید.");
      rec.start();
    };
  }
  const grow = () => {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 220) + "px";
    send.disabled = !input.value.trim() || busy;
    const st = composeStats(input.value);
    counter.textContent = st.label;
    counter.dataset.level = st.level;
  };
  const draftKey = () => currentId ?? "new";
  input.addEventListener("input", grow);
  input.addEventListener("input", () => saveDraft(localStorage, draftKey(), input.value));
  // «/» menu: a leading slash lists matching message templates (device-only templates)
  let slashItems: ReturnType<typeof loadTemplates> = [];
  let slashSel = -1;
  const closeSlash = () => {
    slashItems = [];
    slashSel = -1;
    slashMenu.hidden = true;
    slashMenu.replaceChildren();
  };
  const pickSlash = (i: number) => {
    const t = slashItems[i];
    if (!t) return;
    closeSlash();
    input.value = t.text;
    input.dispatchEvent(new Event("input"));
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  };
  const paintSlash = () => {
    slashMenu.replaceChildren(
      ...slashItems.map((t, i) => {
        const li = h("li", { role: "option", "aria-selected": String(i === slashSel) }, h("span", { class: "slash-title", dir: "auto" }, t.title), h("span", { class: "slash-hint", dir: "auto" }, t.text.replace(/\s+/g, " ").slice(0, 60)));
        li.onmousedown = (e) => {
          e.preventDefault(); // keep focus in the box
          pickSlash(i);
        };
        return li;
      }),
    );
    slashMenu.hidden = !slashItems.length;
  };
  input.addEventListener("input", () => {
    const q = slashQuery(input.value, input.selectionStart ?? input.value.length);
    if (q === null) return closeSlash();
    slashItems = filterTemplates(loadTemplates(localStorage), q);
    slashSel = slashItems.length ? 0 : -1;
    paintSlash();
  });
  input.addEventListener("blur", closeSlash);
  input.addEventListener("keydown", (ev) => {
    if (slashMenu.hidden || ev.isComposing) return;
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      slashSel = stepIndex(slashSel, ev.key === "ArrowDown" ? 1 : -1, slashItems.length);
      paintSlash();
    } else if ((ev.key === "Enter" || ev.key === "Tab") && !ev.shiftKey && slashSel >= 0) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      pickSlash(slashSel);
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      closeSlash();
    }
  });
  let sent = loadSent(localStorage);
  let sentIdx = -1; // -1: the text being typed; >=0: a recalled earlier message
  let typed = "";
  input.addEventListener("keydown", (ev) => {
    if ((ev.key === "ArrowUp" || ev.key === "ArrowDown") && !ev.isComposing && !ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
      const dir = ev.key === "ArrowUp" ? "up" : "down";
      if (mayStep(dir, input.value, input.selectionStart ?? 0, input.selectionEnd ?? 0, sentIdx >= 0)) {
        const to = stepSent(sent, sentIdx, dir);
        if (to !== null) {
          ev.preventDefault();
          if (sentIdx < 0) typed = input.value;
          sentIdx = to;
          input.value = to < 0 ? typed : sent[to]!;
          const end = dir === "up" ? 0 : input.value.length;
          input.setSelectionRange(end, end);
          grow();
          saveDraft(localStorage, draftKey(), input.value);
        }
      }
      return;
    }
    if (ev.key.length === 1 || ev.key === "Backspace" || ev.key === "Delete") sentIdx = -1; // editing a recalled message makes it a normal draft
    if (shouldSend(loadSendKey(localStorage), ev)) {
      ev.preventDefault();
      form.requestSubmit();
    }
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const q = input.value.trim();
    if (!q || busy) return;
    saveDraft(localStorage, draftKey(), ""); // sent: the draft is gone
    sent = pushSent(localStorage, q);
    sentIdx = -1;
    typed = "";
    input.value = "";
    grow();
    void ask(q);
  });
  stop.onclick = () => abort?.abort();
  newBtn.onclick = () => {
    if (!busy) openChat(null);
    if (isMobile()) shell.classList.add("side-closed");
  };
  histSearch.addEventListener("input", () => {
    filter = histSearch.value.trim();
    void loadConvs();
  });

  const setBusy = (v: boolean) => {
    busy = v;
    send.hidden = v;
    stop.hidden = !v;
    grow();
  };

  // ---------- model picker, projects, attachments ----------
  let models: ModelOpt[] = [];
  let projects: ProjectOpt[] = [];
  let atts: Att[] = [];
  const modelId = () => (models.some((m) => m.id === S.model) ? S.model : "auto");
  modelSel.onchange = () => {
    S.model = modelSel.value;
    saveS();
    const m = models.find((x) => x.id === S.model);
    modelSel.title = m?.desc ?? "انتخاب مدل";
    if (atts.some((a) => a.kind === "image") && m && !m.vision) setStatus("این مدل تصویر را نمی‌فهمد؛ برای پیوست تصویر «رایان» یا یک مدل با فهم تصویر را انتخاب کنید.", true);
  };
  const defaultHint = input.placeholder;
  function pickAssistant(a: AssistantOpt | null) {
    picked = a;
    roleBar.replaceChildren();
    roleBar.hidden = !a;
    input.placeholder = a?.hint ?? defaultHint;
    if (a) {
      const x = h("button", { type: "button", class: "icon-btn", "aria-label": "حذف دستیار", title: "بدون دستیار" }, "✕");
      x.onclick = () => pickAssistant(null);
      roleBar.append(h("span", {}, `${a.icon} دستیار: `), h("strong", {}, a.name), h("span", { class: "muted small" }, " — " + a.desc), x);
      input.focus();
    }
  }
  async function loadAssistants() {
    try {
      assistants = (await api<{ assistants: AssistantOpt[] }>("GET", "/assistants")).assistants;
    } catch {
      return; // the welcome screen simply has no role picker
    }
    assistRow.replaceChildren(
      ...assistants.map((a) => {
        const b = h("button", { type: "button", class: `assist-card${a.custom ? " assist-mine" : ""}`, title: a.desc || a.name }, h("span", { class: "assist-ico" }, a.icon), h("strong", {}, a.name), h("small", { class: "muted" }, a.desc || (a.custom ? "دستیار شخصی من" : "")));
        b.onclick = () => pickAssistant(a);
        return b;
      }),
      h("a", { class: "assist-card assist-new", href: "#/settings", title: "ساخت دستیار شخصی در تنظیمات" }, h("span", { class: "assist-ico" }, "➕"), h("strong", {}, "دستیار تازه"), h("small", { class: "muted" }, "ساخت دستیار شخصی")),
    );
    assistBox.hidden = !assistants.length;
    updateTop();
  }
  async function loadModels() {
    try {
      models = (await api<{ models: ModelOpt[] }>("GET", "/models")).models;
      modelSel.replaceChildren(...models.map((m) => h("option", { value: m.id, title: m.desc }, m.label + (m.vision ? " 👁" : ""))));
      modelSel.value = modelId();
      modelSel.title = models.find((x) => x.id === modelSel.value)?.desc ?? "انتخاب مدل";
    } catch {
      /* picker keeps the default «رایان» */
    }
  }
  async function loadProjects() {
    try {
      projects = (await api<{ projects: ProjectOpt[] }>("GET", "/projects")).projects;
    } catch {
      projects = [];
    }
    projSel.replaceChildren(h("option", { value: "" }, "همهٔ گفت‌وگوها"), ...projects.map((p) => h("option", { value: p.id }, "📁 " + p.name)));
    if (!projects.some((p) => p.id === S.project)) S.project = "";
    projSel.value = S.project;
    projSel.hidden = !projects.length;
  }
  projSel.onchange = () => {
    S.project = projSel.value;
    saveS();
    renderHist();
  };
  function paintAtts() {
    attachRow.hidden = !atts.length;
    attachRow.replaceChildren(
      ...atts.map((a) => {
        const x = h("button", { type: "button", class: "icon-btn", "aria-label": "حذف پیوست " + a.name, title: "حذف پیوست" }, "✕");
        x.onclick = () => {
          atts = atts.filter((y) => y.id !== a.id);
          void api("DELETE", `/attachments/${a.id}`).catch(() => {});
          paintAtts();
        };
        return h("span", { class: "attach-chip" }, a.kind === "image" ? "🖼️ " : "📄 ", h("span", { class: "attach-name", dir: "auto" }, a.name), x);
      }),
    );
  }
  async function addFiles(files: File[]) {
    for (const f of files) {
      if (atts.length >= MAX_ATTACH) {
        setStatus(`حداکثر ${num(MAX_ATTACH)} پیوست در هر پیام مجاز است.`, true);
        break;
      }
      try {
        setStatus(`در حال آماده‌سازی «${f.name}»…`);
        let body: Record<string, unknown>;
        if (/^image\/(png|jpe?g|webp)$/.test(f.type)) {
          const img = await downscaleImage(f);
          body = { kind: "image", name: f.name, mime: img.mime, data: img.data };
        } else if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
          if (f.size > PDF_MAX_BYTES) throw new Error("فایل PDF بزرگ است (حداکثر حدود ۸ مگابایت).");
          const pdf = await extractPdfText(await f.arrayBuffer());
          if (!pdf.text.trim()) throw new Error("متنی در این PDF پیدا نشد (احتمالاً اسکن/تصویری است).");
          if (pdf.truncated) setStatus(`فقط بخش اول «${f.name}» خوانده شد (حداکثر ۴۰ صفحه / ۱۲۰ هزار نویسه).`);
          body = { kind: "text", name: f.name, mime: "application/pdf", text: pdf.text };
        } else if (f.type.startsWith("text/") || TEXT_EXT.test(f.name) || f.type === "application/json") {
          if (f.size > 400_000) throw new Error("فایل متنی بزرگ است (حداکثر حدود ۴۰۰ کیلوبایت).");
          const text = (await f.text()).slice(0, 120_000);
          if (!text.trim()) throw new Error("فایل خالی است.");
          body = { kind: "text", name: f.name, mime: f.type || "text/plain", text };
        } else throw new Error("فقط PDF، فایل متنی/کد و تصویر (PNG، JPG، WebP) پشتیبانی می‌شود.");
        const r = await api<{ attachment: Att }>("POST", "/attachments", body);
        atts.push({ id: r.attachment.id, kind: r.attachment.kind, name: f.name });
        paintAtts();
        setStatus("");
        const m = models.find((x) => x.id === modelId());
        if (r.attachment.kind === "image" && m && !m.vision) setStatus("مدل انتخاب‌شده تصویر را نمی‌فهمد؛ «رایان» را انتخاب کنید.", true);
      } catch (e) {
        setStatus(`«${f.name}»: ${errorMessage(e)}`, true);
      }
    }
  }
  attachBtn.onclick = () => fileInput.click();
  fileInput.onchange = () => {
    const fs = [...(fileInput.files ?? [])];
    fileInput.value = "";
    void addFiles(fs);
  };
  input.addEventListener("paste", (ev) => {
    const fs = [...(ev.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (fs.length) {
      ev.preventDefault();
      void addFiles(fs);
    }
  });

  // ---------- history ----------
  async function loadConvs() {
    try {
      const r = await api<{ conversations: Conv[] }>("GET", "/conversations" + (filter ? "?q=" + encodeURIComponent(filter) : ""));
      convs = r.conversations;
      if (!filter && !S.project) {
        archivedIds = pruneArchive(localStorage, convs.map((c) => c.id)); // complete list: forget deleted chats
        pruneBookmarks(localStorage, convs.map((c) => c.id));
      }
    } catch (e) {
      setStatus(errorMessage(e), true);
    }
    renderHist();
  }
  function renderHist() {
    histList.replaceChildren();
    const inProject = S.project ? convs.filter((c) => c.project_id === S.project) : convs;
    const parts = partitionArchived(inProject, archivedIds);
    const shown = showArchived ? parts.archived : parts.active;
    archBtn.textContent = showArchived ? "← بازگشت" : parts.archived.length ? `📦 بایگانی (${num(parts.archived.length)})` : "📦 بایگانی";
    archBtn.setAttribute("aria-pressed", String(showArchived));
    if (showArchived) histList.append(h("p", { class: "hist-sep muted small" }, "📦 بایگانی‌شده (فقط در همین مرورگر)"));
    if (!shown.length) histList.append(h("p", { class: "muted small" }, showArchived ? "گفت‌وگوی بایگانی‌شده‌ای ندارید." : filter ? "نتیجه‌ای پیدا نشد." : "هنوز گفت‌وگویی ندارید."));
    let sawPinned = false;
    let group: DayGroup | null = null;
    const nowTs = Date.now();
    for (const c of shown) {
      if (c.pinned_at && !sawPinned) {
        sawPinned = true;
        histList.append(h("p", { class: "hist-sep muted small" }, "📌 سنجاق‌شده"));
      } else if (!c.pinned_at) {
        sawPinned = false;
        const g = dayGroup(c.updated_at, nowTs);
        if (g !== group) {
          group = g;
          histList.append(h("p", { class: "hist-sep muted small" }, GROUP_LABEL[g]));
        }
      }
      const label = h("span", { class: "hist-title" }, c.title);
      const pin = h("button", { type: "button", class: "icon-btn" + (c.pinned_at ? " on" : ""), title: c.pinned_at ? "برداشتن سنجاق" : "سنجاق کردن", "aria-label": c.pinned_at ? "برداشتن سنجاق" : "سنجاق کردن", "aria-pressed": String(!!c.pinned_at) }, "📌");
      const arch = h("button", { type: "button", class: "icon-btn", title: showArchived ? "بیرون آوردن از بایگانی" : "بایگانی", "aria-label": showArchived ? "بیرون آوردن از بایگانی" : "بایگانی" }, showArchived ? "📤" : "📦");
      const rn = h("button", { type: "button", class: "icon-btn", title: "تغییر نام", "aria-label": "تغییر نام" }, "✎");
      const del = h("button", { type: "button", class: "icon-btn", title: "حذف", "aria-label": "حذف" }, "🗑");
      const item = h("div", { class: "hist-item" + (c.id === currentId ? " active" : ""), role: "button", tabindex: 0 }, label, pin, arch, rn, del);
      item.onclick = () => {
        if (!busy) void openChat(c.id);
        if (isMobile()) shell.classList.add("side-closed");
      };
      item.onkeydown = (e) => {
        if (e.key === "Enter" && e.target === item) item.click();
      };
      pin.onclick = async (e) => {
        e.stopPropagation();
        try {
          await api("PATCH", `/conversations/${c.id}`, { pinned: !c.pinned_at });
          await loadConvs();
        } catch (er) {
          setStatus(errorMessage(er), true);
        }
      };
      arch.onclick = (e) => {
        e.stopPropagation();
        archivedIds = setArchived(localStorage, c.id, !showArchived);
        setStatus(showArchived ? "از بایگانی بیرون آمد." : "بایگانی شد؛ از دکمهٔ «📦 بایگانی» پایین نوار کناری برمی‌گردد (فقط در همین مرورگر).");
        renderHist();
      };
      rn.onclick = (e) => {
        e.stopPropagation();
        const inp = h("input", { value: c.title, "aria-label": "نام تازه", maxlength: 120 });
        label.replaceWith(inp);
        inp.focus();
        inp.select();
        const finish = async (save: boolean) => {
          const t = inp.value.trim();
          if (save && t && t !== c.title) {
            await api("PATCH", `/conversations/${c.id}`, { title: t }).catch((er) => setStatus(errorMessage(er), true));
            c.title = t;
            if (c.id === currentId) title.textContent = t;
          }
          renderHist();
        };
        inp.onkeydown = (k) => {
          k.stopPropagation();
          if (k.key === "Enter") void finish(true);
          if (k.key === "Escape") void finish(false);
        };
        inp.onblur = () => void finish(true);
        inp.onclick = (k) => k.stopPropagation();
      };
      del.onclick = async (e) => {
        e.stopPropagation();
        if (!confirm(`گفت‌وگوی «${c.title}» حذف شود؟`)) return;
        await api("DELETE", `/conversations/${c.id}`).catch((er) => setStatus(errorMessage(er), true));
        if (c.id === currentId) openChat(null);
        await loadConvs();
      };
      histList.append(item);
    }
  }
  archBtn.onclick = () => {
    showArchived = !showArchived;
    renderHist();
  };
  clearAll.onclick = async () => {
    if (!confirm("همهٔ گفت‌وگوهای شما برای همیشه حذف شود؟")) return;
    await api("DELETE", "/conversations").catch((er) => setStatus(errorMessage(er), true));
    openChat(null);
    await loadConvs();
  };

  function updateTop() {
    const c = convs.find((x) => x.id === currentId);
    title.textContent = c?.title ?? "گفت‌وگو با رایان";
    shareBtn.hidden = exportBtn.hidden = !(currentId && msgs.length);
    findBtn.hidden = !msgs.length;
    statsTag.textContent = statsLabel(threadStats(msgs));
    statsTag.hidden = !statsTag.textContent;
    if (!msgs.length) closeFind();
    welcome.hidden = !!msgs.length;
    updateJump();
    const role = roleOf(msgs, assistants);
    roleTag.hidden = !role;
    roleTag.textContent = role ? `${role.icon} ${role.name}` : "";
    if (msgs.length && picked) pickAssistant(null);
  }
  function openChat(id: string | null) {
    abort?.abort();
    if (!id || id !== currentId) pickAssistant(null);
    currentId = id;
    rememberConv(localStorage, id);
    msgs = [];
    input.value = loadDraft(localStorage, draftKey()); // unsent text of that conversation comes back
    grow();
    thread.replaceChildren();
    updateTop();
    renderHist();
    if (!id) {
      history.replaceState(null, "", "#/chat");
      input.focus();
      return;
    }
    if (location.hash !== `#/chat/${id}`) history.replaceState(null, "", `#/chat/${id}`);
    return (async () => {
      try {
        const r = await api<{ conversation: Conv; messages: Msg[] }>("GET", `/conversations/${id}`);
        if (currentId !== id) return;
        msgs = r.messages;
        paintAll();
        updateTop();
      } catch (e) {
        setStatus(errorMessage(e), true);
      }
    })();
  }

  // ---------- rendering ----------
  function paintAll() {
    closeFind();
    thread.replaceChildren();
    msgs.forEach((m, i) => thread.append(m.role === "user" ? userEl(m) : botEl(m, { isLast: i === msgs.length - 1 })));
    scroll.scrollTop = scroll.scrollHeight;
    updateJump();
  }
  function userEl(m: Msg) {
    const bubble = h("div", { class: "bubble", dir: "auto" }, m.content);
    const el = h("div", { class: "msg user" }, bubble);
    const ma = (m.meta?.attachments ?? []) as Att[];
    if (ma.length) bubble.append(h("div", { class: "attach-row in-msg" }, ...ma.map((a) => h("span", { class: "attach-chip" }, (a.kind === "image" ? "🖼️ " : "📄 ") + a.name))));
    if (m.id && !m.id.startsWith("tmp-") && !m.meta?.image_request) {
      const edit = h("button", { type: "button", class: "icon-btn edit-btn", title: "ویرایش پیام", "aria-label": "ویرایش پیام" }, "✎");
      edit.onclick = () => {
        if (busy) return;
        const ta = h("textarea", { rows: 3, maxlength: 4000 });
        ta.value = m.content;
        const ok = h("button", { type: "button", class: "btn btn-primary btn-small" }, "ارسال دوباره");
        const cancel = h("button", { type: "button", class: "btn btn-ghost btn-small" }, "انصراف");
        // attachments the edited message keeps: the user can drop any of them (files in the composer are added on send)
        let kept = [...ma];
        const keptRow = h("div", { class: "attach-row in-msg" });
        const paintKept = () => {
          keptRow.hidden = !kept.length;
          keptRow.replaceChildren(
            ...kept.map((a) => {
              const x = h("button", { type: "button", class: "icon-btn", "aria-label": "حذف پیوست " + a.name, title: "حذف پیوست از این ویرایش" }, "✕");
              x.onclick = () => {
                kept = kept.filter((y) => y.id !== a.id);
                paintKept();
              };
              return h("span", { class: "attach-chip" }, a.kind === "image" ? "🖼️ " : "📄 ", h("span", { class: "attach-name", dir: "auto" }, a.name), x);
            }),
          );
        };
        paintKept();
        const box = h("div", { class: "edit-box" }, ta, keptRow, h("div", { class: "row" }, ok, cancel));
        el.replaceChildren(box);
        ta.focus();
        cancel.onclick = () => el.replaceWith(userEl(m));
        ok.onclick = async () => {
          const t = ta.value.trim();
          if (!t || !currentId) return;
          try {
            const idx = msgs.indexOf(m);
            // normal chats keep the old continuation as a branch (POST /edit); image / offline-model turns use the old truncate
            const branching = !S.image && !(S.engine === "local" && localReady);
            if (!branching) await api("POST", `/conversations/${currentId}/truncate`, { from_message_id: m.id });
            msgs = msgs.slice(0, idx);
            paintAll();
            void ask(t, branching ? m.id : undefined, branching ? kept : undefined);
          } catch (e) {
            setStatus(errorMessage(e), true);
          }
        };
      };
      el.append(edit);
    }
    const bi = currentId && m.id && !m.id.startsWith("tmp-") ? branchInfo(m.meta) : null;
    if (bi) {
      const go = async (dir: -1 | 1) => {
        const to = stepBranch(bi, dir);
        if (to === null || busy) return;
        try {
          const r = await api<{ messages: Msg[] }>("POST", `/messages/${m.id}/branch`, { index: to });
          msgs = r.messages;
          paintAll();
        } catch (e) {
          setStatus(errorMessage(e), true);
        }
      };
      const prev = h("button", { type: "button", class: "icon-btn", title: "ویرایش قبلی پیام", "aria-label": "ویرایش قبلی پیام" }, "›");
      const next = h("button", { type: "button", class: "icon-btn", title: "ویرایش بعدی پیام", "aria-label": "ویرایش بعدی پیام" }, "‹");
      prev.disabled = bi.index === 0;
      next.disabled = bi.index === bi.count - 1;
      prev.onclick = () => void go(-1);
      next.onclick = () => void go(1);
      el.append(h("div", { class: "branch-switch" }, prev, h("span", { class: "meta-tag", title: "ویرایش‌های این پیام" }, `${num(bi.index + 1)} / ${num(bi.count)}`), next));
    }
    return el;
  }

  function botEl(m: Msg, o: { live?: boolean; pending?: string; isLast?: boolean } = {}) {
    const el = h("div", { class: "msg bot" });
    if (/^[\w-]+$/.test(m.id)) el.dataset.mid = m.id;
    paintBot(el, m, o);
    return el;
  }
  function paintBot(el: HTMLElement, m: Msg, o: { live?: boolean; pending?: string; isLast?: boolean } = {}) {
    const body = h("div", { class: "bot-body" });
    el.replaceChildren(h("div", { class: "avatar" + (o.live ? " live" : "") }, h("img", { src: "/brand/orb-64.png", alt: "" })), body);
    const img = m.meta?.image;
    if (img) body.append(imageFigure(img));
    else if (o.live && o.pending) body.append(h("div", { class: "content pending" }, o.pending));
    const content = h("div", { class: "content", dir: "auto" });
    if (!img) {
      if (o.live && !m.content && !o.pending) content.classList.add("dots");
      const r = renderMarkdown(m.content);
      content.innerHTML = r.html; // renderMarkdown escapes everything and only keeps http(s) links
      decorateCode(content, r.files);
      if (!o.live) hydrateQuestions(content, r.questions, !!o.isLast);
      if (o.live && m.content) content.classList.add("cursor");
    } else content.textContent = m.content;
    if (m.meta?.error) content.classList.add("error");
    body.append(content);
    const srcs: { title: string; url: string }[] = m.meta?.sources ?? [];
    if (srcs.length) {
      body.append(
        h("div", { class: "sources" }, h("span", { class: "muted" }, "منابع: "), ...srcs.map((s, i) => h("a", { href: s.url, target: "_blank", rel: "noopener noreferrer" }, `[${num(i + 1)}] ${s.title}`))),
      );
    }
    if (o.live || !m.content) return;
    const acts = h("div", { class: "actions" });
    const copy = h("button", { type: "button", class: "icon-btn", title: "کپی", "aria-label": "کپی" }, "⧉");
    copy.onclick = () => void navigator.clipboard?.writeText(m.content).then(() => flash(copy, "✓"));
    acts.append(copy);
    const quote = h("button", { type: "button", class: "icon-btn", title: "نقل‌قول در کادر پیام (متن انتخاب‌شده، وگرنه کل پاسخ)", "aria-label": "نقل‌قول" }, "❝");
    quote.onclick = () => {
      const sel = window.getSelection();
      const picked = sel && !sel.isCollapsed && sel.anchorNode && el.contains(sel.anchorNode) && el.contains(sel.focusNode) ? sel.toString() : "";
      const q = quoteBlock(picked.trim() ? picked : plainText(m.content));
      if (!q) return;
      input.value = insertQuote(input.value, q);
      input.dispatchEvent(new Event("input"));
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    };
    acts.append(quote);
    if (!m.id.startsWith("tmp-") && currentId) {
      const bm = h("button", { type: "button", class: "icon-btn", title: "نشانک‌کردن این پاسخ", "aria-label": "نشانک", "aria-pressed": String(isBookmarked(localStorage, m.id)) }, "⭐");
      bm.onclick = () => {
        const r = toggleBookmark(localStorage, { id: m.id, conv: currentId!, title: title.textContent ?? "", text: plainText(m.content) });
        if (!r.ok) return setStatus(r.error, true);
        bm.setAttribute("aria-pressed", String(r.on));
        setStatus(r.on ? "نشانک شد." : "نشانک برداشته شد.");
      };
      acts.append(bm);
    }
    if ("speechSynthesis" in window && !img) {
      const tts = h("button", { type: "button", class: "icon-btn", title: "خواندن پاسخ با صدا", "aria-label": "خواندن با صدا" }, "🔊");
      tts.onclick = () => {
        if (speechSynthesis.speaking) {
          speechSynthesis.cancel();
          tts.textContent = "🔊";
          return;
        }
        const u = new SpeechSynthesisUtterance(plainText(m.content).slice(0, 4000));
        u.lang = /[\u0600-\u06FF]/.test(m.content) ? "fa-IR" : "en-US";
        const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith(u.lang.slice(0, 2)));
        if (v) u.voice = v;
        u.onend = () => (tts.textContent = "🔊");
        tts.textContent = "🔇";
        speechSynthesis.speak(u);
      };
      acts.append(tts);
    }
    if (!m.meta?.error && !m.id.startsWith("tmp-") && m.meta?.engine !== "local") {
      for (const [v, ic, t] of [
        [1, "👍", "پاسخ خوب"],
        [-1, "👎", "پاسخ بد"],
      ] as [number, string, string][]) {
        const b = h("button", { type: "button", class: "icon-btn", title: t, "aria-label": t, "aria-pressed": String(m.rating === v) }, ic);
        b.onclick = async () => {
          const nv = m.rating === v ? 0 : v;
          try {
            await api("PATCH", `/messages/${m.id}`, { rating: nv });
            m.rating = nv || null;
            paintBot(el, m, o);
            setStatus(nv ? "ممنون از بازخورد شما 🙏" : "");
          } catch (e) {
            setStatus(errorMessage(e), true);
          }
        };
        acts.append(b);
      }
    }
    if (img) {
      const dl = h("button", { type: "button", class: "icon-btn", title: "دانلود تصویر", "aria-label": "دانلود تصویر" }, "⬇");
      dl.onclick = async () => {
        try {
          const r = await fetch(img.url, { mode: "cors" });
          saveBlob(safeName(img.prompt) + ".jpg", await r.blob(), "image/jpeg");
        } catch {
          window.open(img.url, "_blank", "noopener");
        }
      };
      acts.append(dl);
    }
    const files = (content as any)._files as CodeFile[] | undefined;
    if (files && files.length > 1) {
      const z = h("button", { type: "button", class: "icon-btn", title: "دانلود همهٔ فایل‌ها (zip)" }, "🗜 zip");
      z.onclick = () => saveBlob(safeName(title.textContent ?? "") + ".zip", makeZip(files.map((f) => ({ name: f.name, data: f.code }))) as BlobPart, "application/zip");
      acts.append(z);
    }
    const vi = o.isLast && currentId && !m.id.startsWith("tmp-") ? versionInfo(m.meta) : null;
    if (vi) {
      const go = async (dir: -1 | 1) => {
        const to = stepVersion(vi, dir);
        if (to === null || busy) return;
        try {
          const r = await api<{ content: string; meta: Record<string, any> | null }>("POST", `/messages/${m.id}/version`, { index: to });
          m.content = r.content;
          m.meta = r.meta;
          paintBot(el, m, o);
        } catch (e) {
          setStatus(errorMessage(e), true);
        }
      };
      const prev = h("button", { type: "button", class: "icon-btn", title: "نسخهٔ قبلی پاسخ", "aria-label": "نسخهٔ قبلی پاسخ" }, "›");
      const next = h("button", { type: "button", class: "icon-btn", title: "نسخهٔ بعدی پاسخ", "aria-label": "نسخهٔ بعدی پاسخ" }, "‹");
      prev.disabled = vi.index === 0;
      next.disabled = vi.index === vi.count - 1;
      prev.onclick = () => void go(-1);
      next.onclick = () => void go(1);
      acts.append(prev, h("span", { class: "meta-tag", title: "نسخه‌های پاسخ" }, `${num(vi.index + 1)} / ${num(vi.count)}`), next);
    }
    if (o.isLast && currentId) {
      const rg = h("button", { type: "button", class: "icon-btn", title: "پاسخ دوباره", "aria-label": "پاسخ دوباره" }, "↻");
      rg.onclick = () => void regenerate();
      acts.append(rg);
    }
    const tag = m.meta?.engine === "local" ? "📴 آفلاین (در مرورگر)" : m.meta?.engine === "pollinations" ? "🎨 Pollinations" : m.meta?.mode === "deep" ? "🧠 تفکر عمیق" : "";
    if (tag) acts.append(h("span", { class: "meta-tag" }, tag));
    if (m.meta?.stopped) acts.append(h("span", { class: "meta-tag" }, "متوقف شد"));
    body.append(acts);
  }
  const flash = (b: HTMLElement, t: string) => {
    const old = b.textContent;
    b.textContent = t;
    setTimeout(() => (b.textContent = old), 1200);
  };

  function imageFigure(img: { url: string; prompt: string; en?: string }) {
    const f = h("figure", { class: "gen-img" });
    const im = h("img", { alt: img.prompt, src: img.url, loading: "lazy", decoding: "async", crossorigin: "anonymous" });
    f.append(h("div", { class: "img-ph" }, "در حال ساخت تصویر…"));
    im.onload = () => f.querySelector(".img-ph")?.remove();
    im.onerror = () => {
      f.replaceChildren(
        h("p", { class: "muted" }, "تصویر بارگذاری نشد (سرویس رایگان شلوغ است)."),
        h("button", {
          type: "button",
          class: "btn btn-ghost btn-small",
          onclick: () => f.replaceWith(imageFigure({ ...img, url: img.url + (img.url.includes("&r=") ? "" : "&r=" + Date.now()) })),
        }, "تلاش دوباره"),
      );
    };
    f.append(im, h("figcaption", { class: "muted" }, "ساخته‌شده با ", h("a", { href: "https://pollinations.ai", target: "_blank", rel: "noopener" }, "Pollinations"), img.en && img.en !== img.prompt ? ` · ${img.en}` : ""));
    return f;
  }

  function decorateCode(container: HTMLElement, files: CodeFile[]) {
    (container as any)._files = files;
    container.querySelectorAll<HTMLElement>(".code").forEach((slot) => {
      const f = files[Number(slot.dataset.file)];
      if (!f) return;
      const pre = h("pre", { dir: "ltr" });
      const code = h("code", {});
      code.innerHTML = highlight(f.code, f.ext); // highlight() escapes all text
      pre.append(code);
      const bar = h("div", { class: "code-bar" }, h("span", { class: "code-name", dir: "ltr" }, f.name));
      const btn = (label: string, fn: () => void) => bar.append(h("button", { type: "button", class: "btn btn-ghost btn-small", onclick: fn }, label));
      if (f.ext === "docx") {
        btn("⬇ Word (.docx)", () => saveBlob(f.name.replace(/\.[^.]+$/, "") + ".docx", markdownToDocx(f.code) as BlobPart, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
      } else if (f.ext === "pdf") {
        btn("⬇ PDF (چاپ)", () => printPdf(f.code, f.name));
      } else {
        btn("کپی", () => void navigator.clipboard?.writeText(f.code));
        btn("⬇ دانلود", () => saveBlob(f.name, f.code, f.ext === "html" ? "text/html" : "text/plain;charset=utf-8"));
        if (f.ext === "html" || f.ext === "svg") btn("▶ پیش‌نمایش", () => openPreview(f));
      }
      const block = h("div", { class: "code-block" }, bar, pre);
      const lim = f.ext === "docx" || f.ext === "pdf" ? null : collapsedLines(f.code, loadCollapse(localStorage));
      if (lim !== null) {
        const total = lineCount(f.code);
        block.classList.add("collapsed");
        block.style.setProperty("--collapsed-lines", String(lim));
        const more = h("button", { type: "button", class: "btn btn-ghost btn-small", "aria-expanded": "false" }, `نمایش همه (${num(total)} خط)`);
        more.onclick = () => {
          const open = block.classList.toggle("collapsed") === false;
          more.setAttribute("aria-expanded", String(open));
          more.textContent = open ? "کوتاه‌کردن" : `نمایش همه (${num(total)} خط)`;
        };
        bar.append(more);
      }
      slot.replaceWith(block);
    });
  }

  function hydrateQuestions(container: HTMLElement, qsets: Question[][], active: boolean) {
    container.querySelectorAll<HTMLElement>(".qbox").forEach((box) => {
      const qs = qsets[Number(box.dataset.q)];
      if (!qs) return;
      const picks = qs.map(() => new Set<string>());
      const others = qs.map(() => "");
      const sendBtn = h("button", { type: "button", class: "btn btn-primary btn-small", disabled: true }, "ارسال پاسخ");
      const ready = () => qs.every((_q, k) => picks[k]!.size || others[k]!.trim());
      qs.forEach((q, k) => {
        const opts = h("div", { class: "qopts" });
        for (const o of [...q.options, "سایر…"]) {
          const isOther = o === "سایر…";
          const b = h("button", { type: "button", class: "qopt", "aria-pressed": "false", disabled: !active }, o);
          b.onclick = () => {
            if (isOther) {
              const inp = h("input", { placeholder: "پاسخ خودتان…", "aria-label": "پاسخ دیگر" });
              inp.oninput = () => {
                others[k] = inp.value;
                sendBtn.disabled = !ready();
              };
              b.replaceWith(inp);
              inp.focus();
              return;
            }
            if (!q.multi) picks[k]!.clear();
            if (picks[k]!.has(o)) picks[k]!.delete(o);
            else picks[k]!.add(o);
            opts.querySelectorAll(".qopt").forEach((x) => x.setAttribute("aria-pressed", String(picks[k]!.has(x.textContent ?? ""))));
            sendBtn.disabled = !ready();
          };
          opts.append(b);
        }
        box.append(h("p", { class: "qtitle", dir: "auto" }, q.question), opts);
      });
      if (active) {
        sendBtn.onclick = () => void ask(qs.map((q, k) => `${q.question} ${[...picks[k]!, others[k]!.trim()].filter(Boolean).join("، ")}`).join("\n"));
        box.append(sendBtn);
      }
    });
  }

  // ---------- preview / print ----------
  const pvFrame = h("iframe", { title: "پیش‌نمایش", sandbox: "allow-scripts allow-forms allow-modals allow-popups", src: "about:blank" });
  const pvName = h("span", { dir: "ltr" });
  const pvClose = h("button", { type: "button", class: "btn btn-small" }, "✕ بستن");
  const pvNew = h("button", { type: "button", class: "btn btn-small" }, "↗ برگهٔ جدید");
  const preview = h("dialog", { class: "preview-dlg" }, h("div", { class: "pv-head" }, pvName, h("div", { class: "row" }, pvNew, pvClose)), pvFrame);
  main.append(preview);
  pvClose.onclick = () => preview.close();
  function openPreview(f: CodeFile) {
    pvName.textContent = f.name;
    const html = f.ext === "svg" ? `<!doctype html><meta charset="utf-8"><body style="margin:0;display:grid;place-items:center;min-height:100vh">${f.code}</body>` : f.code;
    pvFrame.onload = () => pvFrame.contentWindow?.postMessage({ type: "rayan-preview", html }, "*");
    pvFrame.src = "/preview?v=" + Date.now();
    pvNew.onclick = () => {
      const w = window.open("/preview", "_blank");
      const t = setInterval(() => w?.postMessage({ type: "rayan-preview", html }, "*"), 300);
      setTimeout(() => clearInterval(t), 3000);
    };
    preview.showModal();
  }
  function printPdf(md: string, name: string) {
    const w = window.open("/print", "_blank");
    const html = renderMarkdown(md).html;
    const t = setInterval(() => w?.postMessage({ type: "rayan-print", html, title: name }, location.origin), 300);
    setTimeout(() => clearInterval(t), 3000);
  }

  // ---------- dialogs: share, keys, support ----------
  const shareOn = h("input", { type: "checkbox" });
  const shareLink = h("input", { readonly: true, dir: "ltr", "aria-label": "پیوند" });
  const shareCopy = h("button", { type: "button", class: "btn btn-small" }, "کپی");
  const shareDlg = h(
    "dialog",
    { class: "dlg" },
    h("h3", {}, "اشتراک‌گذاری گفت‌وگو"),
    h("label", { class: "switch" }, shareOn, "ساخت پیوند فقط‌خواندنی"),
    h("div", { class: "row" }, shareLink, shareCopy),
    h("p", { class: "muted small" }, "هر کسی پیوند را داشته باشد می‌تواند این گفت‌وگو را بخواند. با خاموش کردن، پیوند باطل می‌شود."),
    h("button", { type: "button", class: "btn", onclick: () => shareDlg.close() }, "بستن"),
  );
  const paintShare = (sid: string | null) => {
    shareOn.checked = !!sid;
    shareLink.hidden = shareCopy.hidden = !sid;
    shareLink.value = sid ? `${location.origin}/#/share/${sid}` : "";
  };
  shareBtn.onclick = () => {
    paintShare(convs.find((c) => c.id === currentId)?.share_id ?? null);
    shareDlg.showModal();
  };
  shareOn.onchange = async () => {
    try {
      const r = await api<{ share_id: string | null }>("POST", `/conversations/${currentId}/share`, { enabled: shareOn.checked });
      const c = convs.find((x) => x.id === currentId);
      if (c) c.share_id = r.share_id;
      paintShare(r.share_id);
    } catch (e) {
      setStatus(errorMessage(e), true);
    }
  };
  shareCopy.onclick = () => void navigator.clipboard?.writeText(shareLink.value).then(() => flash(shareCopy, "✓"));
  exportBtn.onclick = () => saveBlob(safeName(title.textContent ?? "") + ".md", chatToMarkdown(title.textContent ?? "", msgs), "text/markdown;charset=utf-8");

  // ---------- search inside the conversation ----------
  let findHits: Hit[] = [];
  let findPos = -1;
  function clearFindMarks() {
    thread.querySelectorAll(".find-hit,.find-current").forEach((e) => e.classList.remove("find-hit", "find-current"));
  }
  function closeFind() {
    clearFindMarks();
    findHits = [];
    findPos = -1;
    findInput.value = "";
    findCount.textContent = "";
    findBar.hidden = true;
  }
  function gotoHit(dir: 1 | -1) {
    if (!findHits.length) return;
    findPos = stepHit(findPos, findHits.length, dir);
    thread.querySelectorAll(".find-current").forEach((e) => e.classList.replace("find-current", "find-hit"));
    const el = thread.children[findHits[findPos]!.index];
    el?.classList.remove("find-hit");
    el?.classList.add("find-current");
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    findCount.textContent = `${num(findPos + 1)} از ${num(findHits.length)} پیام`;
  }
  function runFind() {
    clearFindMarks();
    findPos = -1;
    findHits = searchMessages(msgs, findInput.value);
    const q = normalizeFa(findInput.value);
    if (!q) findCount.textContent = "";
    else if ([...q].length < MIN_QUERY) findCount.textContent = `حداقل ${num(MIN_QUERY)} نویسه`;
    else if (!findHits.length) findCount.textContent = "موردی پیدا نشد";
    for (const hit of findHits) thread.children[hit.index]?.classList.add("find-hit");
    gotoHit(1);
  }
  function openFind() {
    if (!msgs.length) return;
    findBar.hidden = false;
    findInput.focus();
    findInput.select();
  }
  findBtn.onclick = () => (findBar.hidden ? openFind() : closeFind());
  findClose.onclick = () => {
    closeFind();
    input.focus();
  };
  findNext.onclick = () => gotoHit(1);
  findPrev.onclick = () => gotoHit(-1);
  findInput.addEventListener("input", runFind);
  findInput.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.isComposing) {
      ev.preventDefault();
      gotoHit(ev.shiftKey ? -1 : 1);
    } else if (ev.key === "Escape") {
      ev.stopPropagation();
      findClose.click();
    }
  });

  // ---------- message templates ----------
  const tplList = h("ul", { class: "tpl-list" });
  const tplTitle = h("input", { type: "text", maxlength: 40, placeholder: "عنوان قالب (اختیاری)", "aria-label": "عنوان قالب" });
  const tplSave = h("button", { type: "button", class: "btn btn-small" }, "ذخیرهٔ متن کادر پیام به‌عنوان قالب");
  const tplOut = h("p", { class: "muted small", role: "status" });
  function paintTemplates() {
    const list = loadTemplates(localStorage);
    tplList.replaceChildren(
      ...(list.length
        ? list.map((t) => {
            const use = h("button", { type: "button", class: "btn btn-small btn-primary" }, "درج");
            use.onclick = () => {
              input.value = insertTemplate(input.value, t.text);
              input.dispatchEvent(new Event("input"));
              tplDlg.close();
              input.focus();
            };
            const del = h("button", { type: "button", class: "icon-btn", title: "حذف قالب", "aria-label": `حذف قالب ${t.title}` }, "🗑");
            del.onclick = () => {
              removeTemplate(localStorage, t.id);
              paintTemplates();
            };
            return h("li", { class: "tpl-item" }, h("span", { class: "tpl-title", dir: "auto", title: t.text.slice(0, 200) }, t.title), use, del);
          })
        : [h("li", { class: "muted small" }, "هنوز قالبی ندارید. متن را در کادر پیام بنویسید و ذخیره کنید.")]),
    );
  }
  tplSave.onclick = () => {
    const r = addTemplate(localStorage, tplTitle.value, input.value);
    tplOut.textContent = r.ok ? "قالب ذخیره شد." : r.error;
    if (r.ok) tplTitle.value = "";
    paintTemplates();
  };
  const tplDlg = h(
    "dialog",
    { class: "dlg" },
    h("h3", {}, "قالب‌های پیام"),
    h("p", { class: "muted small" }, "قالب‌ها فقط در همین مرورگر ذخیره می‌شوند و به هیچ سرور فرستاده نمی‌شوند."),
    tplList,
    h("div", { class: "stack" }, tplTitle, tplSave, tplOut),
    h("button", { type: "button", class: "btn", onclick: () => tplDlg.close() }, "بستن"),
  );
  tplBtn.onclick = () => {
    tplOut.textContent = "";
    paintTemplates();
    tplDlg.showModal();
  };

  // ---------- bookmarks ----------
  const bmList = h("ul", { class: "tpl-list" });
  function paintBookmarks() {
    const list = loadBookmarks(localStorage);
    bmList.replaceChildren(
      ...(list.length
        ? list.map((b) => {
            const open = h("button", { type: "button", class: "btn btn-small btn-primary" }, "باز کردن");
            open.onclick = async () => {
              bmDlg.close();
              if (isMobile()) shell.classList.add("side-closed");
              await openChat(b.conv);
              thread.querySelector(`[data-mid="${b.id}"]`)?.scrollIntoView({ block: "center" });
            };
            const del = h("button", { type: "button", class: "icon-btn", title: "برداشتن نشانک", "aria-label": "برداشتن نشانک" }, "🗑");
            del.onclick = () => {
              removeBookmark(localStorage, b.id);
              paintBookmarks();
            };
            return h("li", { class: "tpl-item" }, h("span", { class: "tpl-title", dir: "auto", title: b.snippet }, (b.title ? b.title + " — " : "") + b.snippet), open, del);
          })
        : [h("li", { class: "muted small" }, "هنوز نشانکی ندارید. زیر هر پاسخ روی ⭐ بزنید.")]),
    );
  }
  const bmDlg = h(
    "dialog",
    { class: "dlg" },
    h("h3", {}, "نشانک‌ها"),
    h("p", { class: "muted small" }, "نشانک‌ها فقط در همین مرورگر ذخیره می‌شوند (تا ۱۰۰ پاسخ) و به سرور فرستاده نمی‌شوند."),
    bmList,
    h("button", { type: "button", class: "btn", onclick: () => bmDlg.close() }, "بستن"),
  );
  bmBtn.onclick = () => {
    paintBookmarks();
    bmDlg.showModal();
  };

  const keysDlg = h(
    "dialog",
    { class: "dlg" },
    h("h3", {}, "میان‌برهای صفحه‌کلید"),
    h("table", {}, h("tbody", {}, ...SHORTCUTS.map(([k, v]) => h("tr", {}, h("td", { dir: "ltr" }, h("kbd", {}, k)), h("td", {}, v))))),
    h("button", { type: "button", class: "btn", onclick: () => keysDlg.close() }, "بستن"),
  );
  keysBtn.onclick = () => keysDlg.showModal();

  const supText = h("textarea", { rows: 4, maxlength: 2000, placeholder: "پیام خود را برای تیم رایان بنویسید…" });
  const supSend = h("button", { type: "button", class: "btn btn-primary" }, "ارسال");
  const supList = h("div", { class: "stack" });
  const supOut = h("div");
  const supDlg = h(
    "dialog",
    { class: "dlg" },
    h("h3", {}, "پشتیبانی"),
    supText,
    h("div", { class: "row" }, supSend, h("button", { type: "button", class: "btn", onclick: () => supDlg.close() }, "بستن")),
    supOut,
    h("h4", {}, "پیام‌های شما"),
    supList,
  );
  const loadTickets = async () => {
    const r = await api<{ tickets: any[] }>("GET", "/support");
    supList.replaceChildren(
      ...(r.tickets.length
        ? r.tickets.map((t) =>
            h("div", { class: "ticket" }, h("p", { dir: "auto" }, t.body), t.reply ? h("p", { class: "reply", dir: "auto" }, "↩ پاسخ تیم: ", t.reply) : h("small", { class: "muted" }, "در انتظار پاسخ")),
          )
        : [h("p", { class: "muted small" }, "هنوز پیامی نفرستاده‌اید.")]),
    );
  };
  supBtn.onclick = () => {
    supOut.replaceChildren();
    supDlg.showModal();
    void loadTickets().catch((e) => supOut.replaceChildren(alertBox(errorMessage(e))));
  };
  supSend.onclick = async () => {
    const body = supText.value.trim();
    if (body.length < 2) return;
    supSend.disabled = true;
    try {
      await api("POST", "/support", { body });
      supText.value = "";
      supOut.replaceChildren(alertBox("پیام شما ثبت شد؛ پاسخ تیم همین‌جا نمایش داده می‌شود.", "ok"));
      await loadTickets();
    } catch (e) {
      supOut.replaceChildren(alertBox(errorMessage(e)));
    } finally {
      supSend.disabled = false;
    }
  };
  main.append(shareDlg, keysDlg, supDlg, tplDlg, bmDlg);
  for (const d of [shareDlg, keysDlg, supDlg, preview]) d.addEventListener("click", (e) => e.target === d && d.close());

  // ---------- asking ----------
  async function ensureConv(firstText: string): Promise<string> {
    if (currentId) return currentId;
    const r = await api<{ conversation: Conv }>("POST", "/conversations", { title: firstText.slice(0, 60), ...(S.project ? { project_id: S.project } : {}) });
    convs.unshift(r.conversation);
    currentId = r.conversation.id;
    history.replaceState(null, "", `#/chat/${currentId}`);
    renderHist();
    return currentId;
  }

  async function ask(q: string, editFrom?: string, keptAtts: Att[] = []) {
    if (busy) return;
    setStatus("");
    setBusy(true);
    abort = new AbortController();
    const composerAtts = S.image || (S.engine === "local" && localReady) ? [] : atts;
    // an edited message keeps the attachments the user left on it, plus whatever is in the composer now
    const sendAtts = editFrom ? mergeAtts(keptAtts, composerAtts) : composerAtts;
    const role = editFrom ? undefined : assistantToSend(!msgs.length, picked);
    const um: Msg = { id: "tmp-u", role: "user", content: q, meta: S.image ? { image_request: true } : sendAtts.length || role ? { ...(sendAtts.length ? { attachments: sendAtts } : {}), ...(role ? { assistant: role } : {}) } : null, rating: null };
    msgs.push(um);
    // the previous last answer loses its regenerate button
    paintAll();
    updateTop();
    const bm: Msg = { id: "tmp-a", role: "assistant", content: "", meta: null, rating: null };
    const el = botEl(bm, { live: true });
    thread.append(el);
    scroll.scrollTop = scroll.scrollHeight;
    try {
      const id = await ensureConv(q);
      if (S.image) await askImage(id, q, bm, el);
      else if (S.engine === "local" && localReady) await askLocal(id, bm, el, true);
      else if (editFrom) await askServer(id, `/conversations/${id}/edit`, { from_message_id: editFrom, content: q, search: S.search, deep: S.deep, model: modelId(), attachment_ids: sendAtts.map((a) => a.id) }, bm, el);
      else await askServer(id, `/conversations/${id}/messages`, { content: q, search: S.search, deep: S.deep, model: modelId(), attachment_ids: sendAtts.map((a) => a.id), ...(role ? { assistant: role } : {}) }, bm, el);
      if (sendAtts.length) {
        atts = atts.filter((a) => !sendAtts.includes(a));
        paintAtts();
      }
    } catch (e) {
      if (!abort.signal.aborted) {
        bm.content = "⚠️ " + errorMessage(e);
        bm.meta = { error: true };
      }
    }
    await finish(bm, el, !!editFrom);
  }

  async function finish(bm: Msg, el: HTMLElement, edited = false) {
    setBusy(false);
    const stopped = !!abort?.signal.aborted;
    abort = null;
    // answer finished while this tab is in the background: say so in the tab title until the user is back
    if (!stopped && !bm.meta?.error) {
      document.title = noticeTitle(document.title, { enabled: loadTitleNotice(localStorage), hidden: document.hidden, finished: true });
      if (!titleWatch) {
        titleWatch = true;
        document.addEventListener("visibilitychange", () => {
          if (!document.hidden) document.title = stripNotice(document.title);
        });
      }
    }
    if (!bm.content) bm.content = "…";
    // reload from the server so ids (feedback / edit) are real; after an edit also on errors (the old branch is kept server-side)
    if (currentId && (!bm.meta?.error || edited) && bm.meta?.engine !== "local-unsaved") {
      try {
        const r = await api<{ conversation: Conv; messages: Msg[] }>("GET", `/conversations/${currentId}`);
        msgs = r.messages;
        const c = convs.find((x) => x.id === currentId);
        if (c) {
          c.title = r.conversation.title;
          convs = [c, ...convs.filter((x) => x !== c)];
        }
        paintAll();
        renderHist();
        updateTop();
        return;
      } catch {
        /* keep the local view */
      }
    }
    paintBot(el, bm, { isLast: true });
  }

  async function askServer(id: string, path: string, body: unknown, bm: Msg, el: HTMLElement) {
    if (S.search) paintBot(el, bm, { live: true, pending: "در حال جست‌وجو…" });
    let res: Response;
    try {
      res = await apiStream(path, body, abort!.signal);
    } catch (e) {
      // central server down / capped / offline: the in-browser model answers when it is on this device
      if (localReady && e instanceof ApiError && (e.status === 0 || e.status === 429 || e.status >= 500)) {
        setStatus("سرور در دسترس نیست؛ مدل آفلاین در مرورگر پاسخ می‌دهد.");
        return askLocal(id, bm, el, true);
      }
      throw e;
    }
    bm.meta = { engine: "server" };
    try {
      for await (const ev of readSse(res)) {
        if (ev.type === "sources") bm.meta.sources = ev.sources;
        else if (ev.type === "delta") {
          bm.content += ev.text;
          paintBot(el, bm, { live: true });
          if (shouldFollow(loadFollow(localStorage), scroll.scrollHeight, scroll.scrollTop, scroll.clientHeight)) scroll.scrollTop = scroll.scrollHeight;
        } else if (ev.type === "error") {
          bm.content = ev.message;
          bm.meta.error = true;
        }
      }
    } catch (e) {
      if (!abort!.signal.aborted) throw e;
    }
  }

  async function askLocal(id: string, bm: Msg, el: HTMLElement, save: boolean) {
    paintBot(el, bm, { live: true, pending: "بارگذاری مدل آفلاین…" });
    const hist = msgs.filter((m) => m.content && !m.meta?.error && !m.meta?.image && !m.meta?.image_request).map((m) => ({ role: m.role, content: m.content }));
    await local.load((p) => paintBot(el, bm, { live: true, pending: p.phase === "load" ? "بارگذاری مدل در حافظه…" : `دانلود مدل ${num(Math.round((p.got / p.total) * 100))}٪` }), abort!.signal);
    const text = await local.chat(hist, {
      signal: abort!.signal,
      onText: (t) => {
        bm.content = t;
        paintBot(el, bm, { live: true });
      },
    });
    bm.content = text;
    bm.meta = { engine: "local" };
    const lastUser = hist.filter((x) => x.role === "user").at(-1);
    if (save && text && lastUser) {
      try {
        await api("POST", `/conversations/${id}/append`, { messages: [lastUser, { role: "assistant", content: text }] });
      } catch {
        bm.meta = { engine: "local-unsaved" }; // offline: shown now, not stored
      }
    }
  }

  async function askImage(id: string, q: string, bm: Msg, el: HTMLElement) {
    paintBot(el, bm, { live: true, pending: "در حال آماده‌سازی تصویر…" });
    const r = await api<{ url: string; prompt: string; en: string; size: string }>("POST", "/images", { prompt: q, size: S.size, conversation_id: id });
    bm.content = `تصویر «${q}» ساخته شد.`;
    bm.meta = { engine: "pollinations", image: r };
  }

  async function regenerate() {
    if (busy || !currentId) return;
    const last = msgs.at(-1);
    if (last?.role === "assistant") msgs.pop();
    const lastUser = msgs.filter((m) => m.role === "user").at(-1);
    if (!lastUser) return;
    if (lastUser.meta?.image_request) {
      // an image turn: make a new image (new seed) from the same prompt
      msgs.pop();
      await api("POST", `/conversations/${currentId}/truncate`, { from_message_id: lastUser.id }).catch(() => {});
      paintAll();
      setImageMode(true);
      return ask(lastUser.content);
    }
    paintAll();
    setBusy(true);
    abort = new AbortController();
    const bm: Msg = { id: "tmp-a", role: "assistant", content: "", meta: null, rating: null };
    const el = botEl(bm, { live: true });
    thread.append(el);
    try {
      await askServer(currentId, `/conversations/${currentId}/regenerate`, { search: S.search, deep: S.deep, model: modelId() }, bm, el);
    } catch (e) {
      bm.content = "⚠️ " + errorMessage(e);
      bm.meta = { error: true };
    }
    await finish(bm, el);
  }

  // ---------- keyboard shortcuts ----------
  const onKey = (e: KeyboardEvent) => {
    if (!document.body.contains(shell)) return document.removeEventListener("keydown", onKey);
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "o") {
      e.preventDefault();
      newBtn.click();
    } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      shell.classList.remove("side-closed");
      histSearch.focus();
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      toggleSide.click();
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "c") {
      e.preventDefault();
      const a = msgs.filter((m) => m.role === "assistant").at(-1);
      if (a) void navigator.clipboard?.writeText(a.content).then(() => setStatus("آخرین پاسخ کپی شد."));
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "f") {
      e.preventDefault();
      openFind();
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "e") {
      e.preventDefault();
      if (!exportBtn.hidden) exportBtn.click();
    } else if (e.key === "Escape" && busy) abort?.abort();
    else if (!typing && e.key === "/") {
      e.preventDefault();
      input.focus();
    } else if (!typing && e.key === "?") keysDlg.showModal();
  };
  document.addEventListener("keydown", onKey);

  // ---------- start ----------
  refreshToggles();
  void loadAssistants();
  void loadModels().then(refreshToggles);
  void loadProjects().then(renderHist);
  if (local.supported()) {
    void local.cacheStatus().then((s) => {
      localReady = s.cached;
      engineSel.value = localReady ? S.engine : "server";
      refreshToggles();
    });
  }
  void api<{ usage?: unknown }>("GET", "/me/stats")
    .then((r: any) => (usage.textContent = `· ${num(r.stats.conversations)} گفت‌وگو`))
    .catch(() => {});
  // Input is enabled only after history and the routed conversation are loaded (no race with a fast first message).
  input.disabled = true;
  await loadConvs();
  const m = location.hash.match(/^#\/chat\/([\w-]+)/);
  const resume = !filter && !S.project ? resumeTarget(localStorage, m ? m[1]! : null, convs.map((c) => c.id)) : null;
  await openChat(m ? m[1]! : resume);
  input.disabled = false;
  input.focus();
}
