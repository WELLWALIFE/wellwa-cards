// The AI Manager's eyes on the rest of the business (phase 4 of docs/ai-manager-gm.md): expenses, suppliers, repairs, orders in work,
// complaints, follow-ups, website orders, bookings, the Google profile, posting, the team's work. From them: what stands where, the
// three things that matter most this morning, and the last seven days against the seven before. Rules and words only; the server part
// is src/lib/gm-eyes-server.ts. A source that could not be read is null and is left out: nothing is concluded from records that were
// not read. Every figure here is counted from the records; none is made up. No 'use client', no 'server-only'.

export type EyesRaw = {
  /** YYYY-MM-DD and the clock, India time */ today: string; now: number;
  expenses: { day: string; category: string; amount_paise: number }[] | null;
  purchases: { status: string; total_paise: number; paid_paise: number }[] | null;
  /** mobile-shop repairs that are open */ jobs: { status: string; due_date: string | null; updated_at: string }[] | null;
  /** orders in work (tailor / boutique / workshop) */ orders: { status: string; due_date: string | null }[] | null;
  /** complaints that are not solved */ tickets: { day: string | null; urgent: boolean; created_at: string }[] | null;
  /** CRM follow-ups that are open and due */ followups: { due_at: string }[] | null;
  /** website orders nobody has touched yet */ webOrders: { value_paise: number; created_at: string }[] | null;
  bookings: { starts_at: string; status: string }[] | null;
  google: { status: string; rating: number | null; reviews: number; unanswered: number | null } | null;
  /** posts of the last 14 days */ posts: { status: string; created_at: string }[] | null;
  /** a Facebook / Instagram / Google account is connected for posting; `reconnect` = its login ran out */ accounts: { any: boolean; reconnect: boolean } | null;
  /** the team's work: open ones and those of the last 14 days */ work: { status: string; due_at: string | null; done_at: string | null; created_at: string }[] | null;
  /** the daily record, oldest first: sale, bills, profit and new leads of each day (rupees) */ days: { day: string; sale: number; orders: number; profit: number; leads: number }[];
  /** from the daily check and the screen */ advice: number; untouched: number; oldOwed: number; oldBills: number; goalsBehind: { title: string; perDay: string; daysLeft: number }[];
  fileMust: number | null; papersLate: number;
};
export type Level = "act" | "watch" | "ok";
export type Seen = { key: string; level: Level; en: string; hi: string; lines: { en: string; hi: string }[]; href: string };
export type Top = { key: string; weight: number; en: string; hi: string; whyEn: string; whyHi: string; href: string };
export type WeekRow = { key: string; en: string; hi: string; a: number; b: number; money: boolean; /** for expenses and late work, more is worse */ lowGood?: boolean };
export type Week = { from: string; to: string; rows: WeekRow[]; /** the daily record does not reach back two weeks yet */ short: boolean };
export type Eyes = { three: Top[]; seen: Seen[]; /** looked at, nothing waiting */ calm: { en: string; hi: string }[]; week: Week | null };

const DAY = 86_400_000;
const rs = (rupees: number) => `₹${Math.round(rupees).toLocaleString("en-IN")}`;
const R = (paise: number) => Math.round((Number(paise) || 0) / 100);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const istDay = (iso: string) => { const t = Date.parse(iso); return Number.isNaN(t) ? "" : new Date(t + 5.5 * 3600_000).toISOString().slice(0, 10); };
const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((s, x) => s + f(x), 0);
/** How much more or less, in percent; null when there was nothing before. */
export const change = (a: number, b: number): number | null => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
const EXPENSE: Record<string, [string, string]> = { rent: ["rent", "किराया"], power: ["electricity", "बिजली"], salary: ["salary", "वेतन"], tea: ["tea and snacks", "चाय-नाश्ता"], transport: ["transport", "ढुलाई"], phone: ["phone and internet", "फ़ोन-इंटरनेट"],
  outside: ["outside work", "बाहर का काम"], shop: ["shop upkeep", "दुकान का ख़र्च"], ads: ["ads", "विज्ञापन"], other: ["other", "अन्य"] };

/** What stands where, source by source. Only a source with something to say is in `seen`; one that was read and is quiet is in `calm`. */
export function lookAround(r: EyesRaw): { seen: Seen[]; calm: { en: string; hi: string }[] } {
  const seen: Seen[] = [], calm: { en: string; hi: string }[] = [];
  const put = (key: string, level: Level, en: string, hi: string, href: string, lines: [string, string][]) => seen.push({ key, level, en, hi, href, lines: lines.map(([e, h]) => ({ en: e, hi: h })) });
  const quiet = (en: string, hi: string) => calm.push({ en, hi });
  const { today } = r, month = today.slice(0, 7), dom = today.slice(8);

  if (r.expenses) {
    const last = addDays(`${month}-01`, -1).slice(0, 7);
    const mine = r.expenses.filter((e) => e.day.startsWith(month)), was = r.expenses.filter((e) => e.day.startsWith(last) && e.day.slice(8) <= dom);
    const a = R(sum(mine, (e) => e.amount_paise)), b = R(sum(was, (e) => e.amount_paise));
    if (!a && !b) quiet("expenses", "ख़र्चे");
    else {
      const cats = [...new Set(mine.map((e) => e.category))].map((c) => ({ c, a: R(sum(mine.filter((e) => e.category === c), (e) => e.amount_paise)), b: R(sum(was.filter((e) => e.category === c), (e) => e.amount_paise)) }))
        .filter((x) => x.a - x.b >= 1000 && x.a >= x.b * 1.3).sort((x, y) => (y.a - y.b) - (x.a - x.b));
      const pct = change(a, b), up = pct !== null && pct >= 30 && a - b >= 2000;
      const lines: [string, string][] = [[`This month so far ${rs(a)}; last month by this date ${rs(b)}${pct === null ? "" : ` (${pct > 0 ? "+" : ""}${pct}%)`}.`, `इस महीने अब तक ${rs(a)}; पिछले महीने इसी तारीख़ तक ${rs(b)}${pct === null ? "" : ` (${pct > 0 ? "+" : ""}${pct}%)`}।`]];
      if (cats[0]) { const n = EXPENSE[cats[0].c] ?? [cats[0].c, cats[0].c]; lines.push([`The biggest rise is in ${n[0]}: ${rs(cats[0].b)} → ${rs(cats[0].a)}.`, `सबसे ज़्यादा बढ़ोतरी ${n[1]} में: ${rs(cats[0].b)} → ${rs(cats[0].a)}।`]); }
      put("expenses", up ? "watch" : "ok", "Expenses", "ख़र्चे", "/poster/mobile/expenses", lines);
    }
  }
  if (r.purchases) {
    const due = r.purchases.filter((p) => p.status === "received" && p.total_paise > p.paid_paise), po = r.purchases.filter((p) => p.status === "ordered");
    if (!due.length && !po.length) quiet("suppliers", "सप्लायर");
    else put("suppliers", "ok", "Suppliers", "सप्लायर", "/poster/mobile/purchase", [
      ...(due.length ? [[`You owe suppliers ${rs(R(sum(due, (p) => p.total_paise - p.paid_paise)))} on ${due.length} ${due.length === 1 ? "bill" : "bills"}.`, `सप्लायरों को ${due.length} बिल पर ${rs(R(sum(due, (p) => p.total_paise - p.paid_paise)))} देना बाकी है।`] as [string, string]] : []),
      ...(po.length ? [[`${po.length} ${po.length === 1 ? "order" : "orders"} placed, goods not in yet.`, `${po.length} ऑर्डर दिए हुए हैं, माल अभी नहीं आया।`] as [string, string]] : []),
    ]);
  }
  const workshop = (key: string, en: string, hi: string, href: string, rows: { status: string; due_date: string | null }[], readySince: number | null) => {
    if (!rows.length) return quiet(en.toLowerCase(), hi);
    const ready = rows.filter((j) => j.status === "ready").length, late = rows.filter((j) => j.status !== "ready" && !!j.due_date && j.due_date < today).length, inWork = rows.length - ready;
    const lines: [string, string][] = [[`${inWork} in work, ${ready} ready to be collected.`, `${inWork} पर काम चल रहा है, ${ready} तैयार हैं (ग्राहक को ले जाना है)।`]];
    if (late) lines.push([`${late} ${late === 1 ? "is" : "are"} past the promised date.`, `${late} की बताई हुई तारीख़ निकल चुकी है।`]);
    if (readySince) lines.push([`${readySince} ${readySince === 1 ? "has" : "have"} been ready for over 3 days: money is waiting there.`, `${readySince} को तैयार हुए 3 दिन से ज़्यादा हो गए: वहाँ पैसा रुका है।`]);
    put(key, late ? "act" : readySince ? "watch" : "ok", en, hi, href, lines);
  };
  if (r.jobs) workshop("repairs", "Repairs", "रिपेयर", "/poster/mobile/repairs", r.jobs, r.jobs.filter((j) => j.status === "ready" && r.now - Date.parse(j.updated_at) > 3 * DAY).length || null);
  if (r.orders) workshop("orders", "Orders in work", "काम के ऑर्डर", "/poster/orders", r.orders, null);
  if (r.tickets) {
    if (!r.tickets.length) quiet("complaints", "शिकायतें");
    else {
      const urgent = r.tickets.filter((t) => t.urgent).length, past = r.tickets.filter((t) => !!t.day && t.day < today).length, old = r.tickets.filter((t) => r.now - Date.parse(t.created_at) > 3 * DAY).length;
      const lines: [string, string][] = [[`${r.tickets.length} not solved yet${urgent ? `, ${urgent} marked urgent` : ""}.`, `${r.tickets.length} अभी हल नहीं हुईं${urgent ? `, ${urgent} ज़रूरी वाली` : ""}।`]];
      if (past) lines.push([`${past} ${past === 1 ? "is" : "are"} past the fix-by date.`, `${past} की ठीक करने की तारीख़ निकल चुकी है।`]);
      else if (old) lines.push([`${old} ${old === 1 ? "has" : "have"} been open for over 3 days.`, `${old} को खुले 3 दिन से ज़्यादा हो गए।`]);
      put("complaints", urgent || past ? "act" : "watch", "Complaints", "शिकायतें", "/poster/biz/ticket", lines);
    }
  }
  if (r.webOrders) {
    if (!r.webOrders.length) quiet("website orders", "वेबसाइट के ऑर्डर");
    else { const v = R(sum(r.webOrders, (o) => o.value_paise)); put("weborders", "act", "Website orders", "वेबसाइट के ऑर्डर", "/poster/crm", [[`${r.webOrders.length} new ${r.webOrders.length === 1 ? "order" : "orders"} from the website${v ? `, worth ${rs(v)}` : ""}, not answered yet.`, `वेबसाइट से ${r.webOrders.length} नए ऑर्डर${v ? `, ${rs(v)} के` : ""}, अभी तक जवाब नहीं दिया गया।`]]); }
  }
  if (r.followups) {
    if (!r.followups.length) quiet("follow-ups", "फ़ॉलो-अप");
    else { const old = r.followups.filter((f) => r.now - Date.parse(f.due_at) > 2 * DAY).length; put("followups", r.followups.length >= 5 || old ? "act" : "watch", "Follow-ups", "फ़ॉलो-अप", "/poster/crm", [[`${r.followups.length} ${r.followups.length === 1 ? "follow-up is" : "follow-ups are"} past ${r.followups.length === 1 ? "its" : "their"} time${old ? `, ${old} by over 2 days` : ""}.`, `${r.followups.length} फ़ॉलो-अप का समय निकल चुका है${old ? `, ${old} को 2 दिन से ज़्यादा` : ""}।`]]); }
  }
  if (r.bookings) {
    const on = (d: string) => r.bookings!.filter((b) => b.status === "booked" && istDay(b.starts_at) === d).length;
    const t0 = on(today), t1 = on(addDays(today, 1)), open = r.bookings.filter((b) => b.status === "booked" && Date.parse(b.starts_at) < r.now - 3 * 3600_000 && istDay(b.starts_at) < today).length;
    if (!t0 && !t1 && !open) quiet("bookings", "बुकिंग");
    else put("bookings", open ? "watch" : "ok", "Bookings", "बुकिंग", "/poster/crm", [[`${t0} today, ${t1} tomorrow.`, `आज ${t0}, कल ${t1}।`], ...(open ? [[`${open} from earlier days ${open === 1 ? "is" : "are"} not marked done or no-show.`, `पिछले दिनों की ${open} बुकिंग पर ‘हो गई’ या ‘नहीं आए’ नहीं लगा।`] as [string, string]] : [])]);
  }
  if (r.google) {
    const g = r.google;
    if (g.status !== "ok") put("google", "act", "Google profile", "Google प्रोफ़ाइल", "/poster/social?tab=google", [["The Google login has run out: I cannot see reviews, and posts and replies have stopped. Connect it again.", "Google का लॉगिन ख़त्म हो गया है: मैं review नहीं देख पा रहा, और पोस्ट व जवाब रुक गए हैं। इसे दोबारा जोड़ें।"]]);
    else {
      const lines: [string, string][] = [[g.rating ? `Rating ${g.rating.toFixed(1)} from ${g.reviews} ${g.reviews === 1 ? "review" : "reviews"}.` : `${g.reviews} ${g.reviews === 1 ? "review" : "reviews"} so far.`, g.rating ? `रेटिंग ${g.rating.toFixed(1)}, ${g.reviews} review से।` : `अब तक ${g.reviews} review।`]];
      if (g.unanswered) lines.push([`${g.unanswered} of the latest reviews ${g.unanswered === 1 ? "has" : "have"} no reply.`, `हाल के ${g.unanswered} review का जवाब नहीं दिया गया।`]);
      put("google", g.unanswered ? "watch" : "ok", "Google profile", "Google प्रोफ़ाइल", "/poster/social?tab=google", lines);
    }
  }
  if (r.accounts?.any) {
    const week = (r.posts ?? []).filter((p) => r.now - Date.parse(p.created_at) < 7 * DAY), ok = week.filter((p) => p.status === "ok").length, bad = week.length - ok;
    if (r.accounts.reconnect) put("posting", "act", "Posting", "पोस्ट", "/poster/social", [["A social account's login has run out: the daily poster is not going out there. Connect it again.", "एक सोशल अकाउंट का लॉगिन ख़त्म हो गया है: वहाँ रोज़ का पोस्टर नहीं जा रहा। इसे दोबारा जोड़ें।"]]);
    else if (r.posts) put("posting", !ok ? "watch" : bad > ok ? "watch" : "ok", "Posting", "पोस्ट", "/poster/social", [[!ok && !bad ? "Nothing was posted in the last 7 days." : `${ok} ${ok === 1 ? "post" : "posts"} went out in the last 7 days${bad ? `, ${bad} did not go` : ""}.`, !ok && !bad ? "पिछले 7 दिन में कुछ पोस्ट नहीं हुआ।" : `पिछले 7 दिन में ${ok} पोस्ट गईं${bad ? `, ${bad} नहीं गईं` : ""}।`]]);
  }
  if (r.work) {
    const late = r.work.filter((t) => t.status === "open" && !!t.due_at && Date.parse(t.due_at) < r.now).length, stuck = r.work.filter((t) => t.status === "stuck").length, done = r.work.filter((t) => t.status === "done" && !!t.done_at && r.now - Date.parse(t.done_at) < 7 * DAY).length;
    if (!late && !stuck && !done) quiet("the team's work", "टीम का काम");
    else put("work", late >= 3 || stuck ? "act" : late ? "watch" : "ok", "The team's work", "टीम का काम", "/poster/manager/desk?tab=work", [[`${done} done in the last 7 days; ${late} late now${stuck ? `; ${stuck} stuck` : ""}.`, `पिछले 7 दिन में ${done} पूरे; अभी ${late} देर से${stuck ? `; ${stuck} अटके` : ""}।`]]);
  }
  const rank = { act: 0, watch: 1, ok: 2 } as const;
  return { seen: seen.sort((a, b) => rank[a.level] - rank[b.level]), calm };
}

/** The three things that matter most this morning, the heaviest first. Empty when nothing waits. */
export function morningThree(r: EyesRaw, seen: Seen[]): Top[] {
  const out: Top[] = [], s = (k: string) => seen.find((x) => x.key === k);
  const add = (key: string, weight: number, en: string, hi: string, whyEn: string, whyHi: string, href: string) => out.push({ key, weight, en, hi, whyEn, whyHi, href });
  const n = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`;
  const first = (k: string): [string, string] => { const l = s(k)?.lines; const x = l?.[l.length > 1 ? 1 : 0] ?? l?.[0]; return [x?.en ?? "", x?.hi ?? ""]; };

  if (r.webOrders?.length) add("weborders", 96, `Answer ${n(r.webOrders.length, "website order", "website orders")}`, `वेबसाइट के ${r.webOrders.length} ऑर्डर का जवाब दें`, "A customer who ordered and heard nothing buys elsewhere.", "जिस ग्राहक ने ऑर्डर दिया और जवाब नहीं मिला, वह कहीं और से ख़रीद लेता है।", "/poster/crm");
  if (s("complaints")?.level === "act") add("complaints", 93, `Look at ${n(r.tickets!.length, "open complaint", "open complaints")}`, `${r.tickets!.length} खुली शिकायतें देखें`, ...first("complaints"), "/poster/biz/ticket");
  if (r.advice > 0) add("advice", 90, `${n(r.advice, "piece", "pieces")} of my advice ${r.advice === 1 ? "waits" : "wait"} for your yes or no`, `मेरी ${r.advice} सलाह आपकी हाँ या ना का इंतज़ार कर रही हैं`, "A yes turns it into work for the right person; a no and I drop it.", "हाँ कहते ही वह सही आदमी का काम बन जाती है; ना कहें तो मैं छोड़ देता हूँ।", "#gm-advice");
  if (s("google")?.level === "act") add("google", 88, "Connect the Google profile again", "Google प्रोफ़ाइल दोबारा जोड़ें", ...first("google"), "/poster/social?tab=google");
  if (r.papersLate > 0) add("papers", 86, `${n(r.papersLate, "paper is", "papers are")} past ${r.papersLate === 1 ? "its" : "their"} date`, `${r.papersLate} काग़ज़ की तारीख़ निकल चुकी है`, "A licence or insurance that has run out can cost far more than its renewal.", "ख़त्म हो चुका लाइसेंस या बीमा उसके नवीनीकरण से कहीं महँगा पड़ सकता है।", "/poster/biz/doc");
  if (s("repairs")?.level === "act") add("repairs", 85, "Repairs past their promised date", "रिपेयर जिनकी तारीख़ निकल गई", ...first("repairs"), "/poster/mobile/repairs");
  if (s("orders")?.level === "act") add("orders", 84, "Orders past their promised date", "ऑर्डर जिनकी तारीख़ निकल गई", ...first("orders"), "/poster/orders");
  if (r.untouched > 0) add("untouched", 82, `${n(r.untouched, "new lead has", "new leads have")} not been spoken to`, `${r.untouched} नई lead से अभी बात नहीं हुई`, "A lead answered in the first hour buys far more often than one answered the next day.", "पहले घंटे में जवाब पाने वाली lead अगले दिन वाली से कहीं ज़्यादा ख़रीदती है।", "/poster/crm");
  if (s("followups")?.level === "act") add("followups", 80, `${n(r.followups!.length, "follow-up is", "follow-ups are")} past time`, `${r.followups!.length} फ़ॉलो-अप का समय निकल गया`, "These people said \"call me later\": they are the closest to buying.", "इन लोगों ने कहा था “बाद में बात करें”: ये ख़रीदने के सबसे क़रीब हैं।", "/poster/crm");
  if (s("posting")?.level === "act") add("posting", 78, "Connect the social account again", "सोशल अकाउंट दोबारा जोड़ें", ...first("posting"), "/poster/social");
  if (r.goalsBehind[0]) { const g = r.goalsBehind[0]; add("goal", 76, `Behind on the goal “${g.title}”`, `लक्ष्य “${g.title}” में पीछे हैं`, `It now needs ${g.perDay} a day, with ${n(g.daysLeft, "day", "days")} to go.`, `अब रोज़ ${g.perDay} चाहिए, ${g.daysLeft} दिन बाकी हैं।`, "#gm-goals"); }
  if (s("work")?.level === "act") add("work", 72, "The team's work is running late", "टीम का काम देर से चल रहा है", ...first("work"), "/poster/manager/desk?tab=work");
  if (r.oldBills > 0) add("owed", 66, `${rs(r.oldOwed)} is owed to you for over 30 days`, `${rs(r.oldOwed)} 30 दिन से ज़्यादा से बकाया है`, `On ${n(r.oldBills, "bill", "bills")}. Money that waits longer comes back less often.`, `${r.oldBills} बिल पर। जितनी देर होती है, पैसा वापस आना उतना मुश्किल होता है।`, "/poster/mobile/bills");
  for (const k of ["repairs", "complaints", "followups", "expenses", "google", "posting", "bookings", "work"]) { const x = s(k); if (x?.level === "watch" && !out.some((o) => o.key === k)) add(k, 50, x.en, x.hi, ...first(k), x.href); }
  if ((r.fileMust ?? 0) > 0) add("file", 30, `${n(r.fileMust!, "needed thing is", "needed things are")} missing from my file on your business`, `आपके बिज़नेस की मेरी फ़ाइल में ${r.fileMust} ज़रूरी बातें नहीं हैं`, "The more I know, the less I ask and the better I work.", "जितना ज़्यादा पता होगा, उतना कम पूछूँगा और उतना अच्छा काम करूँगा।", "#gm-file");
  return out.sort((a, b) => b.weight - a.weight).slice(0, 3);
}

/** The last seven full days (up to last night) against the seven before. null when there is no daily record at all. */
export function weekReview(r: EyesRaw): Week | null {
  if (!r.days.length) return null;
  const to = addDays(r.today, -1), from = addDays(r.today, -7), b0 = addDays(r.today, -14);
  const inA = (d: string) => d >= from && d <= to, inB = (d: string) => d >= b0 && d < from;
  const day = (f: (d: EyesRaw["days"][number]) => number, pick: (d: string) => boolean) => sum(r.days.filter((d) => pick(d.day)), f);
  const rows: WeekRow[] = [
    { key: "sale", en: "Sale", hi: "बिक्री", a: day((d) => d.sale, inA), b: day((d) => d.sale, inB), money: true },
    { key: "bills", en: "Bills made", hi: "बिल बने", a: day((d) => d.orders, inA), b: day((d) => d.orders, inB), money: false },
    { key: "profit", en: "Profit", hi: "मुनाफ़ा", a: day((d) => d.profit, inA), b: day((d) => d.profit, inB), money: true },
    { key: "leads", en: "New leads", hi: "नई lead", a: day((d) => d.leads, inA), b: day((d) => d.leads, inB), money: false },
  ];
  if (r.expenses) rows.push({ key: "expenses", en: "Expenses", hi: "ख़र्चे", a: R(sum(r.expenses.filter((e) => inA(e.day)), (e) => e.amount_paise)), b: R(sum(r.expenses.filter((e) => inB(e.day)), (e) => e.amount_paise)), money: true, lowGood: true });
  if (r.work) { const doneIn = (pick: (d: string) => boolean) => r.work!.filter((t) => t.status === "done" && !!t.done_at && pick(istDay(t.done_at))).length; rows.push({ key: "work", en: "Team work done", hi: "टीम के काम पूरे", a: doneIn(inA), b: doneIn(inB), money: false }); }
  if (r.posts && r.accounts?.any) { const sent = (pick: (d: string) => boolean) => r.posts!.filter((p) => p.status === "ok" && pick(istDay(p.created_at))).length; rows.push({ key: "posts", en: "Posts sent", hi: "पोस्ट गईं", a: sent(inA), b: sent(inB), money: false }); }
  return { from, to, rows: rows.filter((x) => x.a || x.b), short: r.days[0].day > b0 };
}
export function eyesOf(r: EyesRaw): Eyes { const { seen, calm } = lookAround(r); return { three: morningThree(r, seen), seen, calm, week: weekReview(r) }; }
/** The same, in words, for the AI that answers the owner's questions. */
export function eyesFactsOf(e: Eyes): Record<string, unknown> {
  return { most_important_today: e.three.map((t) => `${t.en}. ${t.whyEn}`), around_the_business: Object.fromEntries(e.seen.map((s) => [s.key, s.lines.map((l) => l.en).join(" ")])),
    ...(e.week && !e.week.short ? { last_7_days_vs_the_7_before: Object.fromEntries(e.week.rows.map((w) => [w.key, { last_7_days: w.a, the_7_before: w.b }])) } : {}) };
}
