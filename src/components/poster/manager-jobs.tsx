"use client";
// AI Manager → "Installation and service, by city" (owner, 24 Dec 2026: "technician add ka option bana do jo auto us city ka service
// and installation ja sake"). Technicians with the cities they cover, a new job (it goes to that city's technician by itself, or waits
// until one is added), and the open jobs. The work is done by giveJob / giveWaiting in src/lib/ai-manager.ts.
import { useState } from "react";
import { confirmSheet } from "@/components/poster/confirm-sheet";
import { Loader2, Plus, Send, Check, X } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import type { MgrPerson, MgrTask } from "@/lib/ai-manager";
import { citiesOf, daysOpen, jobKind, pickTech, JOB_EN, JOB_HI, type JobKind } from "@/lib/ai-manager-calc";

const box = "w-full rounded-xl border border-border bg-bg px-3 py-2.5 text-sm outline-none focus:border-brand";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60";
const KINDS: JobKind[] = ["install", "service", "complaint"];
const NO_JOB = { kind: "install" as JobKind, customer: "", customer_phone: "", city: "", address: "", title: "", due_at: "", need_photo: true, tell_customer: false };
const NO_TECH = { name: "", phone: "", cities: "" };

export function ManagerJobs({ people, tasks, now, busy, act, startOpen }: { people: MgrPerson[]; tasks: MgrTask[]; now: number; busy: string; act: (action: string, json: Record<string, unknown>, done?: string) => Promise<boolean>; startOpen: boolean }) {
  const { lang } = useT(); const hi = lang !== "en";
  const T = (en: string, h: string) => (hi ? h : en);
  const [job, setJob] = useState(NO_JOB);
  const [tech, setTech] = useState(NO_TECH);
  const techs = people.filter((p) => citiesOf(p.cities).length > 0);
  const jobs = tasks.filter((t) => !!t.city && (t.status === "open" || t.status === "stuck")).sort((a, b) => Number(!!a.person_id) - Number(!!b.person_id) || a.created_at.localeCompare(b.created_at));
  const done = tasks.filter((t) => !!t.city && t.status === "done").length;
  const name = (id: string | null) => people.find((p) => p.id === id)?.name ?? "";
  const word = (k: unknown) => (hi ? JOB_HI : JOB_EN)[jobKind(k)];
  const fits = job.city.trim().length > 1 ? pickTech(people, job.city, tasks) : null;
  const load = (id: string) => jobs.filter((t) => t.person_id === id).length;
  const others = people.filter((p) => p.active && (p.jobs_only || citiesOf(p.cities).length > 0));
  return (
    <details open={startOpen || undefined} className="group rounded-2xl border border-border bg-surface p-4">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <h2 className="text-sm font-bold">🔧 {T("Installation and service, by city", "Installation और service, शहर के हिसाब से")}</h2>
        <p className="mt-0.5 text-xs text-muted">{T("Write the job and the city: it goes on WhatsApp to that city's technician by itself. No technician there yet? The job waits, customer care is asked to find one, and it goes out the moment you add them.", "काम और शहर लिखें: काम अपने आप उसी शहर के technician को WhatsApp पर चला जाएगा। वहाँ technician नहीं है तो काम रुका रहेगा, customer care को ढूँढने का message जाएगा, और technician जोड़ते ही काम उसे चला जाएगा।")}</p>
      </summary>

      <h3 className="mt-4 text-xs font-bold">{T("New job", "नया काम")}</h3>
      <form onSubmit={(e) => { e.preventDefault(); void act("job_add", { ...job, due_at: job.due_at ? new Date(job.due_at).toISOString() : "" }).then((ok) => ok && setJob({ ...NO_JOB, kind: job.kind, tell_customer: job.tell_customer, need_photo: job.need_photo })); }} className="mt-2 grid gap-2 sm:grid-cols-2">
        <div className="flex flex-wrap gap-1.5 sm:col-span-2">{KINDS.map((k) => <button type="button" key={k} aria-pressed={job.kind === k} onClick={() => setJob({ ...job, kind: k })} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${job.kind === k ? "border-brand bg-brand text-white" : "border-border bg-surface2 text-ink"}`}>{word(k)}</button>)}</div>
        <input value={job.customer} onChange={(e) => setJob({ ...job, customer: e.target.value })} placeholder={T("Customer's name", "ग्राहक का नाम")} className={box} />
        <input value={job.customer_phone} onChange={(e) => setJob({ ...job, customer_phone: e.target.value })} inputMode="tel" placeholder={T("Customer's number", "ग्राहक का नंबर")} className={box} />
        <input value={job.city} onChange={(e) => setJob({ ...job, city: e.target.value })} required minLength={2} list="mgr-cities" placeholder={T("City, e.g. Jaipur", "शहर, जैसे: Jaipur")} className={box} />
        <datalist id="mgr-cities">{citiesOf(techs.map((p) => p.cities).join(",")).map((c) => <option key={c} value={c} />)}</datalist>
        <input value={job.address} onChange={(e) => setJob({ ...job, address: e.target.value })} placeholder={T("Address", "पता")} className={box} />
        <input value={job.title} onChange={(e) => setJob({ ...job, title: e.target.value })} placeholder={T("What to do (optional), e.g. Aura Plus, kitchen", "क्या करना है (ज़रूरी नहीं), जैसे: Aura Plus, kitchen में")} className={`${box} sm:col-span-2`} />
        <label className="text-xs text-muted">{T("By when (empty = tomorrow 7 PM)", "कब तक (खाली = कल शाम 7 बजे)")}<input type="datetime-local" value={job.due_at} onChange={(e) => setJob({ ...job, due_at: e.target.value })} className={`${box} mt-1`} /></label>
        <div className="space-y-2 self-end pb-1">
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={job.need_photo} onChange={(e) => setJob({ ...job, need_photo: e.target.checked })} />📷 {T("Photo needed when it is done", "काम पूरा होने पर photo ज़रूरी")}</label>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={job.tell_customer} onChange={(e) => setJob({ ...job, tell_customer: e.target.checked })} />💬 {T("Send the customer the technician's name and number", "ग्राहक को technician का नाम और नंबर भेजें")}</label>
        </div>
        {job.city.trim().length > 1 && <p className={`rounded-xl px-3 py-2 text-xs font-semibold sm:col-span-2 ${fits ? "bg-green-500/10 text-green-600" : "bg-amber-500/10 text-amber-600"}`}>{fits ? T(`Goes to ${fits.name}`, `${fits.name} को जाएगा`) : T("No technician in this city yet: the job will wait until you add one.", "इस शहर में अभी technician नहीं है: जोड़ने तक काम रुका रहेगा।")}</p>}
        <button disabled={busy === "job_add"} className={`${btn} sm:col-span-2`}>{busy === "job_add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{T("Save and send", "Save करें और भेजें")}</button>
      </form>

      {(jobs.length > 0 || done > 0) && <h3 className="mt-5 text-xs font-bold">{T("Open jobs", "खुले काम")} ({jobs.length}){done > 0 && <span className="font-normal text-muted"> · ✅ {T(`${done} done in the last 7 days`, `पिछले 7 दिन में ${done} पूरे`)}</span>}</h3>}
      {jobs.length > 0 && (
        <ul className="mt-1 divide-y divide-border">
          {jobs.map((t) => { const n = daysOpen(t.created_at, now); return (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="min-w-0 flex-1 basis-52">
                <p className="text-sm font-semibold">{word(t.kind)} · {t.city}{t.status === "stuck" && <span className="text-xs text-red-600"> · {T("stuck", "अटका")}</span>}</p>
                <p className="text-[11px] text-muted">{[t.customer, t.customer_phone, t.address, t.title !== JOB_EN[jobKind(t.kind)] && t.title !== JOB_HI[jobKind(t.kind)] ? t.title : ""].filter(Boolean).join(" · ")}{n > 0 ? T(` · ${n} days`, ` · ${n} दिन से`) : ""}{t.person_id && !t.sent_at ? T(" · not sent yet (WhatsApp not linked)", " · अभी भेजा नहीं (WhatsApp नहीं जुड़ा)") : ""}</p>
                {t.note && <p className="text-[11px] text-ink">“{t.note}”</p>}
              </div>
              <select aria-label={T("Technician", "Technician")} value={t.person_id ?? ""} disabled={busy === "job_give"} onChange={async (e) => { const id = e.target.value; if (id && (await confirmSheet({ title: T(`Give this job to ${name(id)}?`, `ये काम ${name(id)} को दें?`), body: T("They get it on WhatsApp.", "उन्हें WhatsApp पर चला जाएगा।"), ok: T("Give", "दे दें"), hi }))) void act("job_give", { id: t.id, person_id: id }); }} className={`rounded-xl border px-2.5 py-2 text-xs ${t.person_id ? "border-border bg-bg" : "border-amber-400 bg-amber-500/10"}`}>
                {!t.person_id && <option value="">{T("Waiting for a technician", "Technician का इंतज़ार")}</option>}
                {t.person_id && !others.some((p) => p.id === t.person_id) && <option value={t.person_id}>{name(t.person_id) || "—"}</option>}
                {others.map((p) => <option key={p.id} value={p.id}>{p.name} ({citiesOf(p.cities).join(", ")})</option>)}
              </select>
              <button onClick={() => void act("task_edit", { id: t.id, status: "done" })} aria-label={T("Done", "पूरा")} className="rounded-lg p-1.5 text-good hover:bg-surface2"><Check className="h-4 w-4" /></button>
              <button onClick={() => { void confirmSheet({ title: T("Remove this job?", "ये काम हटाएँ?"), body: T("It cannot be brought back.", "यह वापस नहीं आएगा।"), ok: T("Remove", "हटाएँ"), danger: true, hi }).then((yes) => { if (yes) void act("task_del", { id: t.id }); }); }} aria-label={T("Remove", "हटाएँ")} className="rounded-lg p-1.5 text-muted hover:bg-surface2"><X className="h-4 w-4" /></button>
            </li>); })}
        </ul>
      )}

      <h3 className="mt-5 text-xs font-bold">{T("Technicians", "Technician")} ({techs.length})</h3>
      {techs.length > 0 && (
        <ul className="mt-1 divide-y divide-border">
          {techs.map((p) => <li key={p.id} className="py-2"><p className="text-sm font-semibold">{p.name}{!p.active && <span className="text-xs font-normal text-muted"> · {T("paused", "रुका")}</span>}</p><p className="text-[11px] text-muted">📍 {citiesOf(p.cities).join(", ")} · {p.phone}{load(p.id) ? T(` · ${load(p.id)} open jobs`, ` · ${load(p.id)} खुले काम`) : ""}</p></li>)}
        </ul>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void act("person_add", { ...tech, role: "Technician", jobs_only: true }, T("Technician added.", "Technician जोड़ दिया।")).then((ok) => ok && setTech(NO_TECH)); }} className="mt-2 grid gap-2 sm:grid-cols-2">
        <input value={tech.name} onChange={(e) => setTech({ ...tech, name: e.target.value })} required minLength={2} placeholder={T("Technician's name", "Technician का नाम")} className={box} />
        <input value={tech.phone} onChange={(e) => setTech({ ...tech, phone: e.target.value })} required inputMode="tel" placeholder={T("WhatsApp number", "WhatsApp नंबर")} className={box} />
        <input value={tech.cities} onChange={(e) => setTech({ ...tech, cities: e.target.value })} required minLength={2} placeholder={T("Their cities, e.g. Jaipur, Ajmer, Kota", "इनके शहर, जैसे: Jaipur, Ajmer, Kota")} className={`${box} sm:col-span-2`} />
        <button disabled={busy === "person_add"} className={`${btn} sm:col-span-2`}>{busy === "person_add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}{T("Add technician", "Technician जोड़ें")}</button>
      </form>
      <p className="mt-2 text-[11px] text-muted">{T("They only get jobs: no attendance, no evening question. To change or remove one, use People below. Customer care can also write it on WhatsApp: \"installation Ramesh ji 98XXXXXXXX Jaipur\" or \"technician Mohan 98XXXXXXXX Jaipur\".", "इन्हें सिर्फ़ काम जाता है: न हाज़िरी, न शाम का सवाल। बदलने या हटाने के लिए नीचे \"लोग\" में जाएँ। Customer care WhatsApp पर लिखकर भी दे सकता है: \"installation रमेश जी 98XXXXXXXX Jaipur\" या \"technician मोहन 98XXXXXXXX Jaipur\"।")}</p>
    </details>
  );
}
