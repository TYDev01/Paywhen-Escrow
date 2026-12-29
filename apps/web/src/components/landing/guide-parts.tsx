import { GUIDES, type Guide } from "@/lib/guides";
import { GUIDE_ART } from "./art";

const ART_BG = ["#000", "#ffd60a", "#f5f5f7"];

/** The illustration and its background for a guide, matching its card on the landing page. */
export function guideArt(guide: Guide) {
  const i = Math.max(0, GUIDES.indexOf(guide)) % GUIDE_ART.length;
  return { svg: GUIDE_ART[i], bg: ART_BG[i] };
}

export function GuideCards({ guides }: { guides: Guide[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: "40px 24px" }}>
      {guides.map((g) => {
        const art = guideArt(g);
        return (
          <a key={g.slug} className="card reveal" href={`/guides/${g.slug}`} style={{ textDecoration: "none", color: "#1d1d1f", display: "block" }}>
            <div style={{ height: 240, borderRadius: 24, background: art.bg, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }} dangerouslySetInnerHTML={{ __html: art.svg }} />
            <div style={{ marginTop: 20, fontSize: 13, color: "#6e6e73" }}>{g.category}</div>
            <h3 style={{ margin: "6px 0 0", fontSize: 22, letterSpacing: "-0.02em", lineHeight: 1.25 }}>{g.title}</h3>
            <p style={{ margin: "10px 0 0", fontSize: 16, lineHeight: 1.5, color: "#6e6e73" }}>{g.summary}</p>
          </a>
        );
      })}
    </div>
  );
}
