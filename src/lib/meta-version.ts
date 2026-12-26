// The one place for Meta's Graph version in the app: Facebook, Instagram, ads and lead forms. The jobs on the server have the same
// number in bridge/meta-version.mjs (meta-version.test.mjs fails when the two differ, or when a version is written anywhere else).
// WhatsApp keeps its own: WA_GRAPH_VERSION in wa-api-calc.ts.
//
// Dates as read on developers.facebook.com on 26 Dec 2026: v21.0 ends 21 Jan 2027. ADS END SOONER than the rest: a version works
// for ads about a year (v24.0 ended 10 Nov 2026, v25.0 ends 23 Feb 2027), for posts and comments about two. v26.0 is of 29 Jul 2026,
// so look again by June 2027. Before a new number: read the changelog AND the reference page of each thing we read
// (that Page recommendations are gone is written only in the reference).
export const META_GRAPH_VERSION = "v26.0";
export const META_GRAPH = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
/** The Facebook login window. */
export const META_LOGIN_DIALOG = `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`;
