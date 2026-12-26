// What the Me page says about a person's KYC and numbers. Pure; tested in me-page.test.mjs. The facts are the partner panel's own
// (/api/business/kyc): the PAN comes masked and only the last four digits of the bank account ever reach the phone.
export type KycFacts = {
  disabled?: boolean; status: "none" | "pending" | "approved" | "rejected"; rejectReason?: string | null; submittedAt?: string | null;
  panMasked?: string | null; accountLast4?: string | null; values?: { bank_name?: string; address?: string } | null;
};
export type KycLine = { tone: "good" | "wait" | "bad"; en: string; hi: string; subEn: string; subHi: string };

export function kycView(k: KycFacts): KycLine {
  const pan = k.panMasked ? `PAN ${k.panMasked}` : "";
  switch (k.status) {
    case "approved": return { tone: "good", en: "Approved", hi: "पास", subEn: pan || "Everything is in order", subHi: pan || "सब ठीक है" };
    case "pending": return { tone: "wait", en: "Being checked", hi: "जाँच में", subEn: pan || "We are checking your papers", subHi: pan || "आपके कागज़ देखे जा रहे हैं" };
    case "rejected": return { tone: "bad", en: "Send again", hi: "फिर भेजें", subEn: k.rejectReason?.trim() || "Not approved. Open to see why.", subHi: k.rejectReason?.trim() || "पास नहीं हुआ। वजह देखने के लिए खोलें।" };
    default: return { tone: "wait", en: "Not done", hi: "बाक़ी", subEn: "PAN and bank papers, needed to take out your earnings", subHi: "PAN और बैंक के कागज़, कमाई निकालने के लिए ज़रूरी" };
  }
}

/** "+91 74109 95599" from however the number was kept; "" when it is not a 10-digit Indian mobile. */
export function mobileText(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : "";
}
