"use client";
// AI Manager: its set-up, a page of its own (owner, 27 Dec 2026: "AI Manager setup alag page hona chahiye"). Until it is switched on, the
// six small steps (manager-setup.tsx; owner, 24 Dec 2026: "setup easy banao"); after that on / off, its number, what it looks after and
// its times. Its name and how much it speaks work also without staff and with the switch off (manager-self.tsx).
import { Check, Loader2, TriangleAlert } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { MGR_SETUP } from "@/lib/manager-place";
import { aloneCanStart } from "@/lib/ai-manager-setup";
import { MGR_LANGS } from "@/lib/ai-manager-calc";
import { Toggle } from "@/components/poster/automations";
import { ManagerSetup, ManagerWatch } from "@/components/poster/manager-setup";
import { ManagerLine } from "@/components/poster/manager-line";
import { ManagerOwn } from "@/components/poster/manager-own";
import { ManagerBrowserSwitch } from "@/components/poster/manager-browser";
import { ManagerSelf } from "@/components/poster/manager-self";
import { MANAGER, isOwnName, useManagerName } from "@/components/poster/manager-name";
import { useManager } from "@/components/poster/use-manager";

const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const hours = Array.from({ length: 18 }, (_, i) => i + 6);
const hourLabel = (h: number) => `${((h + 11) % 12) + 1}:00 ${h < 12 ? "AM" : "PM"}`;

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <h2 className="text-sm font-bold">{title}</h2>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export default function ManagerSetupPage() {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const { d, st, setSt, busy, msg, err, load, act } = useManager(MGR_SETUP);
  // The owner's own name for it ("AI Manager" until one is given).
  const mgrName = useManagerName();
  const mgr = mgrName || MANAGER, ownName = isOwnName(mgrName);
  if (!d || !st) return <div className="grid place-items-center py-20"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div>;

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold">{T(`Set up ${mgr}`, `${mgr} का setup`)}</h1>

      {d.missing && <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />{T("This part is not ready on the server yet, so it cannot save. Please tell Shubhora support.", "यह हिस्सा server पर अभी तैयार नहीं है, इसलिए save नहीं होगा। Shubhora support को बताएँ।")}</p>}
      {err && <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{err}</p>}
      {msg && <p className="rounded-xl bg-green-500/10 p-3 text-sm text-green-600">{msg}</p>}

      {st.enabled || d.missing ? (
        <section className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">{st.enabled ? T(ownName ? `${mgr} is on` : "The AI Manager is on", `${mgr} चालू है`) : T(ownName ? `${mgr} is off` : "The AI Manager is off", `${mgr} बंद है`)}</p>
            <p className="text-xs text-muted">{T(`Asks everyone at ${hourLabel(st.checkin_hour)}, reports to you at ${hourLabel(st.report_hour)}.`, `सबसे ${hourLabel(st.checkin_hour)} पर पूछेगा, आपको ${hourLabel(st.report_hour)} पर report।`)}</p>
          </div>
          <Toggle on={st.enabled} busy={busy === "settings"} label={mgr} onClick={() => void act("settings", { ...st, enabled: !st.enabled })} />
        </section>
      ) : <>
        <ManagerSetup settings={d.settings} people={d.people} depts={d.depts} roles={d.roles} units={d.units} ownNumber={d.round9} busy={busy} act={act} reload={load} />
        {/* Nobody to add (launch list A2): an owner who works alone switches on from here; the teams and people steps are not for them. */}
        {aloneCanStart({ enabled: st.enabled, people: d.people }) && (
          <section className="rounded-2xl border border-border bg-surface p-4">
            <h2 className="text-sm font-bold">{T("Do you work alone?", "क्या आप अकेले काम करते हैं?")}</h2>
            <p className="mt-1 text-sm text-muted">{T("Then you need no team and no people here. Your own reminders already work, with nothing to switch on. Switch the AI Manager on and it also looks at your business every day and answers what you ask.", "तो आपको यहाँ टीम या लोग जोड़ने की ज़रूरत नहीं। आपकी अपनी याद बिना कुछ चालू किए चलती है। AI Manager चालू करेंगे तो वो रोज़ आपका business भी देखेगा और आपके सवालों का जवाब देगा।")}</p>
            {!st.owner_phone && <p className="mt-1 text-xs text-muted">{T("Give your own number in the step above to get it on WhatsApp too.", "WhatsApp पर भी पाने के लिए ऊपर के step में अपना number दें।")}</p>}
            <button type="button" disabled={busy === "settings"} onClick={() => void act("settings", { ...st, enabled: true }, T(ownName ? `${mgr} is on.` : "The AI Manager is on.", `${mgr} चालू हो गया।`))} className={`${btn} mt-3 min-h-11 w-full`}>{busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{T("I work alone: switch it on", "मैं अकेला हूँ: चालू करें")}</button>
          </section>
        )}
      </>}

      {!d.missing && d.round7 && <ManagerSelf />}
      {!d.missing && <ManagerOwn />}
      {/* The live-window browser: off until the key AND this switch are on (src/lib/live-browser.ts). */}
      {!d.missing && <ManagerBrowserSwitch />}
      {d.round9 && st.enabled && (
        <Card title={T("The AI Manager's WhatsApp number", "AI Manager का WhatsApp number")} sub={T("Only you and your team talk to it. Customers stay on your business number.", "इस पर सिर्फ़ आप और आपके लोग बात करते हैं। ग्राहक आपके business number पर ही रहेंगे।")}>
          <ManagerLine linePhone={d.settings.line_phone ?? ""} people={d.people} busy={busy} act={act} reload={load} />
        </Card>
      )}
      {d.round9 && st.enabled && (
        <Card title={T("What it looks after by itself", "वो खुद क्या-क्या देखता है")} sub={T("From your bills, stock and customers. The same work is never given twice.", "आपके bill, stock और ग्राहकों से। एक ही काम दो बार नहीं देता।")}>
          <ManagerWatch watch={d.settings.watch ?? {}} busy={busy} act={act} />
        </Card>
      )}

      {/* Settings */}
      <Card title={T("Times and rules", "समय और नियम")}>
        <div className="grid gap-2 sm:grid-cols-2">
          {d.round2 && <label className="text-xs text-muted">{T("Morning work list at", "सुबह काम की list का समय")}<select value={st.morning_hour ?? 9} onChange={(e) => setSt({ ...st, morning_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.filter((h) => h <= 12).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>}
          <label className="text-xs text-muted">{T("Language of the WhatsApp messages (a person can have their own, in People)", "WhatsApp message की भाषा (किसी एक की अलग भाषा \"लोग\" में चुनें)")}<select value={st.lang || "hi"} onChange={(e) => setSt({ ...st, lang: e.target.value })} className={`${box} mt-1`}>{MGR_LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Ask everyone at", "सबसे पूछने का समय")}<select value={st.checkin_hour} onChange={(e) => setSt({ ...st, checkin_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Your report at", "आपकी report का समय")}<select value={st.report_hour} onChange={(e) => setSt({ ...st, report_hour: Number(e.target.value) })} className={`${box} mt-1`}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></label>
          <label className="text-xs text-muted">{T("Your own WhatsApp number (report and alerts)", "आपका अपना WhatsApp नंबर (report और alert)")}<input value={st.owner_phone} onChange={(e) => setSt({ ...st, owner_phone: e.target.value })} inputMode="tel" placeholder="98XXXXXXXX" className={`${box} mt-1`} /></label>
          {d.round4 && <label className="text-xs text-muted">{T("Paid leave days a month (not cut from salary)", "महीने में कितनी छुट्टी पर salary नहीं कटेगी")}<input type="number" min={0} max={10} value={st.paid_leaves ?? 1} onChange={(e) => setSt({ ...st, paid_leaves: Number(e.target.value) })} className={`${box} mt-1`} /></label>}
          {d.round4 && <label className="flex items-center gap-2 self-end pb-2.5 text-xs"><input type="checkbox" checked={st.attendance !== false} onChange={(e) => setSt({ ...st, attendance: e.target.checked })} />{T("Ask everyone for attendance each morning", "हर सुबह सबसे हाज़िरी पूछें")}</label>}
          {d.round7 && d.round4 && <label className="text-xs text-muted">{T("Proof with attendance", "हाज़िरी के साथ सबूत")}<select value={st.att_proof ?? ""} onChange={(e) => setSt({ ...st, att_proof: e.target.value })} className={`${box} mt-1`}><option value="">{T("None — the word \"present\" is enough", "कुछ नहीं — \"हाज़िर\" लिखना काफ़ी है")}</option><option value="photo">{T("Selfie (a photo)", "Selfie (photo)")}</option><option value="location">{T("WhatsApp location (distance from the workplace is shown)", "WhatsApp location (काम की जगह से दूरी दिखती है)")}</option></select></label>}
          <label className="text-xs text-muted">{T("Tell me at once about money above ₹", "इससे ऊपर के पैसे की बात तुरंत बताएँ ₹")}<input type="number" min={0} value={st.approval_limit} onChange={(e) => setSt({ ...st, approval_limit: Number(e.target.value) })} className={`${box} mt-1`} /></label>
        </div>
        {d.round2 && <p className="mt-2 rounded-xl bg-surface2 p-2.5 text-xs">{T("Give orders on WhatsApp: from your own number above, write or speak to the AI Manager — \"Tell Nitin 5 demos by tomorrow evening\", \"3000 spent at the plant\", \"Pay Sharma 50000 on the 20th\", \"send report\". It confirms when done.", "WhatsApp से हुक्म दें: ऊपर वाले अपने नंबर से AI Manager के WhatsApp पर लिखें या बोलें — \"नितिन को बोलो कल शाम तक 5 demo\", \"Plant में 3000 खर्च\", \"शर्मा जी को 20 तारीख को 50000 देना है\", \"report भेजो\"। 15 मिनट के अंदर हो जाएगा, और जवाब आएगा।")}</p>}
        <p className="mt-2 text-[11px] text-muted">{T(st.line_phone ? "Messages to you and your team go only from the AI Manager's number." : "Messages go from your linked WhatsApp (Connections → WhatsApp). Your team's replies are never answered by the sales bot.", st.line_phone ? "आपको और आपके लोगों को message सिर्फ़ AI Manager के number से जाते हैं।" : "Message आपके जुड़े WhatsApp से जाते हैं (Connections → WhatsApp)। आपकी team के जवाब पर sales bot कुछ नहीं बोलेगा।")}</p>
        <button disabled={busy === "settings"} onClick={() => void act("settings", { ...st }, T("Saved.", "Save हो गया।"))} className={`${btn} mt-3`}>{busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}{T("Save", "Save करें")}</button>
      </Card>
    </div>
  );
}
