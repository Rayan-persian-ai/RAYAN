import { describe, expect, it } from "vitest";
import { extractPdfText, itemsToLines } from "../src/pdf-text";

/** Builds a tiny valid multi-page PDF (Helvetica text only) so extraction is tested on a real file, not a mock. */
function makePdf(pages: string[][]): Uint8Array {
  const objs: string[] = [];
  const kids: number[] = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  let n = 4;
  for (const lines of pages) {
    const content = "BT /F1 14 Tf 72 720 Td 18 TL " + lines.map((l) => `(${l.replace(/[()\\]/g, "\\$&")}) Tj T*`).join(" ") + " ET";
    objs[n] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
    objs[n + 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${n} 0 R >>`;
    kids.push(n + 1);
    n += 2;
  }
  objs[2] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offs[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + offs.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}

describe("PDF text extraction", () => {
  it("reads text page by page from a real PDF", async () => {
    const r = await extractPdfText(makePdf([["Hello RAYAN", "second line"], ["page two text"]]));
    expect(r.pages).toBe(2);
    expect(r.truncated).toBe(false);
    expect(r.text).toContain("--- صفحه 1 ---");
    expect(r.text).toContain("Hello RAYAN");
    expect(r.text).toContain("second line");
    expect(r.text).toContain("--- صفحه 2 ---\npage two text");
  });

  it("stops at the page and character limits and says so", async () => {
    const pdf = makePdf([["aaa"], ["bbb"], ["ccc"]]);
    const byPages = await extractPdfText(pdf, { maxPages: 2 });
    expect(byPages.truncated).toBe(true);
    expect(byPages.text).toContain("bbb");
    expect(byPages.text).not.toContain("ccc");
    const byChars = await extractPdfText(pdf, { maxChars: 5 });
    expect(byChars.truncated).toBe(true);
    expect(byChars.text.length).toBeLessThanOrEqual(5);
  });

  it("rejects garbage instead of returning empty text", async () => {
    await expect(extractPdfText(new TextEncoder().encode("not a pdf at all"))).rejects.toBeTruthy();
  });

  it("joins items into lines by baseline", () => {
    const t = itemsToLines([
      { str: "سلام", transform: [1, 0, 0, 1, 10, 700] },
      { str: "دنیا", transform: [1, 0, 0, 1, 50, 700] },
      { str: "خط بعد", transform: [1, 0, 0, 1, 10, 680] },
    ]);
    expect(t).toBe("سلام دنیا\nخط بعد");
  });
});
