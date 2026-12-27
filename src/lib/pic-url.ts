// An address a picture of a website may have. Pure: the save route, the editor and the tests use the one rule.
/** https, or one of this website's own files: a website that came from a template wears "/art/tpl/…" photos and an "/api/monogram/…" logo.
 *  Until 28 Dec 2026 a Save took only https, so the first Save on such a website silently lost its logo and its banner photos. Never
 *  "//other-site", a script or a data: address. "" = not a picture address. */
export function picUrl(v: unknown, max = 400): string {
  return typeof v === "string" && v.length <= max && /^(?:https:\/\/|\/(?!\/))[^\s"'<>\\]+$/.test(v) ? v : "";
}
