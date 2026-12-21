export function publicSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/$/, "");
}

export function publicClubUrl(slug: string, path = ""): string {
  const origin = publicSiteOrigin();
  const suffix = path ? `/${path.replace(/^\//, "")}` : "";
  return origin ? `${origin}/${slug}${suffix}` : `/${slug}${suffix}`;
}
