// Two lines every screen needs when its data does not come, in the language saved on this device.
// Plain functions (no hook), so a load function can use them without the language in its dependency list.
const hindi = () => { try { return typeof localStorage !== "undefined" && localStorage.getItem("akp-ui-lang") === "hi"; } catch { return false; } };
/** The server answered, but not with the data. */
export const noLoad = () => (hindi() ? "खुल नहीं पाया। दोबारा कोशिश करें।" : "Could not load. Please try again.");
/** The request never reached the server. */
export const noNet = () => (hindi() ? "इंटरनेट नहीं है। Connection देखकर दोबारा कोशिश करें।" : "No internet. Check your connection and try again.");
