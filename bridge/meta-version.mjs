// The one place for Meta's Graph version in the jobs (Facebook, Instagram). The app has the same number in src/lib/meta-version.ts,
// with the dates and what to read before changing it; src/lib/meta-version.test.mjs fails when the two differ.
export const META_GRAPH_VERSION = "v26.0";
export const META_GRAPH = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
/** Videos for reels and video stories are handed over at this address (+ the video's id). */
export const META_VIDEO_UPLOAD = `https://rupload.facebook.com/video-upload/${META_GRAPH_VERSION}`;
