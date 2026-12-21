"use client";

import type { PublicClubProfile } from "@/lib/public-portal/types";

function SponsorLogo({ ad }: { ad: PublicClubProfile["ads"][number] }) {
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={ad.imageUrl} alt={ad.name} className="h-16 w-28 shrink-0 rounded-xl object-cover" />
  );
  return ad.targetUrl ? (
    <a href={ad.targetUrl} target="_blank" rel="noreferrer" className="shrink-0">
      {image}
    </a>
  ) : (
    <div className="shrink-0">{image}</div>
  );
}

export function SponsorsMarquee({ ads }: { ads: PublicClubProfile["ads"] }) {
  if (ads.length === 0) return null;
  const loop = ads.length === 1 ? ads : [...ads, ...ads];
  return (
    <section className="min-w-0 max-w-full space-y-2">
      <h2 className="text-sm font-medium text-slate-300">Sponsors</h2>
      <div className={ads.length === 1 ? "w-full max-w-full overflow-x-clip" : "public-sponsors-marquee-wrap w-full max-w-full overflow-x-clip"}>
        <div className={ads.length === 1 ? "flex gap-3" : "public-sponsors-marquee flex w-max gap-3"}>
          {loop.map((ad, index) => (
            <SponsorLogo key={`${ad.id}-${index}`} ad={ad} />
          ))}
        </div>
      </div>
    </section>
  );
}
