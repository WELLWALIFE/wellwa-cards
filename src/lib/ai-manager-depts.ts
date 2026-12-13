// AI Manager: the standard departments of a company (owner, 13 Dec 2026: "badi se badi company ka jo system hota hai"). The owner
// ticks the ones a company has (or types its own); each comes with the fixed work such a department usually does, offered as a
// one-tap start — nothing is added by itself. Safe to import on the client.
export type StdDept = { kind: string; en: string; hi: string; duties: { title: string; freq: "daily" | "weekly" | "monthly" }[] };

export const STD_DEPTS: StdDept[] = [
  { kind: "management", en: "Management", hi: "Management (प्रबंधन)", duties: [{ title: "हफ़्ते की review: हर department के नतीजे देखें", freq: "weekly" }] },
  { kind: "sales", en: "Sales", hi: "Sales (बिक्री)", duties: [{ title: "आज की calls, visits, demo और sale की गिनती भेजें", freq: "daily" }, { title: "पुराने interested ग्राहकों को follow-up", freq: "daily" }] },
  { kind: "marketing", en: "Marketing", hi: "Marketing (प्रचार)", duties: [{ title: "आज की post / ad और आई leads की गिनती भेजें", freq: "daily" }] },
  { kind: "dealers", en: "Dealers & Distribution", hi: "Dealer / Distributor network", duties: [{ title: "Dealers के order और बकाया की list भेजें", freq: "weekly" }] },
  { kind: "production", en: "Production", hi: "Production (उत्पादन)", duties: [{ title: "आज कितने unit बने और कितने खराब निकले, भेजें", freq: "daily" }] },
  { kind: "purchase", en: "Purchase", hi: "Purchase (खरीद)", duties: [{ title: "कम पड़ रहे माल की list और order की स्थिति भेजें", freq: "weekly" }] },
  { kind: "stores", en: "Stores & Inventory", hi: "Store / Stock", duties: [{ title: "आज का stock: क्या आया, क्या गया, क्या कम है", freq: "daily" }] },
  { kind: "quality", en: "Quality", hi: "Quality (जाँच)", duties: [{ title: "आज की जाँच: कितने pass, कितने fail और क्यों", freq: "daily" }] },
  { kind: "dispatch", en: "Dispatch & Logistics", hi: "Dispatch / Delivery", duties: [{ title: "आज कितने order भेजे, कितने बाकी हैं", freq: "daily" }] },
  { kind: "service", en: "Service & Installation", hi: "Service / Installation", duties: [{ title: "आज की service calls: कितनी पूरी, कितनी बाकी", freq: "daily" }] },
  { kind: "support", en: "Customer Support", hi: "Customer Support (शिकायत)", duties: [{ title: "आज की शिकायतें: कितनी आईं, कितनी सुलझीं", freq: "daily" }] },
  { kind: "accounts", en: "Accounts & Finance", hi: "Accounts (हिसाब)", duties: [{ title: "आज का cash / bank: कितना आया, कितना गया", freq: "daily" }, { title: "GST / TDS / बिजली-किराया जैसी तारीख़ें जाँचें", freq: "monthly" }] },
  { kind: "collections", en: "Collections", hi: "वसूली (बकाया)", duties: [{ title: "बकाया वाले ग्राहकों को call, और आई रकम भेजें", freq: "daily" }] },
  { kind: "hr", en: "HR & Admin", hi: "HR / Admin (स्टाफ़)", duties: [{ title: "आज की हाज़िरी: कौन आया, कौन छुट्टी पर", freq: "daily" }, { title: "Salary और advance का हिसाब तैयार करें", freq: "monthly" }] },
  { kind: "operations", en: "Operations / Plant", hi: "Operations / Plant", duties: [{ title: "Plant की आज की reading, supply और कोई खराबी भेजें", freq: "daily" }] },
  { kind: "maintenance", en: "Maintenance", hi: "Maintenance (मरम्मत)", duties: [{ title: "Machines की हफ़्ते की जाँच", freq: "weekly" }] },
  { kind: "it", en: "IT & Software", hi: "IT / Software", duties: [{ title: "Website / app / system चल रहे हैं, जाँच कर बताएँ", freq: "weekly" }] },
  { kind: "legal", en: "Legal & Compliance", hi: "Legal / कागज़ी काम", duties: [{ title: "License, registration और notice की तारीख़ें जाँचें", freq: "monthly" }] },
  { kind: "rnd", en: "R&D / Product", hi: "R&D / नया product", duties: [{ title: "नए product / सुधार की प्रगति बताएँ", freq: "weekly" }] },
  { kind: "training", en: "Training", hi: "Training (प्रशिक्षण)", duties: [{ title: "इस हफ़्ते की training: किसे, क्या सिखाया", freq: "weekly" }] },
];
export const stdDept = (kind: string) => STD_DEPTS.find((d) => d.kind === kind);
export const FREQ_HI: Record<string, string> = { daily: "रोज़", weekly: "हर हफ़्ते", monthly: "हर महीने" };
export const FREQ_EN: Record<string, string> = { daily: "Daily", weekly: "Weekly", monthly: "Monthly" };

/** The numbers a standard department usually counts every day (one tap adds them; the owner sets the monthly target per person). */
export const STD_METRICS: Record<string, { name: string; unit: "" | "₹" }[]> = {
  sales: [{ name: "Calls", unit: "" }, { name: "Visits / Demo", unit: "" }, { name: "Sales", unit: "" }, { name: "Sale amount", unit: "₹" }],
  marketing: [{ name: "Leads", unit: "" }, { name: "Posts / Ads", unit: "" }],
  dealers: [{ name: "Dealer orders", unit: "" }, { name: "Order amount", unit: "₹" }],
  production: [{ name: "Units made", unit: "" }, { name: "Rejected", unit: "" }],
  quality: [{ name: "Checked", unit: "" }, { name: "Failed", unit: "" }],
  dispatch: [{ name: "Orders sent", unit: "" }, { name: "Orders pending", unit: "" }],
  service: [{ name: "Service calls done", unit: "" }, { name: "Service calls pending", unit: "" }],
  support: [{ name: "Complaints received", unit: "" }, { name: "Complaints solved", unit: "" }],
  collections: [{ name: "Collection calls", unit: "" }, { name: "Amount collected", unit: "₹" }],
  operations: [{ name: "Supply (litres)", unit: "" }, { name: "Breakdowns", unit: "" }],
};
