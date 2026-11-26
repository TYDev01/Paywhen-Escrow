// Known delivery/courier companies. `url` is a template with {tracking}
// replaced by the tracking number; carriers without a reliable deep-link use
// their tracking landing page (null template → base page via `page`).
export interface Carrier {
  code: string;
  name: string;
  url: string | null; // template with {tracking}, or null
  page?: string; // fallback landing page when url is null
}

export const CARRIERS: Carrier[] = [
  { code: "DHL", name: "DHL", url: "https://www.dhl.com/en/express/tracking.html?AWB={tracking}&brand=DHL" },
  { code: "FEDEX", name: "FedEx", url: "https://www.fedex.com/fedextrack/?trknbr={tracking}" },
  { code: "UPS", name: "UPS", url: "https://www.ups.com/track?tracknum={tracking}" },
  { code: "USPS", name: "USPS", url: "https://tools.usps.com/go/TrackConfirmAction?tLabels={tracking}" },
  { code: "GIG", name: "GIG Logistics", url: "https://giglogistics.com/tracking?waybill={tracking}", page: "https://giglogistics.com/track" },
  { code: "DHL_NG", name: "DHL Nigeria", url: "https://www.dhl.com/ng-en/home/tracking.html?tracking-id={tracking}" },
  { code: "NIPOST", name: "NIPOST", url: null, page: "https://www.nipost.gov.ng/" },
  { code: "OTHER", name: "Other / not listed", url: null },
];

const BY_CODE = new Map(CARRIERS.map((c) => [c.code, c]));

export function findCarrier(code: string): Carrier | undefined {
  return BY_CODE.get(code);
}

/** Build a tracking URL for a carrier + tracking number, or null if none. */
export function trackingUrl(code: string | null, tracking: string | null): string | null {
  if (!code) return null;
  const carrier = BY_CODE.get(code);
  if (!carrier) return null;
  if (carrier.url && tracking) return carrier.url.replace("{tracking}", encodeURIComponent(tracking.trim()));
  return carrier.page ?? null;
}

export function carrierLabel(code: string | null, carrierName: string | null): string {
  if (!code) return "—";
  if (code === "OTHER") return carrierName?.trim() || "Other";
  return BY_CODE.get(code)?.name ?? code;
}
