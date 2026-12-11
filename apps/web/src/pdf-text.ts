/**
 * Client-side PDF → plain text for chat attachments (nothing is uploaded except the extracted text).
 * pdf.js is loaded lazily so it costs nothing until someone attaches a PDF.
 */
export interface PdfText {
  text: string;
  pages: number;
  /** true when we stopped early (page or character limit) */
  truncated: boolean;
}

export const PDF_MAX_BYTES = 8_000_000;
export const PDF_MAX_PAGES = 40;
export const PDF_MAX_CHARS = 120_000;

type PdfjsModule = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

let loading: Promise<PdfjsModule> | null = null;
function loadPdfjs(): Promise<PdfjsModule> {
  loading ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((m) => {
    if (typeof window !== "undefined") {
      // browser: a real worker; Node (tests) falls back to pdf.js's in-process "fake worker"
      m.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
    }
    return m;
  });
  return loading;
}

/** Joins one page's text items into lines using their vertical position (a new line when the baseline changes). */
export function itemsToLines(items: { str: string; transform?: number[]; hasEOL?: boolean }[]): string {
  let out = "";
  let lastY: number | null = null;
  for (const it of items) {
    const y = it.transform?.[5] ?? null;
    if (out && lastY !== null && y !== null && Math.abs(y - lastY) > 2) out += "\n";
    else if (out && !out.endsWith(" ") && !out.endsWith("\n") && it.str && !it.str.startsWith(" ")) out += " ";
    out += it.str;
    if (it.hasEOL && !out.endsWith("\n")) out += "\n";
    if (y !== null) lastY = y;
  }
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function extractPdfText(
  data: ArrayBuffer | Uint8Array,
  limits: { maxPages?: number; maxChars?: number } = {},
): Promise<PdfText> {
  const maxPages = limits.maxPages ?? PDF_MAX_PAGES;
  const maxChars = limits.maxChars ?? PDF_MAX_CHARS;
  const pdfjs = await loadPdfjs();
  const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0));
  const task = pdfjs.getDocument({ data: bytes, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  try {
    const parts: string[] = [];
    let chars = 0;
    let truncated = doc.numPages > maxPages;
    const last = Math.min(doc.numPages, maxPages);
    for (let p = 1; p <= last; p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      const t = itemsToLines(tc.items.filter((i): i is typeof i & { str: string } => "str" in i));
      page.cleanup();
      if (!t) continue;
      parts.push(`--- صفحه ${p} ---\n${t}`);
      chars += t.length;
      if (chars >= maxChars) {
        truncated = truncated || p < last;
        break;
      }
    }
    let text = parts.join("\n\n");
    if (text.length > maxChars) {
      text = text.slice(0, maxChars);
      truncated = true;
    }
    return { text, pages: doc.numPages, truncated };
  } finally {
    void task.destroy();
  }
}
