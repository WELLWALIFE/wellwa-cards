// Sales guide (owner, 14 Dec 2026 — "sales executive kisi ke paas jaake kis tarah baat kare, poora module banao"): how a
// Shubhora sales person presents to a business owner. Words only, no server: shown at /admin/sales-guide to staff and
// franchises. Prices are NOT typed here — they come from the same places the pricing page uses (single-services.ts and
// the constants below, which mirror src/app/(marketing)/pricing/page.tsx; change them together).
import { SINGLE_SERVICES, SERVICE_KEYS, SERVICES_TOTAL_PAISE } from "@/lib/single-services";

const rs = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

/** The plans, as on /pricing. */
export const SG_PLANS = {
  standard: { name: "Website Standard", price: "₹2,999", per: "साल" },
  premium: { name: "Website Premium", price: "₹5,999", per: "साल" },
  growth: { name: "Growth Plan", price: "₹2,999", per: "महीना" },
} as const;

export type SgStep = { n: number; title: string; time: string; goal: string; say: string[]; tips: string[] };

/** The visit, in order. "say" = lines to speak almost as written; "tips" = what to do. */
export const SG_STEPS: SgStep[] = [
  {
    n: 1, title: "जाने से पहले की तैयारी", time: "5 मिनट", goal: "खाली हाथ नहीं, उनके धंधे की report लेकर जाएँ।",
    say: [],
    tips: [
      "पहले अपने Shubhora account से login करें, फिर shubhora.com/google-check पर उनके धंधे की मुफ़्त जाँच चलाएँ। login हो तो \"checking for a customer\" अपने आप टिक रहता है; login न हो तो ख़ुद टिक करके अपना नाम और नंबर डालें।",
      "report में 2 कमज़ोर बातें नोट करें (जैसे: फ़ोटो कम, review के जवाब नहीं, website नहीं)।",
      "उनके जैसे धंधे की एक बनी हुई website phone में खोलकर रखें (shubhora.com/in पर शहर और धंधे से मिलेगी)।",
      "अपना ख़ुद का Shubhora card और website तैयार रखें। जो आप ख़ुद चलाते हैं, वही सबसे अच्छा नमूना है।",
      "अपना join link तैयार रखें: shubhora.com/join/आपका-username। Franchise हों तो shubhora.com/start?f=आपका-code (Admin → Dashboard में लिखा है)।",
      "phone charged, net चालू।",
    ],
  },
  {
    n: 2, title: "शुरुआत", time: "1 मिनट", goal: "बेचने वाला नहीं, मदद करने वाला लगें।",
    say: [
      "नमस्ते जी, मैं Shubhora से हूँ। आपकी दुकान की Google पर एक मुफ़्त जाँच की है, 2 मिनट में दिखा दूँ?",
      "इसमें कुछ ख़रीदना नहीं है, बस देख लीजिए कि ग्राहक आपको online कैसे देखता है।",
    ],
    tips: [
      "report उनके हाथ में phone देकर दिखाएँ।",
      "दिखाने के बाद उसी पन्ने पर \"Send to customer\" दबाएँ और ग्राहक का नाम व WhatsApp नंबर डालें। report का PDF, आपका join link और आपका नंबर आपके अपने WhatsApp से जाता है, और ग्राहक आपकी CRM में lead बन जाता है।",
      "ग्राहक खड़ा हो तो रुकें, पहले उनका काम होने दें।",
    ],
  },
  {
    n: 3, title: "4 सवाल पूछें, फिर चुप रहकर सुनें", time: "3 मिनट", goal: "उनका सबसे बड़ा एक दर्द पकड़ना।",
    say: [
      "नए ग्राहक आपके पास ज़्यादातर कहाँ से आते हैं?",
      "WhatsApp पर जो पूछताछ आती है, उसका जवाब कौन देता है? रात को या भीड़ में छूट जाती है?",
      "पुराने ग्राहक को दोबारा बुलाने के लिए अभी क्या करते हैं?",
      "पोस्टर, Facebook, Instagram कौन संभालता है? महीने का कितना ख़र्च और समय जाता है?",
    ],
    tips: ["जवाब के बीच में न बोलें।", "जो बात वे दो बार बोलें, वही उनका दर्द है। आगे सिर्फ़ उसी पर बात करें।"],
  },
  {
    n: 4, title: "बताएँ नहीं, दिखाएँ", time: "5 मिनट", goal: "एक दर्द, एक हल, phone पर सामने।",
    say: [
      "आपने बताया कि … (उनका दर्द उनके ही शब्दों में)। देखिए, यह अपने आप ऐसे होता है।",
      "यह आपके ही नंबर से, आपके ही नाम से चलेगा।",
    ],
    tips: [
      "ज़्यादा से ज़्यादा 3 चीज़ें दिखाएँ। पूरी list सुनाने से ग्राहक थक जाता है।",
      "उनके धंधे के हिसाब से क्या दिखाना है, यह \"धंधे के हिसाब से\" वाले हिस्से में है।",
      "अपने account में आज का पोस्टर खोलकर दिखाएँ: नाम, फ़ोटो और नंबर अपने आप लगे होते हैं। कहें: \"आपका भी रोज़ ऐसे ही बनेगा।\"",
    ],
  },
  {
    n: 5, title: "दाम बताएँ", time: "2 मिनट", goal: "दाम को रोज़ के ख़र्च और अभी के ख़र्च से जोड़ना।",
    say: [
      `Website और digital card: ${SG_PLANS.standard.price} साल का, यानी रोज़ के करीब ₹8। GST शामिल।`,
      `रोज़ का पोस्टर, WhatsApp पर AI जवाब, CRM, Google, सब मिलाकर Growth Plan ${SG_PLANS.growth.price} महीना, यानी रोज़ के ₹100। एक लड़का रखने से बहुत कम।`,
      "कोई lock-in नहीं है। जब चाहें रोक दें, website और card फिर भी चलते रहेंगे।",
    ],
    tips: ["दाम बोलकर चुप हो जाएँ। पहले ग्राहक को बोलने दें।", "अपनी तरफ़ से छूट न दें। छूट सिर्फ़ कंपनी की चालू offer हो तो।"],
  },
  {
    n: 6, title: "सौदा पक्का करें", time: "2 मिनट", goal: "आज ही एक छोटा कदम।",
    say: [
      "शुरू कर दें? अभी आपके phone पर 5 मिनट में account बनाकर सवाल भर लेते हैं। payment के 24 से 48 घंटे में website और card तैयार मिलेगा।",
      "आप Standard website से शुरू करना चाहेंगे या Premium से? Premium में Growth Plan का पहला महीना मुफ़्त है।",
      "payment आप अपने phone से, app में ही ख़ुद कीजिए।",
    ],
    tips: [
      "क्रम यही रखें: (1) ग्राहक अपने phone पर आपका link खोले (report वाले message में \"यहाँ से शुरू करें\")। (2) अपने mobile नंबर से account बनाए। (3) app के आसान सवाल साथ बैठकर भरें; Google की जानकारी पहले से भरी मिलती है। (4) Standard या Premium चुने। (5) app में ही ख़ुद pay करे।",
      "account आपके link से नहीं बना तो ग्राहक आपके नाम नहीं जुड़ेगा।",
      "Growth Plan या अकेली सेवा ग्राहक app में \"My plan\" से लेता है। अलग रकम या advance हो तो Admin → Payment links से उसी ग्राहक का link बनाएँ (admin / franchise login)।",
      "payment सिर्फ़ app में या कंपनी के link से। नकद या अपने खाते में कभी नहीं।",
      "ग्राहक का password या OTP कभी न माँगें, न ख़ुद डालें।",
      "\"सोच के बताऊँगा\" पर: अगली बात की तारीख़ और समय वहीं तय करें।",
    ],
  },
  {
    n: 7, title: "जाने के बाद", time: "उसी दिन", goal: "ग्राहक को भूलने न दें।",
    say: [],
    tips: [
      "उसी दिन WhatsApp पर धन्यवाद भेजें (\"Messages\" में तैयार है)। report पहले ही \"Send to customer\" से जा चुकी है।",
      "2 दिन बाद call करें: इसकी याद आपकी CRM के \"आज\" में अपने आप आती है। 7 दिन बाद आख़िरी बार याद दिलाएँ, उससे ज़्यादा नहीं।",
      "जो ख़रीद ले, उसका पहले 2 दिन का काम पूरा कराएँ (\"बिक्री के बाद\" देखें)।",
    ],
  },
];

export type SgTrade = { id: string; name: string; emoji: string; pain: string[]; show: string[]; plan: string; line: string };

/** By kind of business: what hurts, the three things to show, the plan to suggest, one opening line. */
export const SG_TRADES: SgTrade[] = [
  { id: "shop", name: "किराना / जनरल दुकान", emoji: "🛒",
    pain: ["ग्राहक बगल की दुकान या online चला जाता है", "offer बताने का कोई तरीका नहीं", "उधार और पुराने ग्राहक याद नहीं रहते"],
    show: ["रोज़ का पोस्टर, WhatsApp Status पर", "catalogue से WhatsApp पर order", "पुराने ग्राहकों को त्योहार की शुभकामना और offer"],
    plan: "Website Standard + रोज़ पोस्टर (अकेली सेवा) या Growth Plan",
    line: "आपके ग्राहक रोज़ Status देखते हैं। वहाँ रोज़ आपकी दुकान का offer दिखे तो?" },
  { id: "jewel", name: "सोनार / ज्वेलरी", emoji: "💍",
    pain: ["रोज़ का रेट ग्राहकों तक नहीं पहुँचता", "बिल, पुराना सोना, गिरवी, कारीगर का हिसाब काग़ज़ पर", "scheme की किस्त याद दिलानी पड़ती है"],
    show: ["आज के रेट का पोस्टर एक बटन में", "Jewellery software: बिल, पुराना सोना, गिरवी, कारीगर, scheme", "showroom जैसी website"],
    plan: "Website Premium + Jewellery software (दाम कंपनी से)",
    line: "आज के सोने के रेट का पोस्टर आपके नाम के साथ एक बटन में बने और Status पर लग जाए, तो कैसा रहेगा?" },
  { id: "mobile", name: "मोबाइल / accessory शॉप", emoji: "📱",
    pain: ["IMEI और stock का हिसाब गड़बड़", "रिपेयर के फ़ोन और दिन के cash-UPI का हिसाब कॉपी में", "नए model का प्रचार नहीं हो पाता"],
    show: ["Mobile shop software: बिल, stock, IMEI", "रिपेयर का job card और दिन का हिसाब: cash, UPI, मुनाफ़ा, उधार", "नए फ़ोन का पोस्टर और reel"],
    plan: "Website Premium + Mobile shop software (दाम कंपनी से)",
    line: "बिका हुआ या ग़लत IMEI बिल में चले ही नहीं और stock अपने आप घटे, तो कितनी गड़बड़ बचेगी?" },
  { id: "tailor", name: "टेलर / बुटीक / साड़ी", emoji: "🧵",
    pain: ["नाप की कॉपी खो जाती है", "कौन सा कपड़ा किस कारीगर के पास है, पता नहीं", "delivery की तारीख़ पर झगड़ा"],
    show: ["Orders · Silai: नाप save, अगली बार दोबारा नहीं लेना", "cutting → सिलाई → तैयार, हर कदम सही आदमी के पास", "तैयार होते ही ग्राहक को WhatsApp"],
    plan: "Website Premium + Orders · Silai (दाम कंपनी से)",
    line: "ग्राहक का नाप एक बार लिया और हमेशा के लिए save। अगली बार सिर्फ़ कपड़ा देना है।" },
  { id: "clinic", name: "क्लिनिक / डॉक्टर / लैब", emoji: "🩺",
    pain: ["फ़ोन पर appointment में staff उलझा रहता है", "मरीज़ समय पर नहीं आता", "Google पर review कम हैं"],
    show: ["website से booking, समय अपने आप दिखता है", "मरीज़ को एक दिन पहले और 2 घंटे पहले याद", "review के जवाब और नए review माँगना"],
    plan: "Website Premium + Growth Plan",
    line: "मरीज़ रात 11 बजे भी appointment ले सके और सुबह आपको list मिल जाए तो?" },
  { id: "coaching", name: "कोचिंग / स्कूल / institute", emoji: "🎓",
    pain: ["admission की पूछताछ आती है पर follow-up नहीं होता", "result और batch का प्रचार कम", "माँ-बाप के वही सवाल बार-बार"],
    show: ["CRM: हर पूछताछ और उसका follow-up", "WhatsApp AI: फ़ीस, batch, समय के जवाब दिन-रात", "result और नए batch के पोस्टर"],
    plan: "Website Standard / Premium + Growth Plan",
    line: "admission के समय जितनी पूछताछ आती है, उनमें से कितनों को दोबारा फ़ोन हो पाता है?" },
  { id: "salon", name: "सैलून / पार्लर / जिम", emoji: "💇",
    pain: ["खाली समय में कुर्सी ख़ाली, भीड़ में ग्राहक लौट जाता है", "पुराना ग्राहक दोबारा नहीं आता", "offer बताने का ज़रिया नहीं"],
    show: ["booking और याद दिलाना", "पुराने ग्राहकों को offer का message", "रोज़ का पोस्टर और reel"],
    plan: "Website Standard + Growth Plan",
    line: "जो ग्राहक 2 महीने से नहीं आया, उसे एक बटन में offer का message चला जाए तो?" },
  { id: "food", name: "रेस्टोरेंट / मिठाई / बेकरी", emoji: "🍽️",
    pain: ["online app वाले मोटा commission लेते हैं", "menu बार-बार भेजना पड़ता है", "त्योहार के order संभालना मुश्किल"],
    show: ["अपनी website का menu, order सीधे आपके WhatsApp पर", "आज के special का पोस्टर", "Google पर फ़ोटो और review के जवाब"],
    plan: "Website Standard + Growth Plan",
    line: "आपका अपना menu link हो, order सीधे आपके WhatsApp पर आए और बीच में कोई commission न हो।" },
  { id: "showroom", name: "शोरूम / dealer (बाइक, EV, इलेक्ट्रॉनिक्स)", emoji: "🏍️",
    pain: ["पूछताछ आती है, salesman follow-up नहीं करता", "कंपनी की website पर आपका showroom नहीं दिखता", "EMI और test ride के वही सवाल"],
    show: ["showroom वाली website: model, रंग, EMI, test ride booking", "CRM: हर lead किस salesman के पास, क्या हुआ", "WhatsApp AI: दाम और EMI के जवाब"],
    plan: "Website Premium + Growth Plan",
    line: "पिछले महीने जितने लोग दाम पूछकर गए, उनमें से कितनों को दोबारा फ़ोन गया?" },
  { id: "service", name: "सर्विस / रिपेयर / RO / AC", emoji: "🔧",
    pain: ["शिकायत फ़ोन पर आती है और भूल जाती है", "AMC और service की तारीख़ याद नहीं रहती", "technician कहाँ है, काम हुआ या नहीं, पता नहीं"],
    show: ["CRM में हर ग्राहक और अगली service की याद", "AI Manager: technician को काम WhatsApp पर, शाम को report", "Google profile: फ़ोटो, post और review के जवाब"],
    plan: "Website Standard + Growth Plan; टीम हो तो AI Manager (दाम कंपनी से)",
    line: "जिस ग्राहक की service 6 महीने बाद है, उसकी याद आपको अपने आप आ जाए तो?" },
  { id: "factory", name: "फ़ैक्ट्री / थोक / distributor", emoji: "🏭",
    pain: ["टीम से रोज़ पूछना पड़ता है कि काम हुआ या नहीं", "हाज़िरी, उधारी और stock अलग-अलग कॉपी में", "मालिक हर छोटी बात में फँसा रहता है"],
    show: ["AI Manager: टीम को काम WhatsApp पर, शाम को एक report", "हाज़िरी, तनख़्वाह, उधारी, stock एक जगह", "dealer के लिए catalogue वाली website"],
    plan: "AI Manager (दाम कंपनी से) + Website Standard",
    line: "शाम को एक WhatsApp में पता चल जाए कि आज किसने क्या किया और क्या रह गया, तो?" },
  { id: "property", name: "प्रॉपर्टी / बीमा / agent", emoji: "🏠",
    pain: ["lead बहुत, याद किसी की नहीं", "हर ग्राहक को वही जानकारी बार-बार भेजनी पड़ती है", "पहचान बनाने के लिए card और website नहीं"],
    show: ["digital card: एक link और QR", "CRM: lead, follow-up, अगली तारीख़", "रोज़ का पोस्टर अपने नाम और फ़ोटो के साथ"],
    plan: "Website Standard + CRM (अकेली सेवा) या Growth Plan",
    line: "आपका visiting card एक link हो जो कभी ख़त्म न हो और जिससे सीधे lead आए।" },
];

export type SgNeed = { says: string; show: string; plan: string };

/** "The customer says … → you show …". */
export const SG_NEEDS: SgNeed[] = [
  { says: "ग्राहक कम आ रहे हैं", show: "Google जाँच की report, फिर Google profile और रोज़ के पोस्टर", plan: "Growth Plan" },
  { says: "WhatsApp के जवाब छूट जाते हैं", show: "WhatsApp AI: उनके सामने एक सवाल पूछकर जवाब दिखाएँ", plan: "WhatsApp AI या Growth Plan" },
  { says: "पोस्टर बनाने का समय नहीं", show: "अपने account का आज का पोस्टर", plan: "रोज़ पोस्टर या Growth Plan" },
  { says: "follow-up नहीं हो पाता", show: "CRM का \"आज\" वाला पन्ना", plan: "CRM या Growth Plan" },
  { says: "website नहीं है / पुरानी है", show: "उनके जैसे धंधे की बनी website (shubhora.com/in)", plan: "Website Standard / Premium" },
  { says: "review कम हैं", show: "review के जवाब और review माँगने का link", plan: "Google रिव्यू या Growth Plan" },
  { says: "टीम संभालना मुश्किल है", show: "AI Manager की शाम वाली report", plan: "AI Manager (दाम कंपनी से)" },
  { says: "बिल और stock काग़ज़ पर है", show: "उनके धंधे का software (सोनार, मोबाइल, टेलर)", plan: "Premium + धंधे का software" },
];

/** The price card. Built from the live price list, so it cannot go stale. */
export function sgPrices(): { name: string; price: string; note: string }[] {
  return [
    { name: SG_PLANS.standard.name, price: `${SG_PLANS.standard.price} / साल`, note: "Dynamic website (5 page तक) + digital card, 12 design, catalogue और WhatsApp order, basic SEO। payment के 24 से 48 घंटे में तैयार।" },
    { name: SG_PLANS.premium.name, price: `${SG_PLANS.premium.price} / साल`, note: "Standard का सब कुछ + हर product का अपना page, पूरा SEO, ChatGPT/Gemini search, website पर AI chat, phone में app की तरह। Growth Plan का पहला महीना मुफ़्त।" },
    { name: SG_PLANS.growth.name, price: `${SG_PLANS.growth.price} / महीना`, note: "रोज़ पोस्टर, Facebook/Instagram auto-post, WhatsApp AI 24×7, CRM, Google, broadcast, महीने की report। Website plan ज़रूरी।" },
    ...SERVICE_KEYS.map((k) => ({ name: `अकेली सेवा: ${SINGLE_SERVICES[k].hi}`, price: `${rs(SINGLE_SERVICES[k].paise)} / महीना`, note: SINGLE_SERVICES[k].what[1] })),
    { name: "धंधे का software (सोनार · मोबाइल शॉप · टेलर)", price: "कंपनी से पूछें", note: "Premium के साथ, उस धंधे के लिए अलग से चालू होता है।" },
    { name: "AI Manager (टीम WhatsApp पर)", price: "कंपनी से पूछें", note: "दाम अभी तय नहीं है। अपनी तरफ़ से कोई दाम न बोलें।" },
    { name: "Custom Solutions", price: "ज़रूरत के हिसाब से", note: "अपना software, app या automation। पहले ज़रूरत लिखकर कंपनी को भेजें।" },
  ];
}

/** Why the Growth Plan beats four single services — one line for the price talk. */
export const sgGrowthLine = () =>
  `चारों सेवाएँ अलग-अलग लें तो ${rs(SERVICES_TOTAL_PAISE)} महीना। Growth Plan में वही सब और broadcast व report भी, ${SG_PLANS.growth.price} में।`;

export type SgObjection = { q: string; a: string };

export const SG_OBJECTIONS: SgObjection[] = [
  { q: "महँगा है।", a: "समझता हूँ। अभी पोस्टर, Facebook और WhatsApp के जवाब पर जो समय या लड़के की तनख़्वाह जाती है, उससे मिलाकर देखिए। Growth Plan रोज़ के ₹100 का है। चाहें तो सिर्फ़ website से शुरू कीजिए, साल का ₹2,999।" },
  { q: "सोच के बताऊँगा।", a: "बिल्कुल। बस यह बता दीजिए कि किस बात पर सोचना है: दाम, काम आएगा या नहीं, या घर में पूछना है? (जो बोलें, उसी का जवाब दें और अगली बात की तारीख़ तय करें।)" },
  { q: "मेरी website पहले से है।", a: "बहुत बढ़िया। उसमें आप ख़ुद phone से फ़ोटो और दाम बदल पाते हैं? उससे WhatsApp पर order और lead आती है? अगर website ठीक है तो उसे रहने दीजिए, बाकी काम की बात करते हैं: पोस्टर, WhatsApp, CRM।" },
  { q: "Facebook-Instagram मेरा भतीजा / लड़का कर देता है।", a: "अच्छी बात है। रोज़ करता है या जब याद आए? यहाँ रोज़ का पोस्टर अपने आप बनता और post होता है, उसका समय दुकान के काम में लगेगा।" },
  { q: "मेरे ग्राहक online नहीं हैं।", a: "WhatsApp तो सबके पास है। हमारा ज़्यादातर काम WhatsApp पर ही है: Status, जवाब, याद दिलाना।" },
  { q: "result की guarantee दो।", a: "झूठ नहीं बोलूँगा: ग्राहक कितने बढ़ेंगे, यह कोई नहीं बता सकता। guarantee इस बात की है कि काम रोज़ होगा: पोस्टर, जवाब, follow-up। और lock-in नहीं है, काम न आए तो रोक दीजिए।" },
  { q: "पहले भी एक कंपनी को पैसे दिए, कुछ नहीं हुआ।", a: "इसीलिए पहले दिखा रहा हूँ, बेच नहीं रहा। website payment के 24 से 48 घंटे में आपके सामने होगी, और हर महीने की report आपके WhatsApp पर आएगी कि क्या काम हुआ।" },
  { q: "मुझे चलाना नहीं आएगा।", a: "WhatsApp चलाना आता है तो यह भी आ जाएगा। शुरू का setup मैं आपके साथ बैठकर करूँगा, और बदलाव बोलकर भी हो जाता है।" },
  { q: "WhatsApp पर AI ग़लत जवाब दे देगा तो?", a: "AI आपकी दी हुई जानकारी और दाम से जवाब देता है। आप जब चाहें ख़ुद जवाब दे सकते हैं और AI बंद भी कर सकते हैं।" },
  { q: "छूट दोगे?", a: "दाम सबके लिए एक है और GST शामिल है। कंपनी की कोई offer चल रही होगी तो वही मिलेगी, मैं अपनी तरफ़ से दाम नहीं बदल सकता।" },
  { q: "अभी season नहीं है, बाद में।", a: "season से पहले शुरू करने वाले को season में फ़ायदा मिलता है, क्योंकि Google और ग्राहकों तक पहुँचने में समय लगता है। website अभी बनवा लीजिए, Growth Plan season से एक महीना पहले।" },
];

export type SgMessage = { when: string; text: string };

/** Follow-up messages. [नाम], [धंधा], [आपका नाम], [link] are filled by the sales person. */
export const SG_MESSAGES: SgMessage[] = [
  { when: "मिलने के बाद, उसी दिन", text: "नमस्ते [नाम] जी 🙏\nआज समय देने के लिए धन्यवाद। [धंधा] की Google report ऊपर भेज दी है, उसी में शुरू करने का link भी है।\nकोई सवाल हो तो इसी नंबर पर बताइए।\n— [आपका नाम], Shubhora" },
  { when: "2 दिन बाद", text: "नमस्ते [नाम] जी,\nआपके जैसे धंधे की एक website का नमूना भेज रहा हूँ: [link]\nआपकी भी 24 से 48 घंटे में ऐसी बन सकती है। कब बात करें?\n— [आपका नाम], Shubhora" },
  { when: "7 दिन बाद (आख़िरी बार)", text: "नमस्ते [नाम] जी,\nआख़िरी बार याद दिला रहा हूँ, इसके बाद परेशान नहीं करूँगा। जब भी शुरू करना हो, इसी नंबर पर एक \"हाँ\" भेज दीजिए।\n— [आपका नाम], Shubhora" },
  { when: "payment का link भेजते समय", text: "[नाम] जी, यह Shubhora का payment link है: [link]\nआप अपने phone से ख़ुद pay कीजिए। pay होते ही आपका काम शुरू हो जाएगा।" },
  { when: "website तैयार होने पर", text: "नमस्ते [नाम] जी,\nआपकी website तैयार है: [link]\nएक बार देखकर बताइए, कुछ बदलना हो तो आज ही कर देते हैं।\n— [आपका नाम], Shubhora" },
];

/** Never. */
export const SG_DONTS: string[] = [
  "\"Google पर नंबर 1 कर देंगे\" या \"इतने ग्राहक पक्के\" जैसा कोई वादा नहीं।",
  "नकली review, नकली lead या नकली follower की बात भी नहीं।",
  "ग्राहक का password, OTP या card का नंबर न माँगें, न ख़ुद डालें।",
  "पैसा नकद या अपने खाते में नहीं। सिर्फ़ कंपनी के payment link से।",
  "अपनी तरफ़ से छूट, मुफ़्त महीना या कोई नया दाम नहीं।",
  "जो feature बना नहीं है, उसे \"हो जाएगा\" न बोलें। कहें: \"कंपनी से पूछकर बताता हूँ।\"",
  "दूसरी कंपनी की बुराई नहीं। सिर्फ़ अपना काम दिखाएँ।",
  "ग्राहक मना कर दे तो तीसरी बार के बाद message बंद।",
];

/** Always. */
export const SG_DOS: string[] = [
  "पहले सुनें, फिर बोलें। 15 मिनट में से 5 मिनट ग्राहक बोले।",
  "एक मुलाकात में एक दर्द और उसका एक हल।",
  "phone ग्राहक के हाथ में दें, वह ख़ुद चलाकर देखे।",
  "हर मुलाकात के बाद अगला कदम और तारीख़ तय हो।",
  "हर मुलाकात CRM में लिखें: कौन, क्या बोला, अगली तारीख़।",
];

/** After the sale: the first two days, so the customer sees work happen. */
export const SG_AFTER: string[] = [
  "account आपके link से, उनके अपने mobile नंबर पर बने; password वे ख़ुद रखें।",
  "website के सवाल साथ बैठकर भरें: नाम, फ़ोटो, सामान, दाम, समय।",
  "Growth Plan हो तो WhatsApp जोड़ें (Connections → WhatsApp, QR उनके phone से scan)।",
  "Facebook, Instagram और Google profile जोड़ें। login वे ख़ुद करें।",
  "पहला पोस्टर उनके सामने बनाकर उनके Status पर लगवाएँ।",
  "website तैयार होते ही (24 से 48 घंटे) link भेजें और एक बदलाव उनसे ख़ुद करवाएँ।",
  "7वें दिन पूछें: कुछ अटका तो नहीं? यही ग्राहक आगे दूसरों को भेजता है।",
];
