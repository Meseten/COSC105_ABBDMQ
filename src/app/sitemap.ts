import type { MetadataRoute } from "next";

/**
 * Public surfaces only. Personal cookbook rows are private and /recipes is
 * disallowed in robots.ts, so the public "recipes" are board posts whose
 * visibility is public and that have not been auto-hidden by reports.
 */

export const revalidate = 3600;

function siteBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://cocicoci.vercel.app").replace(
    /\/$/,
    "",
  );
}

async function publicPosts(): Promise<MetadataRoute.Sitemap> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return [];

  try {
    const res = await fetch(
      `${url}/rest/v1/shared_plans?select=id,created_at&hidden_at=is.null&visibility=eq.public&order=created_at.desc&limit=1000`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        next: { revalidate: 3600 },
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as { id?: string; created_at?: string }[];
    return rows
      .filter((row): row is { id: string; created_at?: string } => Boolean(row.id))
      .map((row) => ({
        url: `${siteBase()}/community/${row.id}`,
        lastModified: row.created_at ? new Date(row.created_at) : new Date(),
        changeFrequency: "weekly",
        priority: 0.6,
      }));
  } catch {
    // A sitemap must still render when Supabase is unreachable.
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteBase();
  const pages: MetadataRoute.Sitemap = [
    { url: base, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    {
      url: `${base}/community`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.8,
    },
    { url: `${base}/assistant`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/login`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/terms`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/privacy`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
  ];
  return [...pages, ...(await publicPosts())];
}
