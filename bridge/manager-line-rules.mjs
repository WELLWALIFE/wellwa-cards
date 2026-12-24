// The AI Manager's own WhatsApp number (bridge/manager-line.mjs): the parts that can be tested without WhatsApp.

const inner = (msg) => msg?.ephemeralMessage?.message ?? msg?.viewOnceMessage?.message ?? msg?.viewOnceMessageV2?.message ?? msg?.documentWithCaptionMessage?.message ?? msg ?? {};
export const digitsOf = (j) => String(j || "").split("@")[0].split(":")[0].replace(/[^0-9]/g, "");
export const last10 = (v) => String(v ?? "").replace(/[^0-9]/g, "").slice(-10);

/** What a message is and what it says: { kind, text }, or null when it is not chat content (a reaction, an edit, a receipt). */
export function readMessage(msg) {
  const m = inner(msg);
  const l = m.locationMessage ?? m.liveLocationMessage;
  if (l) return Number.isFinite(l.degreesLatitude) && Number.isFinite(l.degreesLongitude) ? { kind: "location", text: `📍 ${l.degreesLatitude.toFixed(5)},${l.degreesLongitude.toFixed(5)}` } : { kind: "location", text: "[location]" };
  if (m.audioMessage) return { kind: "audio", text: "[audio]" };
  if (m.imageMessage) return { kind: "image", text: (m.imageMessage.caption ?? "").trim() || "[image]" };
  if (m.videoMessage) return { kind: "video", text: (m.videoMessage.caption ?? "").trim() || "[video]" };
  if (m.documentMessage) return { kind: "document", text: (m.documentMessage.caption ?? "").trim() || "[document]" };
  if (m.stickerMessage) return { kind: "sticker", text: "[sticker]" };
  const text = (m.conversation ?? m.extendedTextMessage?.text ?? m.buttonsResponseMessage?.selectedDisplayText ?? m.listResponseMessage?.title ?? "").trim();
  return text ? { kind: "text", text } : null;
}

const DAY = 24 * 3600_000;
/** Only a person's own chat, written to us, not older than a day (the history that comes with a new link is not news). */
export function isNews(m, now) {
  const jid = m?.key?.remoteJid ?? "";
  if (!m?.message || m.key?.fromMe || !(jid.endsWith("@s.whatsapp.net") || jid.endsWith("@lid"))) return false;
  const at = Number(m.messageTimestamp?.toNumber?.() ?? m.messageTimestamp ?? 0) * 1000;
  return !at || now - at < DAY;
}

/** The number as the app keeps it ("+919728411011") when it is the owner's or one of the team's; null for anybody else. */
export function knownPhone(digits, list) {
  const want = last10(digits);
  return want.length === 10 ? list.find((p) => last10(p) === want) ?? null : null;
}

/** How long to wait before the next message goes out: two to four seconds between two, so a new number does not look like a machine. */
export const sendGap = (lastAt, now, rnd = Math.random()) => Math.max(0, lastAt + 2000 + Math.round(rnd * 2000) - now);
