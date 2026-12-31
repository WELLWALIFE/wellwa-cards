// Staff logins (owner, 24 Dec 2026): the ticks, what each tick opens, and the ready-made designations. Pure (staff.test.mjs) — the screens,
// the server's check (lib/staff-server.ts, poster-server.ts) and the add form all read this one list. Anything not named here is closed.
export type StaffTask = "crm" | "crm_all" | "bill" | "stock" | "expense" | "accounts" | "ca" | "orders" | "jewellery" | "poster" | "website" | "work";
export type StaffTaskInfo = { key: StaffTask; emoji: string; en: string; hi: string; noteEn: string; noteHi: string; /** shown under this tick, only when it is on */ under?: StaffTask; /** only when the shop has this module */ module?: "orders" | "jewellery" };

export const STAFF_TASKS: StaffTaskInfo[] = [
  { key: "crm", emoji: "👥", en: "Customers (CRM)", hi: "ग्राहक (CRM)", noteEn: "Calls, WhatsApp and follow-ups of the customers given to them", noteHi: "जो ग्राहक इन्हें दिए गए, उनके call, WhatsApp और follow-up" },
  { key: "crm_all", emoji: "👁️", en: "See every customer", hi: "सारे ग्राहक दिखें", noteEn: "Off = only the customers you give them", noteHi: "बंद = सिर्फ़ वो ग्राहक जो आप इन्हें दें", under: "crm" },
  { key: "bill", emoji: "🧾", en: "Bills and estimates", hi: "बिल और estimate", noteEn: "Make a bill or a quotation and send it", noteHi: "बिल या quotation बनाना और भेजना" },
  { key: "stock", emoji: "📦", en: "Purchase and stock", hi: "ख़रीद और stock", noteEn: "Add items, purchases and stock", noteHi: "Item, ख़रीद और stock चढ़ाना" },
  { key: "expense", emoji: "💸", en: "Expenses", hi: "ख़र्चे", noteEn: "Write the daily expenses", noteHi: "रोज़ के ख़र्चे लिखना" },
  { key: "accounts", emoji: "📈", en: "All accounts and profit", hi: "पूरा हिसाब और मुनाफ़ा", noteEn: "Every bill, udhaar, cost, profit and reports; cancel a bill", noteHi: "सारे बिल, उधार, लागत, मुनाफ़ा और reports; बिल रद्द करना" },
  { key: "ca", emoji: "📚", en: "The CA's work", hi: "CA का काम", noteEn: "For your CA: sees all accounts, asks you about an entry, locks a month, downloads the year's file; cannot change bills or expenses", noteHi: "आपके CA के लिए: पूरा हिसाब देखना, entry पर सवाल पूछना, महीना lock करना, साल की file लेना; बिल और ख़र्चे नहीं बदल सकते" },
  { key: "orders", emoji: "🧵", en: "Orders and job cards", hi: "Orders और job card", noteEn: "Book orders and move them along", noteHi: "Order बुक करना और आगे बढ़ाना", module: "orders" },
  { key: "jewellery", emoji: "💍", en: "Jewellery counter", hi: "Jewellery का counter", noteEn: "Jewellery bills and orders", noteHi: "Jewellery के बिल और order", module: "jewellery" },
  { key: "poster", emoji: "✨", en: "Posters", hi: "Poster", noteEn: "See, change and share the daily posters; uses your plan and credits", noteHi: "रोज़ के poster देखना, बदलना, भेजना; आपका plan और credits लगेंगे" },
  { key: "website", emoji: "🌐", en: "Website and products", hi: "Website और products", noteEn: "Change the website's words, photos, buttons, products and reviews; the business's name and address stay yours", noteHi: "Website के शब्द, photo, button, products और reviews बदलना; बिज़नेस का नाम-पता सिर्फ़ आप बदलेंगे" },
  { key: "work", emoji: "📋", en: "Work from the AI Manager", hi: "AI Manager से काम", noteEn: "Gets work and gives attendance on WhatsApp; needs no login", noteHi: "WhatsApp पर काम मिलेगा और हाज़िरी लगेगी; login की ज़रूरत नहीं" },
];
const KEYS = STAFF_TASKS.map((t) => t.key);
/** What the owner ticked, cleaned: known ticks only, once each, and "every customer" only with the CRM. */
export function cleanTasks(v: unknown): StaffTask[] {
  const s = new Set(Array.isArray(v) ? v.map(String) : []);
  return KEYS.filter((k) => s.has(k) && (k !== "crm_all" || s.has("crm")));
}
/** Everything but the AI Manager's WhatsApp work happens inside the app, so it needs a login. */
export const needsLogin = (tasks: readonly string[]) => tasks.some((t) => t !== "work");

/** Choosing a designation fills the ticks; the owner then adds or takes away. */
export const DESIGNATIONS: { en: string; hi: string; tasks: StaffTask[] }[] = [
  { en: "Sales", hi: "Sales", tasks: ["crm", "bill", "work"] },
  { en: "Customer care", hi: "Customer care", tasks: ["crm", "crm_all", "work"] },
  { en: "Accounts", hi: "Accounts", tasks: ["bill", "expense", "accounts", "work"] },
  { en: "CA", hi: "CA", tasks: ["ca"] },
  { en: "Store and purchase", hi: "Store और ख़रीद", tasks: ["stock", "expense", "work"] },
  { en: "Marketing", hi: "Marketing", tasks: ["poster", "website", "work"] },
  { en: "Technician", hi: "Technician", tasks: ["work"] },
  { en: "Manager", hi: "Manager", tasks: ["crm", "crm_all", "bill", "stock", "expense", "accounts", "work"] },
];

/** The Bills & accounts rights (lib/mobile.ts MS_RIGHTS) that go with the ticks. Settings are never a staff login's. */
export function billRights(tasks: readonly string[]): ("bill" | "stock" | "expense" | "reports" | "cost" | "cancel" | "discount" | "books")[] {
  const has = (t: string) => tasks.includes(t);
  return [...(has("bill") || has("accounts") ? ["bill" as const] : []), ...(has("stock") ? ["stock" as const] : []), ...(has("expense") || has("accounts") ? ["expense" as const] : []),
    ...(has("accounts") ? (["reports", "cost", "cancel", "discount"] as const) : []), ...(has("ca") ? ["books" as const] : [])];
}

/* ---------------- what a tick opens on the server ---------------- */
type Rule = { path: RegExp; any: StaffTask[] | "all"; /** "staff": the route knows workspaces itself; "owner": it works as the business's own account */ as: "staff" | "owner"; methods?: string[] };
const R = (list: string) => new RegExp(`^/api/(?:${list})(?:/|$)`);
const RULES: Rule[] = [
  { path: R("staff/me|staff/password|staff/attendance|crm/workspace"), any: "all", as: "staff" },
  { path: R("crm/(?:ai|analytics|block|bulk|call|calls|duplicates|fields|followup|inbox|lead|leaderboard|leads|merge|products|quotes|read-all|reports|sales|send|targets|tasks|templates|thread|today|upload|phone-ai/call)"), any: ["crm"], as: "staff" },
  { path: R("mobile"), any: ["bill", "stock", "expense", "accounts", "ca"], as: "staff" },
  { path: R("jobs(?!/staff)"), any: ["orders"], as: "staff" },
  { path: R("jewellery"), any: ["jewellery"], as: "staff" },
  { path: R("poster/(?:profiles|plan|brand)"), any: ["poster", "website"], as: "owner", methods: ["GET"] },
  { path: R("poster/(?:today|calendar|history|idea|caption|remake|carousel|share)"), any: ["poster"], as: "owner" },
  { path: R("poster/(?:testimonials|upload)"), any: ["poster", "website"], as: "owner" },
  { path: R("poster/products"), any: ["website"], as: "owner" },
  { path: R("card/(?:edit|facts|photos|product-photo|versions)|site/(?:photo|slides|photo-check|slot-ai|status|bake|kit-sections|peek)"), any: ["website"], as: "owner" },
];
/** How a staff login may use a route: "staff" (as themselves inside the business), "owner" (the business's own screen) or null = closed. */
export function routeFor(path: string, method: string, tasks: readonly string[]): "staff" | "owner" | null {
  const r = RULES.find((x) => x.path.test(path) && (!x.methods || x.methods.includes(method.toUpperCase())));
  if (!r) return null;
  return r.any === "all" || r.any.some((t) => tasks.includes(t)) ? r.as : null;
}

/* ---------------- what a tick opens on the screen ---------------- */
export type StaffTile = { href: string; emoji: string; en: string; hi: string; any: StaffTask[] };
export const STAFF_TILES: StaffTile[] = [
  { href: "/poster/crm", emoji: "👥", en: "CRM", hi: "CRM", any: ["crm"] },
  { href: "/poster/crm/leaderboard", emoji: "🏆", en: "Leaderboard", hi: "Leaderboard", any: ["crm"] },
  { href: "/poster/mobile/bill", emoji: "🧾", en: "New bill", hi: "नया बिल", any: ["bill", "accounts"] },
  { href: "/poster/mobile/bills", emoji: "💰", en: "Bills", hi: "बिल", any: ["bill", "accounts"] },
  { href: "/poster/mobile/papers", emoji: "🚚", en: "Challan and other papers", hi: "चालान और बाक़ी काग़ज़", any: ["bill", "stock", "accounts"] },
  { href: "/poster/mobile/items", emoji: "📦", en: "Items and stock", hi: "Item और stock", any: ["stock"] },
  { href: "/poster/mobile/purchase", emoji: "🛒", en: "Purchase", hi: "ख़रीद", any: ["stock"] },
  { href: "/poster/mobile/expenses", emoji: "💸", en: "Expenses", hi: "ख़र्चे", any: ["expense", "accounts"] },
  { href: "/poster/mobile/close", emoji: "🧮", en: "Day close", hi: "दिन का हिसाब", any: ["accounts"] },
  { href: "/poster/mobile/ledger", emoji: "📔", en: "Customer accounts", hi: "ग्राहक का खाता", any: ["accounts"] },
  { href: "/poster/mobile/collect", emoji: "💰", en: "Collect today", hi: "आज किससे लेना है", any: ["accounts"] },
  { href: "/poster/mobile/reports", emoji: "📈", en: "Reports", hi: "Reports", any: ["accounts"] },
  { href: "/poster/mobile/books", emoji: "📚", en: "Books for the CA", hi: "CA के लिए हिसाब", any: ["ca", "accounts"] },
  { href: "/poster/orders", emoji: "🧵", en: "Orders", hi: "Orders", any: ["orders"] },
  { href: "/poster/jewellery", emoji: "💍", en: "Jewellery", hi: "Jewellery", any: ["jewellery"] },
  { href: "/poster/history", emoji: "✨", en: "Posters", hi: "Poster", any: ["poster"] },
  { href: "/poster/calendar", emoji: "📅", en: "Month plan", hi: "महीने का plan", any: ["poster"] },
  { href: "/poster/idea", emoji: "💡", en: "Post from an idea", hi: "Idea से post", any: ["poster"] },
  { href: "/poster/website/edit", emoji: "🖌️", en: "Website", hi: "Website", any: ["website"] },
  { href: "/poster/products", emoji: "🛍️", en: "Products", hi: "Products", any: ["website"] },
  { href: "/poster/testimonials", emoji: "⭐", en: "Reviews", hi: "Reviews", any: ["poster", "website"] },
];
export const tilesFor = (tasks: readonly string[]) => STAFF_TILES.filter((t) => t.any.some((k) => tasks.includes(k)));
/** Screens the website editor shows inside itself. (The set-up screens, /poster/onboard, are not here on purpose: they save the owner's own account.) */
const EDITOR_INNER = ["/poster/d/editor", "/poster/site/seo", "/poster/embed-done"];
/** May this staff login open this screen? Home ("/poster") is always theirs; a screen no tile opens is closed. */
export function pageOk(path: string, tasks: readonly string[]): boolean {
  const p = path.replace(/\/+$/, "") || "/";
  if (p === "/poster") return true;
  const under = (base: string) => p === base || p.startsWith(`${base}/`);
  if (under("/poster/mobile")) return p !== "/poster/mobile/settings" && ["bill", "stock", "expense", "accounts", "ca"].some((t) => tasks.includes(t));
  if (tasks.includes("website") && EDITOR_INNER.some(under)) return true;
  return tilesFor(tasks).some((t) => under(t.href));
}

/* ---------------- the login itself ---------------- */
/** The sign-in address of a staff login (nobody sees it): the team row's id, so one mobile can work in two businesses with two passwords. */
export const staffEmail = (rowId: string) => `staff-${rowId}@staff.neuraledge.me`;
/** Easy to type from a WhatsApp message, hard to guess: three letters and five digits. `pick(n)` gives a random whole number below n. */
export function newPassword(pick: (n: number) => number): string {
  const L = "abcdefghjkmnpqrstuvwxyz", D = "23456789";
  return Array.from({ length: 3 }, () => L[pick(L.length)]).join("") + Array.from({ length: 5 }, () => D[pick(D.length)]).join("");
}
/** "" = fine; otherwise why not. */
export function passwordProblem(pw: string, phone = ""): "" | "short" | "easy" {
  if (pw.length < 8 || pw.length > 72) return "short";
  const d = phone.replace(/\D/g, "").slice(-10);
  if (/^(.)\1+$/.test(pw) || (d && pw.includes(d)) || /^(12345678|123456789|1234567890|password|password1|qwertyui)$/i.test(pw)) return "easy";
  return "";
}
/** The message the owner sends to the person from their own WhatsApp. */
export const APP_LINK = "https://play.google.com/store/apps/details?id=com.shubhora.app";
export function loginMessage(o: { name: string; business: string; phone: string; password: string; url: string; hi: boolean }): string {
  const n = o.phone.replace(/\D/g, "").slice(-10);
  return o.hi
    ? `नमस्ते ${o.name} जी, ${o.business} में आपका Staff login बन गया है।\n\n1. App download करें: ${APP_LINK}\n   (iPhone या computer पर: ${o.url})\n2. Staff login दबाएँ\n3. Mobile: ${n}\n4. Password: ${o.password}\n\nपहली बार में अपना नया password बना लें। ये message किसी और को न भेजें।`
    : `Hello ${o.name}, your Staff login for ${o.business} is ready.\n\n1. Download the app: ${APP_LINK}\n   (On an iPhone or a computer: ${o.url})\n2. Tap Staff login\n3. Mobile: ${n}\n4. Password: ${o.password}\n\nYou will make your own password the first time. Please do not forward this message.`;
}
