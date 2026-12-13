import { describe, expect, it } from "vitest";
import { exceedsLimit, htmlToText, isBlockedAddress, isReadableType } from "../import-url";

describe("htmlToText", () => {
  it("drops scripts, styles and tags but keeps recipe lines", () => {
    const html = `
      <html><head><style>.x{color:red}</style>
      <script>alert("no")</script></head>
      <body><h1>Lola's Tinola</h1>
      <ul><li>1 whole chicken</li><li>2 cups rice</li></ul>
      <p>Simmer &amp; serve.</p></body></html>`;
    const text = htmlToText(html);
    expect(text).toContain("Lola's Tinola");
    expect(text).toContain("1 whole chicken");
    expect(text).toContain("Simmer & serve.");
    expect(text).not.toContain("color:red");
    expect(text).not.toContain("alert");
  });

  it("refuses pages that are not text", () => {
    expect(isReadableType("text/html; charset=utf-8")).toBe(true);
    expect(isReadableType("application/xhtml+xml")).toBe(true);
    expect(isReadableType("text/plain")).toBe(true);
    expect(isReadableType("image/jpeg")).toBe(false);
    expect(isReadableType("application/pdf")).toBe(false);
  });

  it("refuses a body above the ceiling", () => {
    expect(exceedsLimit(1_500_000)).toBe(false);
    expect(exceedsLimit(1_500_001)).toBe(true);
    expect(exceedsLimit(Number.NaN)).toBe(false);
  });

  it("blocks private, loopback, link-local and metadata addresses", () => {
    for (const ip of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.4.9",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(isBlockedAddress(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"]) {
      expect(isBlockedAddress(ip), ip).toBe(false);
    }
  });

  it("decodes numeric entities and caps the output", () => {
    const text = htmlToText(`<p>${"a".repeat(20_000)} &#39;ok&#39;</p>`);
    expect(text.length).toBeLessThanOrEqual(12_000);
    expect(htmlToText("<p>&#39;ok&#39;</p>")).toBe("'ok'");
  });
});
