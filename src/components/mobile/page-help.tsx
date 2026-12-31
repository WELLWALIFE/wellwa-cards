"use client";
// "How to use this page" on every Mobile Shop screen — the same idea as Jewellery's (components/jewellery/page-help.tsx).
import { useState } from "react";
import { HelpCircle, X } from "lucide-react";
import { useT } from "@/lib/poster-i18n";
import { useGeneral } from "@/components/mobile/general";

/** A step that is only about phones, IMEI or repair — left out of "Bills & accounts" for other trades. */
export const phoneOnly = (en: string) => /\bphones?\b|imei|repair|\bfits\b|redmi/i.test(en);
const GENERAL_FIRST: Record<string, [string, string]> = {
  bill: ["Type the item's name or brand, or scan its barcode.", "item का नाम या brand लिखें, या barcode scan करें।"],
  items: ["Add item: name and selling price. Pick Product (kept in stock) or Service (a charge for work).", "Item जोड़ें: नाम और बेचने का दाम। सामान (स्टॉक में) या Service (काम का charge) चुनें।"],
};

type Help = { en: string; hi: string; steps: [string, string][] };
const HELP: Record<string, Help> = {
  home: { en: "Your mobile shop", hi: "आपकी मोबाइल दुकान", steps: [
    ["Selling? Tap New bill — search the item or scan it.", "बेच रहे हैं? नया बिल दबाएँ — item खोजें या scan करें।"],
    ["A phone came for repair? Tap New repair job.", "फ़ोन रिपेयर के लिए आया? नया रिपेयर job दबाएँ।"],
    ["New stock came? Tap Purchase and add what came.", "नया माल आया? ख़रीद दबाकर चढ़ाएँ।"],
    ["Items: add everything you sell once, with price.", "Items: जो भी बेचते हैं एक बार दाम के साथ जोड़ें।"],
    ["The top shows today's sale, cash and UPI apart, and udhaar.", "ऊपर आज की बिक्री, cash और UPI अलग, और उधार।"],
  ] },
  bill: { en: "New bill", hi: "नया बिल", steps: [
    ["Type the item's name, or the phone it fits (e.g. 'cover redmi 13'), or scan its barcode.", "item का नाम लिखें, या किस फ़ोन का है (जैसे 'cover redmi 13'), या barcode scan करें।"],
    ["Tap the item to add it. Change qty or price if needed.", "item दबाकर जोड़ें। ज़रूरत हो तो गिनती या दाम बदलें।"],
    ["A phone: scan its IMEI — it is added by itself.", "फ़ोन: IMEI scan करें — अपने-आप जुड़ जाएगा।"],
    ["Pick Cash / UPI / Card. Money left? Pick 'Part / udhaar' and type what came.", "Cash / UPI / Card चुनें। पैसा बाकी? 'कुछ / उधार' चुनकर जो मिला लिखें।"],
    ["Save & WhatsApp sends the bill to the customer's mobile.", "Save & WhatsApp से बिल ग्राहक के मोबाइल पर जाता है।"],
  ] },
  billView: { en: "The bill", hi: "बिल", steps: [
    ["Print: thermal slip or paper (set in Settings).", "Print: थर्मल पर्ची या काग़ज़ (Settings में तय)।"],
    ["Send on WhatsApp / Copy link for the customer.", "WhatsApp पर भेजें / ग्राहक के लिए लिंक कॉपी।"],
    ["Money left? Take payment when it comes.", "पैसा बाकी? आने पर Take payment।"],
    ["Mistake? Cancel with a reason — the stock comes back.", "गलती? वजह लिखकर रद्द करें — स्टॉक वापस आ जाएगा।"],
    ["Customer brought something back? Return items — type how many; the stock goes back and the bill stays as it was.", "ग्राहक कुछ वापस लाया? सामान वापसी — कितने पीस लिखें; स्टॉक वापस चढ़ता है और बिल जैसा था वैसा रहता है।"],
  ] },
  items: { en: "Items and stock", hi: "Items और स्टॉक", steps: [
    ["Add item: name, category, selling price. 'Fits' = the phones it is for.", "Item जोड़ें: नाम, category, बेचने का दाम। 'किस फ़ोन का' = जिन फ़ोन में लगता है।"],
    ["Opening stock: how many you have now.", "शुरुआती स्टॉक: अभी कितने हैं।"],
    ["Low stock at: the count at which it shows in the low list.", "कम स्टॉक: कितने बचने पर सूची में दिखे।"],
    ["A phone is sold by IMEI — add its IMEIs with Purchase.", "फ़ोन IMEI से बिकता है — IMEI ख़रीद से चढ़ाएँ।"],
  ] },
  papers: { en: "Papers", hi: "काग़ज़", steps: [
    ["Tap New and choose the paper. Or start from an estimate, a quotation or an order: it opens filled in.", "‘नया’ दबाकर काग़ज़ चुनें। या estimate, quotation, order से शुरू करें: सब भरा हुआ खुलता है।"],
    ["Order → challan → bill: each is one tap on the paper before it.", "Order → चालान → बिल: हर अगला पिछले काग़ज़ पर एक tap।"],
    ["Stock goes down when the challan is saved, not again on its bill.", "स्टॉक चालान save होते ही घटता है, बिल पर दोबारा नहीं।"],
    ["Nothing goes to anybody until you tap Send.", "जब तक आप ‘भेजें’ न दबाएँ, किसी को कुछ नहीं जाता।"],
  ] },
  purchase: { en: "Purchase (stock in)", hi: "ख़रीद (माल आया)", steps: [
    ["Supplier and their bill number (optional).", "सप्लायर और उनका बिल नंबर (optional)।"],
    ["Pick each item, type how many came and the cost of one.", "हर item चुनें, कितने आए और एक की लागत लिखें।"],
    ["Phones: scan every IMEI, one per line.", "फ़ोन: हर IMEI scan करें, एक line में एक।"],
    ["Save — the stock goes up.", "Save — स्टॉक बढ़ जाएगा।"],
  ] },
  gst: { en: "GST of the month", hi: "महीने का GST", steps: [
    ["Choose the month on top.", "ऊपर महीना चुनें।"],
    ["Purchases: write the GST that is on the supplier's bill. It comes off the GST you pay.", "ख़रीद: सप्लायर के बिल पर लिखा GST भरें। वह आपके भरने वाले GST में से घटता है।"],
    ["GSTR-2B match: bring the file from the GST portal. The app shows what does not match.", "GSTR-2B मिलान: GST portal से file लाएँ। जो नहीं मिलता, app दिखा देता है।"],
    ["To pay: what is left after the credit, with the table numbers of GSTR-3B.", "कितना भरना है: credit के बाद क्या बचा, GSTR-3B के table नंबर के साथ।"],
    ["Give the file to your CA and let the figures be checked.", "File अपने CA को दें और आँकड़े जँचवा लें।"],
    ["File return: first GSTR-1, then GSTR-3B. The page says what stops it and what comes next. Only the owner can file, with an OTP.", "Return भरें: पहले GSTR-1, फिर GSTR-3B। क्या रोक रहा है और आगे क्या करना है, page बताता है। Return सिर्फ़ मालिक, OTP से भर सकते हैं।"],
  ] },
  books: { en: "Books for your CA", hi: "बही-खाता (CA के लिए)", steps: [
    ["The books make themselves from your bills, purchases, expenses and salaries. Correct a bill and the books are corrected too.", "बही-खाता आपके बिल, ख़रीद, ख़र्चे और salary से अपने आप बनता है। बिल ठीक करेंगे तो यहाँ भी ठीक हो जाएगा।"],
    ["First fill in Settings: cash and bank balance on the first day.", "पहले Settings भरें: पहले दिन का नक़द और bank balance।"],
    ["“To put right” shows what is missing. Tap a line and fill it in.", "“ठीक करना है” में दिखता है कि क्या छूटा है। Line दबाएँ और भरें।"],
    ["Tap any figure to see every entry behind it.", "किसी भी आँकड़े को दबाएँ तो उसके पीछे की हर entry दिखेगी।"],
    ["Your CA checks the figures and signs. The app only prepares them.", "आँकड़े जाँचना और sign करना आपके CA का काम है। App सिर्फ़ तैयारी करता है।"],
  ] },
  booksLedger: { en: "An account", hi: "एक खाता", steps: [
    ["Choose the days on top: this month, this year or your own dates.", "ऊपर दिन चुनें: इस महीने, इस साल या अपनी तारीख़ें।"],
    ["Every line shows what moved and what was left after it.", "हर line में दिखता है कि कितना आया-गया और उसके बाद कितना बचा।"],
    ["Tap a line to open the entry and the paper it comes from.", "Line दबाएँ तो entry और उसका काग़ज़ खुलता है।"],
  ] },
  booksEntry: { en: "An entry", hi: "एक entry", steps: [
    ["Money in or out: amount, what it was for, and cash or which bank.", "पैसा आया या गया: रकम, किस बात का, और नक़द या कौन सा bank।"],
    ["A bill's payment, a purchase or an expense is not written here a second time. It comes by itself.", "बिल का पैसा, ख़रीद या ख़र्चा यहाँ दोबारा नहीं लिखना। वह अपने आप आता है।"],
    ["Paid from another bank account? Open the entry and choose the right one.", "किसी और bank खाते से गया? Entry खोलकर सही खाता चुनें।"],
    ["An entry made by hand can be cancelled with a reason. It is never wiped out.", "हाथ से लिखी entry वजह लिखकर रद्द होती है। मिटाई कभी नहीं जाती।"],
  ] },
  booksBank: { en: "Your bank and your books", hi: "Bank और आपका हिसाब", steps: [
    ["On your bank's website or app choose the account statement and download it as Excel or CSV. Add that file here.", "अपने bank की website या app में account statement चुनें और Excel या CSV में download करें। वही file यहाँ जोड़ें।"],
    ["The app says for each line what it is: a bill's payment, a purchase, an expense. Tap “Yes, that is it”.", "App हर line के लिए बताता है कि वह क्या है: बिल का पैसा, ख़रीद, ख़र्चा। “हाँ, यही है” दबाएँ।"],
    ["The clear ones can be confirmed all at once.", "जो साफ़ हैं, वे सब एक साथ पक्की हो जाती हैं।"],
    ["Is a line not in your books? Say once what it is. The next line like it is proposed the same way.", "कोई line हिसाब में नहीं है? एक बार बताएँ कि वह क्या है। अगली बार वैसी line पर यही सुझाव मिलेगा।"],
    ["The same statement twice does no harm: lines that are here already are not added again.", "वही statement दो बार जोड़ने से कुछ नहीं बिगड़ता: जो lines पहले से हैं, वे दोबारा नहीं जुड़तीं।"],
    ["“Compare” shows every reason why the bank and your books differ.", "“मिलान” में दिखता है कि bank और हिसाब में फ़र्क़ किस-किस वजह से है।"],
  ] },
  booksReports: { en: "Statements and files for your CA", hi: "CA के लिए reports और files", steps: [
    ["Profit and loss and the balance sheet stand in the layout your CA works with, last year beside this year.", "मुनाफ़ा-नुक़सान और balance sheet उसी तरीक़े में हैं जिसमें CA काम करता है, इस साल के साथ पिछला साल।"],
    ["Tap a line to see the accounts it is made of. Tap an account to see its entries.", "Line दबाएँ तो दिखेगा कि वह किन खातों से बनी है। खाता दबाएँ तो उसकी entry खुलेंगी।"],
    ["After 31 March count the goods in the shop and write their value under “Goods in the shop”.", "31 मार्च के बाद दुकान का माल गिनें और उसकी क़ीमत “दुकान का माल” में लिखें।"],
    ["PDF and Excel are in English, so that your CA, the bank and the tax office can read them.", "PDF और Excel English में हैं, ताकि CA, bank और tax office पढ़ सकें।"],
  ] },
  booksCa: { en: "You and your CA", hi: "आप और आपके CA", steps: [
    ["Give your CA a login: they see only the books.", "CA को login दें: उन्हें सिर्फ़ हिसाब दिखेगा।"],
    ["The CA asks about an entry, you answer here. The question is closed by the one who asked it.", "CA किसी entry के बारे में पूछते हैं, आप यहीं जवाब दें। सवाल वही बंद करता है जिसने पूछा।"],
    ["Months: tick what is checked, lock what must not change any more.", "महीने: जो जाँच लिया उस पर निशान, जिसमें अब कुछ नहीं बदलना उस पर lock।"],
    ["A locked month can be opened again, with a reason that stays written.", "Lock किया महीना दोबारा खुल सकता है, पर वजह लिखी रहेगी।"],
    ["File of the year: one ZIP with every statement, list and photo for your CA.", "साल की file: एक ZIP में हर report, list और photo, CA के लिए।"],
  ] },
  booksDues: { en: "Still to pay", hi: "देना बाक़ी", steps: [
    ["Tap a supplier to see the open bills. Write the payment there and the oldest bill is paid first.", "सप्लायर दबाएँ तो बाक़ी बिल दिखेंगे। Payment वहीं लिखें, पुराना बिल पहले चुकेगा।"],
    ["Write the days of credit once: the page then says by when to pay.", "उधार के दिन एक बार लिखें: फिर page बताएगा कि कब तक देना है।"],
    ["A cheque with a later date: write it down. When the bank passes it, tap “Passed”.", "आगे की तारीख़ का cheque: लिख लें। Bank पास करे तब “पास हुआ” दबाएँ।"],
  ] },
  booksTds: { en: "TDS: keep back, deposit, file", hi: "TDS: काटना, जमा करना, file करना", steps: [
    ["Large rents, contracts, fees and commissions are paid less a little tax, and that tax is deposited in the other person's name. This is TDS.", "बड़े किराये, ठेके, fees और commission का पैसा थोड़ा tax काटकर दिया जाता है, और वह tax सामने वाले के नाम जमा होता है। यही TDS है।"],
    ["“To do” says whose TDS is to be kept back and how much. Add their PAN: without it the tax is much higher.", "“करना है” बताता है कि किसका कितना TDS काटना है। उनका PAN लिखें: PAN न हो तो tax बहुत ज़्यादा लगता है।"],
    ["Deposit it on the Income-tax site by the 7th of the next month, then write the numbers of the receipt here.", "अगले महीने की 7 तारीख़ तक Income-tax की site पर जमा करें, फिर रसीद के नंबर यहाँ लिखें।"],
    ["After every quarter your CA files a statement. “Quarters” has its figures as Excel, PDF and a text file.", "हर quarter के बाद CA एक statement file करते हैं। “Quarter” में उसके आँकड़े Excel, PDF और text file में हैं।"],
    ["The app neither deposits nor files anything. Let your CA check the rates.", "App ख़ुद न जमा करता है, न file। Rate अपने CA से जँचवाएँ।"],
  ] },
  booksYear: { en: "Year end: income tax and audit", hi: "साल का अंत: income tax और audit", steps: [
    ["Start with “What does not agree”: books against GST, bank and TDS. A tap opens the place where it is put right.", "पहले “क्या मेल नहीं खाता” देखें: किताबें बनाम GST, bank और TDS। दबाने पर वही जगह खुलती है जहाँ ठीक करना है।"],
    ["“Details” asks what the books cannot know: other income, last year's loss, new or old regime.", "“ब्योरा” वह पूछता है जो किताबों में नहीं होता: दूसरी कमाई, पिछला नुक़सान, नई या पुरानी व्यवस्था।"],
    ["“Income tax” shows how the profit becomes the taxable income, the tax on it, and how much advance tax is due by which day.", "“Income tax” दिखाता है कि मुनाफ़े से tax वाली कमाई कैसे बनी, उस पर कितना tax है, और किस तारीख़ तक कितना advance tax भरना है।"],
    ["“ITR figures” and “Tax audit” are for your CA, as PDF and Excel too.", "“ITR के आँकड़े” और “Tax audit” आपके CA के लिए हैं, PDF और Excel में भी।"],
    ["The app files nothing. The CA checks, corrects, files and signs.", "App कुछ file नहीं करता। जाँचना, सुधारना, भरना और sign करना CA का काम है।"],
  ] },
  booksCompany: { en: "Papers of the company", hi: "Company के काग़ज़", steps: [
    ["First fill in “The company” (CIN, day it was formed, office, auditor) and “People and shares”. Everything else is made from them.", "पहले “Company का ब्योरा” (CIN, किस दिन बनी, office, auditor) और “लोग और share” भरें। बाक़ी सब इन्हीं से बनता है।"],
    ["“Dates” shows what has to be done by which day. Mark it when it is done.", "“तारीख़ें” बताता है कि क्या कब तक करना है। हो जाने पर निशान लगाएँ।"],
    ["“Meetings”: choose what is decided, and the notice and the minutes are drafted, as PDF and Word.", "“Meetings”: क्या तय करना है वह चुनें, notice और minutes का मसौदा बन जाता है, PDF और Word में।"],
    ["“Directors' report” asks its questions once; the report, the notes to the accounts and the forms use the answers.", "“Directors' report” अपने सवाल एक बार पूछता है; report, हिसाब के notes और forms में वही जवाब आते हैं।"],
    ["These are drafts. Your CA or CS reads them and gives the forms on the MCA portal; the directors sign.", "ये मसौदे हैं। पढ़ना और MCA portal पर form देना CA या CS का काम है; sign directors करते हैं।"],
  ] },
  booksSetup: { en: "Settings of the books", hi: "बही-खाता की settings", steps: [
    ["Choose the first day, mostly 1 April, and write the cash and bank balance of that day.", "पहला दिन चुनें, ज़्यादातर 1 अप्रैल, और उस दिन का नक़द और bank balance लिखें।"],
    ["What customers owed and what you owed suppliers comes from your bills by itself.", "ग्राहकों से लेना और सप्लायर को देना आपके बिलों से अपने आप आता है।"],
    ["Add bank accounts, loans, machines and furniture under their own names above.", "Bank खाते, loan, मशीन और furniture ऊपर अपनी-अपनी list में जोड़ें।"],
    ["Last year's balance sheet from your CA has all these figures.", "ये सारे आँकड़े CA की पिछले साल की balance sheet में होते हैं।"],
  ] },
  gstGsp: { en: "E-invoice set-up (your GSP)", hi: "E-invoice का set-up (आपका GSP)", steps: [
    ["Choose a GST Suvidha Provider (GSP) and open an account with it; it gives a client id, a client secret and two addresses.", "कोई GST Suvidha Provider (GSP) चुनकर उसके यहाँ account खोलें; वह client id, client secret और दो address देता है।"],
    ["On einvoice1.gst.gov.in make an API user under that GSP: a user name and a password. Write both here, once.", "einvoice1.gst.gov.in पर उसी GSP के नीचे API user बनाएँ: user name और password। दोनों यहाँ एक बार लिखें।"],
    ["Start with the sandbox: nothing real is made. Switch to production when your CA says yes.", "पहले sandbox से शुरू करें: कुछ असली नहीं बनता। CA की हाँ पर production करें।"],
    ["Then every bill has “Make the e-invoice now” and “Make the e-way bill now”.", "फिर हर बिल पर “अभी e-invoice बनाएँ” और “अभी e-way bill बनाएँ” आ जाता है।"],
  ] },
  gstFile: { en: "E-way bill and e-invoice", hi: "E-way bill और e-invoice", steps: [
    ["Fill in what is marked as missing. The app remembers your own address.", "जो बाकी दिखे वह भरें। आपका अपना पता app याद रखता है।"],
    ["Download the file and upload it yourself on the government site.", "File download करें और सरकारी site पर ख़ुद upload करें।"],
    ["The site gives a number. Write it here: the bill or challan prints it.", "Site एक नंबर देती है। उसे यहाँ लिखें: बिल या चालान पर छप जाएगा।"],
  ] },
  repairNew: { en: "New repair job", hi: "नया रिपेयर job", steps: [
    ["Type the customer's mobile and the phone's model.", "ग्राहक का मोबाइल और फ़ोन का model लिखें।"],
    ["Tap what is wrong, and how the phone looks now (scratches, SIM inside…).", "क्या ख़राबी है और फ़ोन अभी कैसा है (खरोंच, SIM अंदर…) दबाएँ।"],
    ["Estimate and advance, if any. Pick the day it will be ready.", "अंदाज़न ख़र्च और advance, हो तो। कब तक तैयार होगा वो दिन चुनें।"],
    ["Save & WhatsApp: the customer gets the job number and a link to follow it. Then print the slip.", "Save & WhatsApp: ग्राहक को job नंबर और देखने का लिंक जाता है। फिर पर्ची print करें।"],
  ] },
  repairView: { en: "The repair job", hi: "रिपेयर job", steps: [
    ["Tap the step the phone is at: Being repaired → Waiting for part → Ready.", "फ़ोन जिस step पर है वो दबाएँ: काम चालू → पार्ट का इंतज़ार → तैयार।"],
    ["Parts used: search your items and tap — the stock reduces at once.", "लगे parts: अपने items खोजकर दबाएँ — स्टॉक तुरंत घटता है।"],
    ["Repair charge: your labour, apart from the parts.", "Repair charge: आपकी मज़दूरी, parts के अलावा।"],
    ["Ready: the customer gets a WhatsApp with the amount to pay.", "तैयार: ग्राहक को WhatsApp जाता है, देने वाली रक़म के साथ।"],
    ["Give the phone back & make the bill: the advance comes off by itself.", "फ़ोन दें और बिल बनाएँ: advance अपने-आप घट जाता है।"],
    ["Customer said no? Return unrepaired — the parts go back to stock.", "ग्राहक ने मना किया? बिना बने वापस — parts स्टॉक में लौट आते हैं।"],
  ] },
  repairs: { en: "Repair jobs", hi: "रिपेयर jobs", steps: [
    ["In the shop: every phone you have now. Ready: done but not collected. Late: past the promised day.", "दुकान में: अभी जो फ़ोन आपके पास हैं। तैयार: बन गए पर ले नहीं गए। देर: वादे का दिन निकल गया।"],
    ["Search by name, mobile, job number, model or IMEI.", "नाम, मोबाइल, job नंबर, model या IMEI से खोजें।"],
    ["Tap a job to open it.", "job खोलने के लिए उसे दबाएँ।"],
  ] },
  sound: { en: "Payment sound", hi: "Payment की आवाज़", steps: [
    ["Switch the sound ON here, once, and keep the app open: every payment the app learns of is said aloud — a bill paid online, a website order, a payment written on a bill.", "यहाँ एक बार आवाज़ ON करें और app खुला रखें: app को जो भी payment पता चले वो बोलकर बताई जाती है — online भरा बिल, website का order, बिल पर लिखी payment।"],
    ["It says what the APP knows, not your bank account: money that reached your bank without a bill is not seen. Write such a payment under 'QR पर पैसा आया'.", "यह वो बताता है जो APP को पता है, आपका bank खाता नहीं: बिना बिल bank में आया पैसा नहीं दिखता। ऐसी payment 'QR पर पैसा आया' में लिखें।"],
    ["The notification to your phones works with the app closed; the voice only with the app open. Several phones may speak, or one alone.", "फ़ोन की notification app बंद होने पर भी आती है; आवाज़ सिर्फ़ app खुला होने पर। कई फ़ोन बोल सकते हैं, या एक अकेला।"],
  ] },
  loan: { en: "Loan readiness", hi: "Loan की तैयारी", steps: [
    ["Shubhora gives no loan: only a bank or an RBI-licensed NBFC can. This page puts your own figures — 12 months of sales, GST, bank credits, udhaar — in the shape a bank reads.", "Shubhora loan नहीं देता: सिर्फ़ bank या RBI-licensed NBFC दे सकता है। यह page आपके अपने आँकड़े — 12 महीने की बिक्री, GST, bank में आया, उधार — उस रूप में रखता है जो bank पढ़ता है।"],
    ["The band is indicative, never an offer. Download the PDF or Excel and carry it with the papers listed, or send the summary to your CA from your own WhatsApp.", "दायरा सिर्फ़ अंदाज़ा है, offer नहीं। PDF या Excel लें और बताए काग़ज़ों के साथ ले जाएँ, या सार अपने WhatsApp से अपने CA को भेजें।"],
    ["Read your bank statement into Books → Bank and file GST on time: both raise the score a bank sees.", "Bank statement बही-खाता → Bank में पढ़वाएँ और GST समय पर भरें: दोनों से bank को दिखने वाला score बढ़ता है।"],
  ] },
  bills: { en: "Bills", hi: "बिल", steps: [
    ["Bills = every bill. Udhaar = bills with money left. Estimates and Returns have their own tabs.", "बिल = सारे बिल। उधार = जिन पर पैसा बाकी है। Estimate और वापसी के अलग tab हैं।"],
    ["Search by the customer's name, mobile or the bill number.", "ग्राहक के नाम, मोबाइल या बिल नंबर से खोजें।"],
    ["Tap a bill to open it: print again, send on WhatsApp, take udhaar, return items or cancel.", "बिल दबाकर खोलें: दोबारा print, WhatsApp पर भेजना, उधार लेना, सामान वापसी या रद्द।"],
  ] },
  reports: { en: "Reports", hi: "रिपोर्ट", steps: [
    ["Pick the period: today, this month, or your own dates.", "अवधि चुनें: आज, ये महीना, या अपनी तारीख़ें।"],
    ["Sale is after returns. Money in is what really came — cash, UPI, card and EMI apart.", "बिक्री वापसी घटाकर है। आए पैसे = जो सच में आया — cash, UPI, card और EMI अलग।"],
    ["Send the summary to yourself or your partner on WhatsApp.", "सार खुद को या partner को WhatsApp पर भेजें।"],
    ["Download: files open in Excel. Give the sales register and HSN summary to your CA.", "डाउनलोड: फ़ाइलें Excel में खुलती हैं। बिक्री रजिस्टर और HSN सार अपने CA को दें।"],
  ] },
  stocktake: { en: "Count the stock", hi: "स्टॉक मिलान", steps: [
    ["Scan each piece on the shelf (one scan = one piece), or tap an item and type its count.", "shelf का हर पीस scan करें (एक scan = एक पीस), या item दबाकर गिनती लिखें।"],
    ["Phones: scan each IMEI. At the end you see which IMEIs were not found.", "फ़ोन: हर IMEI scan करें। आख़िर में दिखेगा कौन-से IMEI नहीं मिले।"],
    ["Your count stays on this phone until you finish — you can stop and come back.", "आपकी गिनती इसी फ़ोन में रहती है जब तक पूरा न करें — रुककर बाद में आ सकते हैं।"],
    ["Check the differences, download the list, then 'Set stock to my count'. Items you did not count are not changed.", "फ़र्क़ देखें, list डाउनलोड करें, फिर 'स्टॉक मेरी गिनती जितना करें'। जो item नहीं गिने वो नहीं बदलते।"],
  ] },
  labels: { en: "Barcode labels", hi: "Barcode label", steps: [
    ["Search an item and tap it. Type how many stickers you want.", "item खोजकर दबाएँ। कितने sticker चाहिए लिखें।"],
    ["No barcode on the item? Tap 'Give them a barcode' — we make one.", "item पर barcode नहीं? 'इन्हें barcode दें' दबाएँ — हम बना देते हैं।"],
    ["Print: 50×25 mm stickers. On the bill, scan the sticker and the item is added.", "Print: 50×25 mm sticker। बिल पर sticker scan करते ही item जुड़ जाता है।"],
  ] },
  settings: { en: "Settings", hi: "Settings", steps: [
    ["Shop name, address, phone — printed on every bill.", "दुकान का नाम, पता, फ़ोन — हर बिल पर छपते हैं।"],
    ["GST: switch on only if you have a GSTIN.", "GST: तभी चालू करें जब आपके पास GSTIN हो।"],
    ["Paper: your printer's size.", "Paper: आपके printer का साइज़।"],
    ["UPI ID: a QR for the exact amount then shows on bills and on the counter.", "UPI ID: तब बिल पर और counter पर सही रक़म का QR दिखता है।"],
    ["Udhaar reminders, points, combo offers, branches and staff commission are further down.", "उधार की याद-दिलाई, points, combo offer, ब्रांच और staff commission नीचे हैं।"],
  ] },
  expenses: { en: "Expenses and cash book", hi: "ख़र्चे और रोकड़", steps: [
    ["Paid rent, electricity, salary or tea? Tap the head, type the amount, Save.", "किराया, बिजली, तनख़्वाह या चाय दी? मद दबाएँ, रक़म लिखें, Save करें।"],
    ["Cash book (top): money in today minus cash spent = cash that should be in the drawer.", "रोकड़ (ऊपर): आज आया पैसा घटा cash ख़र्च = दराज़ में इतना cash होना चाहिए।"],
    ["Reports show the month's expenses and the profit left after them.", "रिपोर्ट में महीने के ख़र्चे और उनके बाद बचा मुनाफ़ा दिखता है।"],
  ] },
  transfer: { en: "Stock transfer", hi: "स्टॉक ट्रांसफ़र", steps: [
    ["Pick From and To (main shop or a branch).", "कहाँ से और कहाँ (मेन दुकान या ब्रांच) चुनें।"],
    ["Search the item, type how many; for a phone scan its IMEIs.", "item खोजें, कितने लिखें; फ़ोन के IMEI scan करें।"],
    ["Save: the stock leaves one place and shows in the other. The total stays the same.", "Save: स्टॉक एक जगह से घटकर दूसरी में दिखता है। कुल स्टॉक वही रहता है।"],
  ] },
};

export function MsHelp({ k }: { k: string }) {
  const { lang } = useT(); const hi = lang !== "en";
  const [open, setOpen] = useState(false);
  const g = useGeneral();
  const h0 = HELP[k];
  if (!h0) return null;
  const h = !g ? h0 : { en: k === "home" ? "Bills & accounts" : h0.en, hi: k === "home" ? "बिल और हिसाब" : h0.hi, steps: [...(GENERAL_FIRST[k] ? [GENERAL_FIRST[k]] : []), ...h0.steps.filter((s) => !phoneOnly(s[0]))] };
  return (
    <div className="print:hidden">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex items-center gap-1.5 rounded-full border border-brand/30 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-ink"><HelpCircle className="h-3.5 w-3.5" /> {hi ? "इस page को कैसे चलाएँ" : "How to use this page"}</button>
      {open && (
        <div className="mt-2 rounded-2xl border border-brand/30 bg-surface p-3 shadow-card">
          <div className="mb-1.5 flex items-center justify-between"><p className="text-sm font-bold">{hi ? h.hi : h.en}</p><button type="button" onClick={() => setOpen(false)} aria-label="Close" className="-m-3 grid h-10 w-10 shrink-0 place-items-center text-muted"><X className="h-4 w-4" /></button></div>
          <ol className="space-y-1.5">{h.steps.map(([en, hh], i) => <li key={en} className="flex gap-2 text-[13px]"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-brand-ink">{i + 1}</span><span>{hi ? hh : en}</span></li>)}</ol>
        </div>
      )}
    </div>
  );
}
