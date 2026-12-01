// A small drawing of one look of a whole-page design's part (editor → Section designs; lib/design-parts.ts): grey blocks for photos,
// dark for words and buttons. One drawing per KIND of look — the six designs share the kinds (words on a photo, words beside a
// photo, big words with a small photo; a list, boxes, a sliding row), each in its own style on the page itself.
const P = "#cfd3d8", D = "#1f2328", L = "#9aa1a9", B = "#f4f5f6";

type Kind = "cover" | "beside" | "type" | "band" | "list" | "dark-list" | "boxes" | "feature" | "compact" | "rail";
/** Which drawing a look id gets, per part ("hero" or the design's list section). */
const KIND: Record<string, Kind> = {
  // banners
  "hero:cover": "cover", "hero:split": "beside", "hero:arch": "beside", "hero:frame": "beside", "hero:side": "beside", "hero:plate": "beside",
  "hero:type": "type", "hero:light": "band",
  // lists
  card: "list", rows: "list", sheet: "list", lines: "list", board: "dark-list", cards: "boxes", record: "boxes", feature: "feature", tiles: "rail", rail: "rail",
  "campus-courses:rows": "compact", "estate-listings:rows": "compact",
};

export function LookSketch({ part, id }: { part: string; id: string }) {
  const kind = KIND[`${part}:${id}`] ?? KIND[id] ?? (part === "hero" ? "cover" : "list");
  const body = (() => {
    if (kind === "cover") return (<><rect width="96" height="56" fill="#8b929a" /><rect y="30" width="96" height="26" fill="#4b5157" /><rect x="8" y="30" width="40" height="6" rx="1" fill="#fff" /><rect x="8" y="38" width="30" height="2" fill="#dfe2e5" /><rect x="8" y="44" width="16" height="5" rx="2.5" fill="#fff" /><rect x="27" y="44" width="16" height="5" rx="2.5" fill="none" stroke="#fff" /></>);
    if (kind === "beside") return (<><rect width="96" height="56" fill={B} /><rect x="6" y="16" width="30" height="6" rx="1" fill={D} /><rect x="6" y="25" width="24" height="2" fill={L} /><rect x="6" y="32" width="14" height="5" rx="2.5" fill={D} /><rect x="22" y="32" width="14" height="5" rx="2.5" fill="#fff" stroke={P} /><rect x="42" y="8" width="48" height="40" rx="4" fill={P} /></>);
    if (kind === "type") return (<><rect width="96" height="56" fill={B} /><circle cx="48" cy="13" r="8" fill={P} /><rect x="22" y="26" width="52" height="7" rx="1" fill={D} /><rect x="32" y="36" width="32" height="2" fill={L} /><rect x="31" y="43" width="16" height="5" rx="2.5" fill={D} /><rect x="49" y="43" width="16" height="5" rx="2.5" fill="#fff" stroke={P} /></>);
    if (kind === "band") return (<><rect width="96" height="56" fill="#fff" /><rect x="6" y="6" width="56" height="7" rx="1" fill={D} /><rect x="6" y="16" width="34" height="2" fill={L} /><rect x="6" y="22" width="16" height="5" rx="2.5" fill={D} /><rect x="6" y="32" width="84" height="20" rx="2" fill={P} /></>);
    if (kind === "list" || kind === "dark-list") {
      const dark = kind === "dark-list";
      return (<><rect width="96" height="56" fill={dark ? D : B} />{[8, 19, 30, 41].map((y) => <g key={y}><rect x="8" y={y} width="34" height="3" rx="1" fill={dark ? "#fff" : D} /><rect x="74" y={y} width="14" height="3" rx="1" fill={dark ? "#e7c58f" : L} /><line x1="8" y1={y + 7} x2="88" y2={y + 7} stroke={dark ? "#4b5157" : P} /></g>)}</>);
    }
    if (kind === "boxes") return (<><rect width="96" height="56" fill={B} />{[6, 51].map((x) => [5, 31].map((y) => <g key={`${x}-${y}`}><rect x={x} y={y} width="39" height="21" rx="3" fill="#fff" stroke={P} /><rect x={x + 4} y={y + 5} width="20" height="3" rx="1" fill={D} /><rect x={x + 4} y={y + 12} width="12" height="4" rx="2" fill={L} /></g>))}</>);
    if (kind === "feature") return (<><rect width="96" height="56" fill={B} /><rect x="6" y="4" width="84" height="22" rx="3" fill="#fff" stroke={P} /><rect x="10" y="8" width="44" height="14" rx="2" fill={P} /><rect x="60" y="12" width="24" height="5" rx="2.5" fill={D} /><rect x="6" y="30" width="41" height="22" rx="3" fill={P} /><rect x="49" y="30" width="41" height="22" rx="3" fill={P} /></>);
    if (kind === "compact") return (<><rect width="96" height="56" fill={B} />{[5, 31].map((y) => <g key={y}><rect x="6" y={y} width="84" height="21" rx="3" fill="#fff" stroke={P} /><rect x="11" y={y + 5} width="34" height="3" rx="1" fill={D} /><rect x="11" y={y + 12} width="22" height="3" rx="1" fill={L} /><rect x="70" y={y + 3} width="15" height="15" rx="2" fill={P} /></g>)}</>);
    return (<><rect width="96" height="56" fill={B} /><rect x="6" y="5" width="30" height="5" rx="1" fill={D} />{[6, 38, 70].map((x) => <rect key={x} x={x} y="16" width="30" height="36" rx="3" fill={P} />)}<rect x="90" y="16" width="6" height="36" fill={B} opacity=".6" /></>);
  })();
  return <svg viewBox="0 0 96 56" className="block w-full overflow-hidden rounded-lg" aria-hidden>{body}</svg>;
}
