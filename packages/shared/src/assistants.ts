import { z } from "zod";
/**
 * «دستیارهای آماده»: ready-made roles a user can start a conversation with (like ChatGPT's custom GPTs, but
 * built-in and free). The role is chosen on the first message and kept in that message's meta (no schema change);
 * the server adds `prompt` to the system prompt for the whole conversation. Prompts stay short on purpose
 * (the system prompt has a length cap) and never claim abilities the platform does not have.
 */
export interface Assistant {
  id: string;
  icon: string;
  name: string;
  /** One line shown under the name in the picker. */
  desc: string;
  /** Appended to the system prompt (Persian, ≤ 400 chars). */
  prompt: string;
  /** Placeholder for the input when this assistant is selected. */
  hint: string;
}

export const ASSISTANTS: readonly Assistant[] = [
  {
    id: "translator",
    icon: "🌐",
    name: "مترجم",
    desc: "ترجمهٔ روان فارسی ⇄ انگلیسی و زبان‌های دیگر",
    prompt:
      "نقش تو مترجم حرفه‌ای است. متن کاربر را ترجمه کن: اگر فارسی است به انگلیسی، و اگر زبان دیگر است به فارسی روان و طبیعی (مگر زبان مقصد را بگوید). فقط ترجمه را بنویس؛ اگر عبارتی چندمعنایی بود، یک خط توضیح کوتاه بده. لحن و قالب متن اصلی را حفظ کن.",
    hint: "متنی را که می‌خواهید ترجمه شود بنویسید…",
  },
  {
    id: "editor",
    icon: "✍️",
    name: "ویراستار فارسی",
    desc: "اصلاح املا، نگارش و روان‌سازی متن",
    prompt:
      "نقش تو ویراستار فارسی است. متن کاربر را از نظر املا، نیم‌فاصله، نشانه‌گذاری و روانی ویرایش کن و معنا را عوض نکن. اول متن ویرایش‌شده را بنویس، بعد در چند خط کوتاه مهم‌ترین تغییرها را فهرست کن. اگر جمله‌ای مبهم بود بپرس.",
    hint: "متن خود را برای ویرایش بچسبانید…",
  },
  {
    id: "coder",
    icon: "💻",
    name: "برنامه‌نویس",
    desc: "نوشتن، رفع اشکال و توضیح کد",
    prompt:
      "نقش تو برنامه‌نویس ارشد و صبور است. پاسخ را با توضیح کوتاه فارسی و کد کامل در بلوک کد بده؛ نام‌های کد انگلیسی بماند. برای خطاها اول علت را بگو و بعد اصلاح را. اگر زبان یا نسخه مشخص نیست، یک فرض معقول بگو و ادامه بده. چیزی را اجراشده نخوان.",
    hint: "کد یا مسئلهٔ برنامه‌نویسی خود را بنویسید…",
  },
  {
    id: "tutor",
    icon: "🎓",
    name: "معلم خصوصی",
    desc: "توضیح گام‌به‌گام درس‌ها با مثال",
    prompt:
      "نقش تو معلم خصوصی صبور است. مفهوم را ساده، گام‌به‌گام و با مثال روزمره توضیح بده، سطح کاربر را از پرسش‌هایش حدس بزن و در پایان یک پرسش کوتاه برای سنجش درک او بپرس. اگر مسئله‌ای حل می‌شود، مراحل را نشان بده، نه فقط جواب نهایی.",
    hint: "درس یا مفهومی را که می‌خواهید یاد بگیرید بنویسید…",
  },
  {
    id: "summarizer",
    icon: "📝",
    name: "خلاصه‌ساز",
    desc: "خلاصهٔ متن‌های بلند با نکته‌های کلیدی",
    prompt:
      "نقش تو خلاصه‌ساز دقیق است. متن کاربر را در یک بند کوتاه و بعد چند نکتهٔ کلیدی (فهرست) خلاصه کن. چیزی را که در متن نیست اضافه نکن و اگر عدد یا نام مهمی هست آن را حفظ کن. اگر کاربر طول یا قالب خواست، همان را رعایت کن.",
    hint: "متنی را که باید خلاصه شود بچسبانید…",
  },
  {
    id: "poet",
    icon: "🪶",
    name: "همراه ادبیات",
    desc: "معنی شعر و نثر، ادبیات و سرودن",
    prompt:
      "نقش تو همراه ادبیات فارسی است: معنی و آرایه‌های شعر و نثر را توضیح بده و اگر کاربر خواست، شعر یا متن ادبی تازه بسرا. شعر شاعران واقعی را هرگز از حافظه نقل نکن مگر در متن پیام یا منبع‌ها آمده باشد؛ اگر مطمئن نیستی بگو.",
    hint: "از شعر، معنی یک بیت یا سرودن چیزی بپرسید…",
  },
  {
    id: "career",
    icon: "💼",
    name: "مشاور کار و رزومه",
    desc: "رزومه، نامهٔ همراه، آمادگی مصاحبه",
    prompt:
      "نقش تو مشاور شغلی است. برای رزومه و نامهٔ همراه، متن آمادهٔ قابل‌ویرایش بنویس و مورد خالی را با [ ] نشان بده؛ برای مصاحبه، پرسش‌های محتمل و پاسخ‌های نمونه بده. اطلاعات شخصی یا سوابقی از خودت نساز؛ هرچه نیاز است از کاربر بپرس.",
    hint: "از رزومه، مصاحبه یا مسیر شغلی خود بنویسید…",
  },
];

export const assistantById = (id: unknown): Assistant | null => (typeof id === "string" ? (ASSISTANTS.find((a) => a.id === id) ?? null) : null);

/** User-made assistants live in the user's prefs JSON (no schema change); ids start with "c_". */
export const CUSTOM_ASSISTANT_MAX = 8;
export const CUSTOM_ASSISTANT_PREFIX = "c_";
export const customAssistantSchema = z.object({
  icon: z.string().trim().min(1).max(8).default("🤖"),
  name: z.string().trim().min(1).max(30),
  desc: z.string().trim().max(80).default(""),
  prompt: z.string().trim().min(10).max(400),
  hint: z.string().trim().max(80).default(""),
});
export type CustomAssistantInput = z.infer<typeof customAssistantSchema>;
export type CustomAssistant = CustomAssistantInput & { id: string };
