import { ImageResponse } from "next/og";

export const alt = "A meal plan shared on the coci community board";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

async function planTitle(id: string): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !/^[0-9a-f-]{36}$/i.test(id)) return "A plan from the board";
  try {
    const res = await fetch(
      `${url}/rest/v1/shared_plans?id=eq.${id}&select=title&hidden_at=is.null`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      },
    );
    if (!res.ok) return "A plan from the board";
    const rows = (await res.json()) as { title?: string }[];
    const title = rows[0]?.title?.trim();
    return title ? title.slice(0, 80) : "A plan from the board";
  } catch {
    return "A plan from the board";
  }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const title = await planTitle(id);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#F6F1E5",
          color: "#26301F",
          padding: "72px",
          fontFamily: "Georgia, 'Times New Roman', serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "#4A6B3A",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#F6F1E5",
              fontSize: "32px",
              fontWeight: 700,
            }}
          >
            c
          </div>
          <div style={{ fontSize: "38px", fontWeight: 700 }}>coci</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
          <div style={{ fontSize: "68px", lineHeight: 1.05, fontWeight: 700 }}>{title}</div>
          <div style={{ fontSize: "30px", color: "#5E6B55" }}>
            A meal plan shared on the community board.
          </div>
        </div>

        <div style={{ fontSize: "26px", color: "#5E6B55" }}>
          meals from your cocina · cook with what you have
        </div>
      </div>
    ),
    size,
  );
}
