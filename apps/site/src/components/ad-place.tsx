import { hasAds, type Language } from "../languages";
import type { AdPlaceId, SiteConfig } from "../site";
import { common } from "../text/common";

/** One of the two ad places of a guide. It is not there at all until the owner has its ID. */
export function AdPlace({
  place,
  site,
  language,
}: {
  place: AdPlaceId;
  site: SiteConfig;
  language: Language;
}) {
  const slot = site.adsenseSlots[place];

  if (!site.adsensePublisherId || !slot || !hasAds(language)) {
    return null;
  }

  return (
    <aside className="ad-place" aria-label={common[language].advertisement}>
      <p>{common[language].advertisement}</p>
      <ins
        className="adsbygoogle"
        data-ad-client={`ca-${site.adsensePublisherId}`}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
