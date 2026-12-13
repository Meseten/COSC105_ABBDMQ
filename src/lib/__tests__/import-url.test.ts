import { describe, expect, it } from "vitest";
import { htmlToText } from "../import-url";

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

  it("decodes numeric entities and caps the output", () => {
    const text = htmlToText(`<p>${"a".repeat(20_000)} &#39;ok&#39;</p>`);
    expect(text.length).toBeLessThanOrEqual(12_000);
    expect(htmlToText("<p>&#39;ok&#39;</p>")).toBe("'ok'");
  });
});
