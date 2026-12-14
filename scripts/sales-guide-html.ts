// npx tsx scripts/sales-guide-html.ts > out.html — the sales guide (src/lib/sales-guide.ts) as one printable page.
// Print it to PDF with a browser (Edge / Chrome headless: --print-to-pdf), which shapes the Hindi properly.
import { SG_STEPS, SG_TRADES, SG_NEEDS, SG_OBJECTIONS, SG_MESSAGES, SG_DOS, SG_DONTS, SG_AFTER, sgPrices, sgGrowthLine } from "../src/lib/sales-guide";

const e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const li = (a: string[]) => `<ul>${a.map((x) => `<li>${e(x)}</li>`).join("")}</ul>`;
const say = (x: string) => `<p class="say">“${e(x)}”</p>`;
const date = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

const html = `<!doctype html><html lang="hi"><head><meta charset="utf-8"><title>Shubhora Sales Guide</title><style>
@page { size: A4; margin: 16mm 15mm; }
* { box-sizing: border-box; }
body { font-family: "Nirmala UI", "Noto Sans Devanagari", "Mangal", sans-serif; color: #16162a; font-size: 11.5pt; line-height: 1.55; margin: 0; }
h1 { font-size: 26pt; margin: 0; color: #171447; }
h2 { font-size: 16pt; color: #171447; border-bottom: 2px solid #4f46e5; padding-bottom: 4px; margin: 0 0 12px; break-before: page; }
h2.first { break-before: auto; }
h3 { font-size: 12.5pt; margin: 0 0 4px; color: #171447; }
.cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; }
.cover p { font-size: 13pt; color: #4b4b63; margin: 10px 0 0; }
.cover .tag { font-size: 10pt; letter-spacing: 2px; text-transform: uppercase; color: #4f46e5; font-weight: 700; margin-bottom: 12px; }
.cover ol { margin-top: 28px; font-size: 12pt; color: #16162a; }
.box { border: 1px solid #d9d9e6; border-radius: 8px; padding: 10px 12px; margin: 0 0 10px; break-inside: avoid; }
.goal { color: #3730a3; font-weight: 700; margin: 2px 0 6px; }
.say { background: #eef0ff; border-left: 3px solid #4f46e5; border-radius: 4px; padding: 6px 10px; margin: 5px 0; }
.n { display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 50%; background: #4f46e5; color: #fff; font-size: 10pt; font-weight: 700; margin-right: 6px; }
.time { float: right; font-size: 9.5pt; color: #4b4b63; border: 1px solid #d9d9e6; border-radius: 10px; padding: 0 8px; }
ul, ol { margin: 4px 0 0; padding-left: 20px; } li { margin: 2px 0; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.lab { font-size: 9pt; text-transform: uppercase; letter-spacing: 1px; color: #6b6b85; font-weight: 700; margin-top: 6px; }
.plan { background: #f5f5fa; border-radius: 4px; padding: 5px 9px; margin-top: 6px; }
table { width: 100%; border-collapse: collapse; } td, th { border: 1px solid #d9d9e6; padding: 6px 8px; text-align: left; vertical-align: top; }
th { background: #171447; color: #fff; font-size: 10pt; } tr { break-inside: avoid; }
.price { white-space: nowrap; font-weight: 700; color: #3730a3; }
.msg { white-space: pre-line; }
.yes li::marker { content: "✓  "; color: #059669; } .no li::marker { content: "✗  "; color: #dc2626; }
.foot { margin-top: 14px; font-size: 9.5pt; color: #6b6b85; }
</style></head><body>
<div class="cover"><div class="tag">Shubhora Business Suite</div><h1>Sales Guide</h1>
<p>ग्राहक के सामने Shubhora कैसे रखें: 15 मिनट की मुलाकात, बोलने की लाइनें, दाम और जवाब।</p>
<ol><li>मुलाकात के 7 कदम</li><li>धंधे के हिसाब से pitch</li><li>दाम</li><li>आपत्तियों के जवाब</li><li>तैयार WhatsApp messages</li><li>नियम और बिक्री के बाद</li></ol>
<p class="foot">${date} · सिर्फ़ Shubhora की sales टीम और franchise के लिए। दाम बदलें तो Admin → Sales guide में नया देखें।</p></div>

<h2>1. मुलाकात के 7 कदम</h2>
${SG_STEPS.map((s) => `<div class="box"><span class="time">${e(s.time)}</span><h3><span class="n">${s.n}</span>${e(s.title)}</h3><p class="goal">मक़सद: ${e(s.goal)}</p>${s.say.map(say).join("")}${li(s.tips)}</div>`).join("")}

<h2>2. धंधे के हिसाब से pitch</h2>
${SG_TRADES.map((t) => `<div class="box"><h3>${e(t.name)}</h3>${say(t.line)}<div class="two"><div><div class="lab">इनका दर्द</div>${li(t.pain)}</div><div><div class="lab">ये 3 चीज़ें दिखाएँ</div><ol>${t.show.map((x) => `<li>${e(x)}</li>`).join("")}</ol></div></div><p class="plan"><b>सुझाएँ:</b> ${e(t.plan)}</p></div>`).join("")}
<h3 style="margin-top:14px">ग्राहक जो बोले, उसके हिसाब से दिखाएँ</h3>
<table><tr><th>ग्राहक बोले</th><th>आप दिखाएँ</th><th>Plan</th></tr>${SG_NEEDS.map((n) => `<tr><td>“${e(n.says)}”</td><td>${e(n.show)}</td><td>${e(n.plan)}</td></tr>`).join("")}</table>

<h2>3. दाम</h2>
<p>सब दामों में GST शामिल है। कोई lock-in नहीं: रोकने पर भी website और card चलते रहते हैं।</p>
<table><tr><th>Plan / सेवा</th><th>दाम</th><th>क्या मिलता है</th></tr>${sgPrices().map((p) => `<tr><td><b>${e(p.name)}</b></td><td class="price">${e(p.price)}</td><td>${e(p.note)}</td></tr>`).join("")}</table>
<div class="box" style="margin-top:12px"><h3>दाम बताते समय</h3>${say(sgGrowthLine())}${say("Standard से Premium कभी भी, सिर्फ़ ₹3,000 का फ़र्क़ देकर।")}${li(["₹5,999 साल का दाम है। इसे महीने का दाम कभी न बोलें।", "AI video और AI फ़ोटो credit पर चलते हैं (1 credit = ₹10)। बाकी सब plan में शामिल है।", "जिस दाम पर “कंपनी से पूछें” लिखा है, वह अपनी तरफ़ से न बताएँ।"])}</div>

<h2>4. आपत्तियों के जवाब</h2>
${SG_OBJECTIONS.map((o) => `<div class="box"><h3>ग्राहक: “${e(o.q)}”</h3>${say(o.a)}</div>`).join("")}

<h2>5. तैयार WhatsApp messages</h2>
<p>[ ] वाली जगह भरें। एक ग्राहक को तीन बार से ज़्यादा याद न दिलाएँ।</p>
${SG_MESSAGES.map((m) => `<div class="box"><h3>${e(m.when)}</h3><p class="say msg">${e(m.text)}</p></div>`).join("")}

<h2>6. नियम और बिक्री के बाद</h2>
<div class="box yes"><h3>हमेशा</h3>${li(SG_DOS)}</div>
<div class="box no"><h3>कभी नहीं</h3>${li(SG_DONTS)}</div>
<div class="box"><h3>बिक्री के बाद: पहले 2 दिन</h3><ol>${SG_AFTER.map((x) => `<li>${e(x)}</li>`).join("")}</ol></div>
</body></html>`;
process.stdout.write(html);
