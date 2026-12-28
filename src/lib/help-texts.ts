// The "?" help texts for processes (owner, 18 Dec 2026: "bahut saare process hain, sabko samjha nahi sakta — jahan samjhana
// pade wahan ? laga do"). Same shape and voice as HELP in components/poster/field-help.tsx: what it is, how to do it (which
// button / page), what happens next — two to four plain lines, English and Hindi. Grouped by area. Shown by HelpTip / AppHelp.
// Keep every line true to the code beside it: never promise what the app does not do.
import type { Entry } from "@/components/poster/field-help";

/** Logins and sign-up (member login, admin login, sign-up links, franchise application). */
export const HELP_AUTH = {
  memberLogin: {
    t: "Who logs in here", th: "यहाँ कौन login करता है",
    en: "Shop owners log in here to their app: card, website, posters and CRM. A sales team member (telecaller, sales executive) also logs in here with their own account, then opens CRM to work on the leads given to them. Type your mobile number (or username / email) and password, then press Log in.",
    hi: "दुकान वाले यहाँ अपने app में login करते हैं: card, website, poster और CRM। Sales team के लोग (telecaller, sales executive) भी यहीं अपने account से login करते हैं, फिर CRM खोलकर अपनी दी गई leads पर काम करते हैं। अपना mobile number (या username / email) और password लिखें, फिर Log in दबाएँ।",
  },
  memberForgot: {
    t: "Forgot password", th: "Password भूल गए",
    en: "Tap Forgot password? and type your mobile, username or email. A link to choose a new password goes to the email you gave when you made the account. It works for 1 hour. If there is no email in the account, Shubhora support gives you a new password on WhatsApp.",
    hi: "Forgot password? दबाएँ और अपना mobile, username या email लिखें। Account बनाते समय जो email दिया था, उस पर नया password बनाने का link जाएगा। Link 1 घंटे तक चलता है। Account में email नहीं है तो Shubhora support WhatsApp पर नया password देता है।",
  },
  adminLogin: {
    t: "Who logs in here", th: "यहाँ कौन login करता है",
    en: "The panel for the Super Admin, Shubhora staff and franchises. Log in with your mobile number (or e-mail) and password. A franchise sees only its own panel: its users, team and earnings. If 2-step is set up, type the 6-digit code from your authenticator app next. The same mobile and password also open the app at shubhora.com/login.",
    hi: "यह panel Super Admin, Shubhora staff और franchise के लिए है। अपने mobile number (या e-mail) और password से login करें। Franchise को सिर्फ़ अपना panel दिखता है: अपने users, team और कमाई। 2-step चालू है तो उसके बाद authenticator app का 6 अंकों का code लिखें। यही mobile और password shubhora.com/login पर app भी खोलते हैं।",
  },
  adminForgot: {
    t: "Forgot the panel password", th: "Panel का password भूल गए",
    en: "Ask the Super Admin to set a new password for your login (Staff & roles). A sub-franchise can also ask its main franchise (Sub-franchises → the key button). Then log in with the new password. The Forgot password? link sends a reset link only to an account that has an e-mail.",
    hi: "Super Admin से अपने login का नया password set करवाएँ (Staff & roles)। Sub-franchise अपनी main franchise से भी करवा सकती है (Sub-franchises → चाबी वाला button)। फिर नए password से login करें। Forgot password? link सिर्फ़ उसी account को reset link भेजता है जिसमें e-mail है।",
  },
  signup: {
    t: "Making your account", th: "अपना account बनाना",
    en: "Make your account with your own mobile number and a password — you log in with these later. If you opened a franchise's or a sales person's link (shubhora.com/start?f=…), your account joins that franchise and the sale is counted for the person who sent the link. Your app works the same either way.",
    hi: "अपने mobile number और password से account बनाएँ — बाद में इन्हीं से login होगा। अगर आप किसी franchise या sales वाले के link (shubhora.com/start?f=…) से आए हैं, तो आपका account उस franchise से जुड़ता है और बिक्री link भेजने वाले के नाम गिनी जाती है। आपका app दोनों तरह एक जैसा चलता है।",
  },
  franchiseApply: {
    t: "After you apply", th: "Apply करने के बाद",
    en: "Fill the form and press Send application. The Shubhora team calls you within 2 working days about your area and terms. When you are approved, your franchise and its panel login are made, and we message you.",
    hi: "Form भरें और Send application दबाएँ। Shubhora team 2 working days में आपको call करके इलाका और शर्तें तय करती है। Approve होते ही आपकी franchise और panel का login बन जाता है, और हम आपको message करते हैं।",
  },
  franchisePassword: {
    t: "Your panel login", th: "आपका panel login",
    en: "Your mobile number in this form is your panel login ID. The password you set here becomes your panel password once Shubhora approves you. If this mobile already has a Shubhora account, its old password stays — use that one. After approval, log in at shubhora.com/admin/login.",
    hi: "इस form का mobile number ही आपका panel login ID है। यहाँ जो password रखेंगे, Shubhora के approve करने पर वही panel का password बनेगा। अगर इस mobile पर पहले से Shubhora account है, तो उसका पुराना password ही चलेगा। Approval के बाद shubhora.com/admin/login पर login करें।",
  },
} satisfies Record<string, Entry>;

/** Admin → My team. */
export const HELP_TEAM = {
  page: {
    t: "My team", th: "मेरी team",
    en: "Your own telecallers and sales executives. Add each one with name and mobile. They log in to the Shubhora app with their own mobile and open CRM. Each sees only the leads you give them (a Manager sees all). This page shows their leads, sales, incentive and funnel.",
    hi: "आपके अपने telecaller और sales executive। हर एक को नाम और mobile से जोड़ें। वे अपने mobile से Shubhora app में login करके CRM खोलते हैं। हर एक को सिर्फ़ आपकी दी हुई leads दिखती हैं (Manager को सब)। इस page पर उनकी leads, बिक्री, incentive और funnel दिखता है।",
  },
  add: {
    t: "Add a member", th: "Member जोड़ें",
    en: "Type the name, 10-digit mobile and role, then press Add. No password is made and the app sends no message. Copy the Invite text and send it on WhatsApp yourself. The member makes a free Shubhora account with THIS mobile, then you press Confirm on their row.",
    hi: "नाम, 10 अंकों का mobile और role लिखकर Add दबाएँ। कोई password नहीं बनता और app कोई message नहीं भेजता। Invite का text copy करके खुद WhatsApp पर भेजें। Member इसी mobile से free Shubhora account बनाए, फिर आप उसकी line पर Confirm दबाएँ।",
  },
  roles: {
    t: "Roles", th: "Roles",
    en: "Telecaller and Sales executive: see only the leads given to them (the name is for your reports and incentive). Manager: sees every lead of the team's CRM. You can change a role later with the pencil button.",
    hi: "Telecaller और Sales executive: सिर्फ़ अपनी दी गई leads देखते हैं (नाम आपकी report और incentive के लिए है)। Manager: team के CRM की हर lead देखता है। Role बाद में pencil वाले button से बदल सकते हैं।",
  },
  confirm: {
    t: "Account found — Confirm", th: "Account मिला — Confirm",
    en: "Sign-up has no OTP, so anyone could make an account on a mobile. When an account shows on the member's mobile, check the name and press Confirm only if it is really theirs. Until you confirm, they see nothing. No account yet? Ask them to sign up, then tap Check again.",
    hi: "Sign-up में OTP नहीं है, इसलिए किसी भी mobile पर कोई भी account बना सकता है। Member के mobile पर account दिखे तो नाम देखें, और पक्का उसी का हो तभी Confirm दबाएँ। Confirm से पहले उसे कुछ नहीं दिखता। Account अभी नहीं बना? उससे sign up करवाएँ, फिर Check again दबाएँ।",
  },
  links: {
    t: "Invite and Sale link", th: "Invite और Sale link",
    en: "Invite copies a ready message: how to sign up and the link that opens their leads. Send it on WhatsApp yourself. Sale link is the member's own sign-up link: a customer who signs up with it joins your franchise and is counted as that member's sale.",
    hi: "Invite एक तैयार message copy करता है: sign up कैसे करें और उनकी leads खोलने वाला link। इसे खुद WhatsApp पर भेजें। Sale link member का अपना sign-up link है: जो customer इससे sign up करे, वो आपकी franchise में जुड़ता है और उस member की बिक्री गिना जाता है।",
  },
  offRemove: {
    t: "Switch off / Remove", th: "बंद करें / हटाएँ",
    en: "Switch off: the member stops seeing the team's leads; you can switch them on again. Remove: they leave the team. In both cases their open leads go back to unassigned — give them to someone else in the CRM. Old sales stay in the statements.",
    hi: "बंद करें: member को team की leads दिखना बंद; बाद में फिर चालू कर सकते हैं। हटाएँ: वो team से निकल जाता है। दोनों में उसकी खुली leads वापस \"unassigned\" हो जाती हैं — CRM में किसी और को दे दें। पुरानी बिक्री statement में बनी रहती है।",
  },
  crm: {
    t: "Sales CRM", th: "Sales CRM",
    en: "The team works in the CRM of this one app account. Log in to the app (shubhora.com/login) with that account and open CRM. Add leads there (+, Lead sources or import), then give them out: open a lead → Assigned to, or Customers → tick box → select → Assigned to, or switch on round-robin in CRM → Settings. Each member sees only their own.",
    hi: "Team इसी एक app account के CRM में काम करती है। उस account से app (shubhora.com/login) में login करके CRM खोलें। वहाँ leads जोड़ें (+, Lead sources या import), फिर बाँटें: lead खोलें → किसे दिया, या Customers → tick box → चुनें → किसे दिया, या CRM → Settings में round-robin चालू करें। हर member को सिर्फ़ अपनी leads दिखती हैं।",
  },
  incentive: {
    t: "Incentive per sale", th: "हर बिक्री पर incentive",
    en: "Set what you pay each role for one sale: a flat ₹ amount or a % of the sale (without GST). Press Save. The statement below only works out the numbers — you pay your team yourself. Shubhora pays nothing from it and your commission does not change.",
    hi: "हर role को एक बिक्री पर आप कितना देंगे, वो set करें: तय ₹ या बिक्री का % (GST के बिना)। Save दबाएँ। नीचे का statement सिर्फ़ हिसाब बनाता है — team को पैसा आप खुद देते हैं। Shubhora इसमें से कुछ नहीं देता और आपका commission नहीं बदलता।",
  },
  statement: {
    t: "Statement", th: "Statement",
    en: "A sale counts when a customer the member signed up (with their Sale link) pays, or when a payment link is made in the member's name (Sold by). Amounts are without GST. Use Earlier / Later to see other months.",
    hi: "बिक्री तब गिनी जाती है जब member के Sale link से जुड़ा customer payment करे, या payment link member के नाम (Sold by) से बना हो। रकम GST के बिना है। दूसरे महीने देखने के लिए Earlier / Later दबाएँ।",
  },
  funnel: {
    t: "Funnel", th: "Funnel",
    en: "Leads that came into the sales CRM in the period you pick, and how far each went. Leads: all that came. Called: a call was logged or the stage moved past New. Visit fixed: a meeting is set. Visit done: the meeting happened. Paid: the lead is Won. The % is out of all leads.",
    hi: "चुने हुए समय में sales CRM में आई leads, और हर lead कहाँ तक पहुँची। Leads: जितनी आईं। Called: call दर्ज हुई या stage New से आगे बढ़ा। Visit fixed: मिलना तय हुआ। Visit done: मिलना हो गया। Paid: lead Won (बिक गई)। % सारी leads में से है।",
  },
  readOnly: {
    t: "Read-only", th: "सिर्फ़ देखने के लिए",
    en: "You are seeing another team (a sub-franchise's, or for the Super Admin any franchise's). You can look but not add, change or remove. Pick your own team in the list to make changes.",
    hi: "आप किसी और की team देख रहे हैं (sub-franchise की, या Super Admin के लिए किसी भी franchise की)। देख सकते हैं, पर जोड़ना, बदलना या हटाना नहीं। बदलाव के लिए list में अपनी team चुनें।",
  },
} satisfies Record<string, Entry>;

/** Admin → Franchises, Payment links, Websites, Sales guide. */
export const HELP_ADMIN = {
  franchises: {
    t: "Franchises", th: "Franchises",
    en: "Channel partners who bring users. Each has a code; its sign-up link (shubhora.com/start?f=CODE) makes new users its own, and every payment by those users earns it a commission. New franchise makes one by hand; Applications are people who applied on the website.",
    hi: "Channel partners जो users लाते हैं। हर एक का code है; उसके sign-up link (shubhora.com/start?f=CODE) से आए users उसी के होते हैं, और उनके हर payment पर उसे commission मिलता है। New franchise से हाथ से बनाएँ; Applications में website से apply करने वाले लोग हैं।",
  },
  commission: {
    t: "Commission %", th: "Commission %",
    en: "First payment: the % the franchise earns on a user's first payment. Renewals: the % on later payments. Both are of the amount without GST (₹2,999 paid → on ₹2,541).",
    hi: "First payment: user के पहले payment पर franchise को कितने % मिलेंगे। Renewals: बाद के payments पर %। दोनों GST के बिना वाली रकम पर हैं (₹2,999 दिए → ₹2,541 पर)।",
  },
  subFranchise: {
    t: "Sub-franchise", th: "Sub-franchise",
    en: "A franchise under a main franchise. It earns up to its parent's %; the parent keeps the difference. Shubhora pays both directly. The main franchise can make sub-franchises and set a new password for their logins (Sub-franchises tab).",
    hi: "किसी main franchise के नीचे की franchise। इसे parent के % तक मिलता है; बाकी फ़र्क parent रखता है। Shubhora दोनों को सीधे देता है। Main franchise sub-franchise बना सकती है और उनके login का नया password set कर सकती है (Sub-franchises tab)।",
  },
  applications: {
    t: "Applications", th: "Applications",
    en: "People who applied on shubhora.com/franchise. Call within 2 working days and agree the area and commission, then press Approve. Approve makes the franchise (active), its login with their mobile and the password they chose (an old Shubhora account keeps its password), and a welcome message for you to send on WhatsApp.",
    hi: "जिन्होंने shubhora.com/franchise पर apply किया। 2 working days में call करें, इलाका और commission तय करें, फिर Approve दबाएँ। Approve से franchise (चालू) बनती है, उनके mobile और चुने password से login बनता है (पुराने Shubhora account का password वही रहता है), और WhatsApp पर भेजने के लिए welcome message तैयार होता है।",
  },
  logins: {
    t: "Logins", th: "Logins",
    en: "The people who open the panel as this franchise; they see only its users and earnings. The login is their mobile and the password they set. Forgot the password? Set a new one in Staff & roles and tell them on the phone.",
    hi: "जो लोग इस franchise के नाम से panel खोलते हैं; उन्हें सिर्फ़ इसके users और कमाई दिखती है। Login उनका mobile है और password जो उन्होंने रखा। Password भूल गए? Staff & roles में नया set करें और phone पर बता दें।",
  },
  payouts: {
    t: "Payouts", th: "Payouts",
    en: "A franchise asks for its balance as a payout. Press Approve, send the money by bank / UPI, then Mark paid with the UTR (and TDS if any). The balance goes down only when it is marked paid.",
    hi: "Franchise अपना balance payout के रूप में माँगती है। Approve दबाएँ, bank / UPI से पैसा भेजें, फिर UTR (और TDS हो तो) डालकर Mark paid करें। Balance तभी घटता है जब paid mark हो।",
  },
  payLink: {
    t: "Payment link", th: "Payment link",
    en: "A link for one user to pay an agreed amount: a plan for some months, a single service, an advance or custom work. Send it on WhatsApp; the user opens it, logs in to their own account and pays. A plan or service starts by itself when paid. Open links end after 14 days. For a free website preview, use Websites → Previews → Payment link: paid at full price, that website goes live at once.",
    hi: "एक user के लिए तय रकम का payment link: कुछ महीनों का plan, कोई single service, advance या custom काम। WhatsApp पर भेजें; user खोलकर अपने account में login करता है और payment करता है। Plan या service payment होते ही अपने-आप चालू। खुले links 14 दिन बाद बंद। Free website preview के लिए Websites → Previews → Payment link इस्तेमाल करें: पूरे दाम पर payment होते ही वो website तुरंत live।",
  },
  soldBy: {
    t: "Sold by", th: "Sold by (किसने बेचा)",
    en: "Pick the team member who made this sale; it counts as their sale in My team (Sales & incentive). Leave \"Whoever signed this user up\" to give it to the member whose Sale link the user used.",
    hi: "जिस team member ने यह बिक्री की, उसे चुनें; My team (Sales & incentive) में उसकी बिक्री गिनी जाएगी। \"Whoever signed this user up\" रहने दें तो उस member को मिलेगी जिसके Sale link से user जुड़ा था।",
  },
  websites: {
    t: "Websites", th: "Websites",
    en: "A website made in the app waits 24 hours, then goes live by itself and the owner gets a WhatsApp. Waiting: not live yet. Paused: held by you — visitors see only the card. Live (7 days): went live in the last 7 days. All: every one. Previews: free previews not paid yet.",
    hi: "App में बनी website 24 घंटे रुकती है, फिर अपने-आप live होती है और owner को WhatsApp जाता है। Waiting: अभी live नहीं। Paused: आपने रोकी — visitors को सिर्फ़ card दिखता है। Live (7 days): पिछले 7 दिन में live हुई। All: सब। Previews: free preview जिनका payment अभी नहीं हुआ।",
  },
  siteActions: {
    t: "Live now / Pause / Resume", th: "Live now / Pause / Resume",
    en: "Live now: visitors see the website at once and the owner gets the \"your website is live\" WhatsApp. Pause: visitors see only the card and the 24-hour clock stops. Resume: it shows again — at once if its time has passed, else at its time.",
    hi: "Live now: website तुरंत दिखने लगती है और owner को \"आपकी website live है\" WhatsApp जाता है। Pause: visitors को सिर्फ़ card दिखता है और 24 घंटे की घड़ी रुक जाती है। Resume: फिर दिखने लगती है — समय निकल चुका हो तो तुरंत, नहीं तो अपने समय पर।",
  },
  previews: {
    t: "Previews", th: "Previews",
    en: "Free website previews of people who have not paid. Each shows for 7 days on a private link, and the app sends up to 3 WhatsApp reminders. Call them: Copy preview link to show it again, Payment link to collect. Paid at full price, the same website goes live in 24 to 48 hours.",
    hi: "जिन्होंने payment नहीं किया, उनके free website preview। हर एक 7 दिन private link पर दिखता है, और app 3 बार तक WhatsApp reminder भेजता है। उन्हें call करें: दोबारा दिखाने के लिए Copy preview link, payment के लिए Payment link। पूरे दाम पर payment होते ही वही website 24 से 48 घंटे में live।",
  },
} satisfies Record<string, Entry>;

/** Admin → Sales guide (the page has its own English / हिंदी switch). */
export const HELP_SALES_GUIDE = {
  t: "How to use this guide", th: "यह guide कैसे इस्तेमाल करें",
  en: "Read it before a visit. 7 steps: the 15-minute visit in order, with lines to say (Copy). By business: what to show each trade. Prices and Answers to objections help on the spot. Messages: copy, fill the [ ] and send on WhatsApp. The buttons on top open the free Google check, ready websites, prices and a payment link.",
  hi: "मुलाकात से पहले पढ़ें। 7 कदम: 15 मिनट की मुलाकात क्रम से, बोलने की लाइनें (Copy) के साथ। धंधे के हिसाब से: हर काम वाले को क्या दिखाएँ। दाम और आपत्तियों के जवाब मौके पर काम आते हैं। Messages: copy करें, [ ] भरें और WhatsApp पर भेजें। ऊपर के buttons से free Google जाँच, बनी हुई websites, दाम और payment link खुलते हैं।",
} satisfies Entry;

/** Member app → CRM. */
export const HELP_CRM = {
  teamView: {
    t: "My CRM and team CRM", th: "मेरा CRM और team का CRM",
    en: "My CRM is your own customers. The button with a team's name opens the CRM of the team you work in. There a Telecaller or Sales executive sees only the leads given to them; a Manager sees all of the team's leads. Call, change the stage and add notes — your boss sees it.",
    hi: "मेरा CRM = आपके अपने customers। Team के नाम वाला button उस team का CRM खोलता है जिसमें आप काम करते हैं। वहाँ Telecaller या Sales executive को सिर्फ़ अपनी दी गई leads दिखती हैं; Manager को team की सारी। Call करें, stage बदलें और notes लिखें — आपके boss को दिखता है।",
  },
  stage: {
    t: "Stage", th: "Stage",
    en: "Tap the stage to change it: New → Contacted → Interested → Follow-up → Visit fixed → Visit done → Won or Lost. Visit fixed with a follow-up time makes a Visit task, and if someone else holds the lead they get an app notification. Won opens the sale form.",
    hi: "Stage बदलने के लिए उस पर tap करें: नया → बात हुई → रुचि है → Follow-up → Visit तय → Visit हुई → बिका या गया। Follow-up समय के साथ Visit तय करने पर Visit का task बनता है, और lead किसी और के पास है तो उसे app पर notification जाता है। बिका दबाने पर बिक्री का form खुलता है।",
  },
  assign: {
    t: "Assigned to", th: "किसे दिया",
    en: "Choose who works on this lead. Only that person (and a manager) sees it in their CRM. Nobody (me) keeps it with you. Many at once: Customers → tick box → select leads → Assigned to.",
    hi: "चुनें कि इस lead पर कौन काम करेगा। सिर्फ़ वही (और manager) इसे अपने CRM में देखेगा। \"किसी को नहीं (मैं)\" = आपके पास। बहुत सारी एक साथ: Customers → tick box → leads चुनें → किसे दिया।",
  },
  followupCard: {
    t: "Auto follow-up", th: "अपने-आप follow-up",
    en: "When on, these messages go from your WhatsApp by themselves on the days you set — only to a lead who wrote to you first, or after a call with them connected. It stops when they reply (a call-back task is made), on Won / Lost, or STOP. Only 10 am – 7 pm, at most 60 a day. With the official WhatsApp API, one outside 24 hours becomes a task to send by hand.",
    hi: "चालू होने पर ये messages आपके WhatsApp से तय दिनों पर अपने-आप जाते हैं — सिर्फ़ उस lead को जिसने पहले आपको लिखा हो, या जिससे call पर बात हुई हो। जवाब आते ही रुकता है (call-back task बनता है), बिका / गया या STOP पर भी। सिर्फ़ सुबह 10 से शाम 7, दिन में ज़्यादा से ज़्यादा 60। Official WhatsApp API में 24 घंटे से बाहर वाला message हाथ से भेजने का task बन जाता है।",
  },
  followupLine: {
    t: "Auto follow-up on this lead", th: "इस lead का अपने-आप follow-up",
    en: "Shows which message is next and when. Stop: no more automatic messages to this customer. Start / Restart: begins again from message 1 — only if they wrote to you or a call connected, and auto follow-up is on in CRM → Settings.",
    hi: "दिखाता है कि अगला कौन-सा message कब जाएगा। रोकें: इस customer को आगे अपने-आप कोई message नहीं। शुरू करें / फिर शुरू: message 1 से दोबारा — तभी जब उन्होंने आपको लिखा हो या call पर बात हुई हो, और CRM → Settings में अपने-आप follow-up चालू हो।",
  },
  sources: {
    t: "Lead sources", th: "Leads कहाँ से आएँ",
    en: "Connect a place once — every enquiry from it comes into this CRM by itself, marked with where it came from, and you get an alert. Tap a card and follow its 2–3 steps: your website (form code or one line), Google Forms, IndiaMART (paste your key), Facebook / Instagram lead forms, other sites (your lead link) or an Excel file. Then press Send a test lead.",
    hi: "एक बार जोड़ दें — वहाँ की हर enquiry अपने-आप इस CRM में आएगी, लिखा होगा कहाँ से आई, और आपको alert मिलेगा। किसी card पर tap करके उसके 2-3 कदम करें: आपकी website (form code या एक line), Google Forms, IndiaMART (अपनी key paste करें), Facebook / Instagram lead forms, दूसरी sites (आपका lead link) या Excel file। फिर Test lead भेजें दबाएँ।",
  },
  agents: {
    t: "Team inbox", th: "Team inbox",
    en: "Add an agent with name and WhatsApp number, press Add. Each gets a join code — send it with Send on WhatsApp. They log in to Shubhora with their own number, open CRM → Settings → Join a team and type the code. Agents see only leads you give them; managers see all. Pause stops them for now.",
    hi: "Agent का नाम और WhatsApp number लिखकर Add दबाएँ। हर एक को join code मिलता है — Send on WhatsApp से भेजें। वो अपने number से Shubhora में login करके CRM → Settings → किसी की team join करें खोलें और code लिखें। Agents को सिर्फ़ आपकी दी leads दिखती हैं; managers को सब। Pause से अभी के लिए रोकें।",
  },
} satisfies Record<string, Entry>;

/** Member app → website order, free preview, going live. */
export const HELP_SITE = {
  choose: {
    t: "Which website?", th: "कौन-सी website?",
    en: "See a free preview of my website: a private preview first, pay only if you like it. Premium: a page for every product or service, on Google, installs like an app. Premium + Customise: extra work, charged separately. Tap one: the order is placed and its page opens to pay.",
    hi: "Website का free preview देखें: पहले private preview, पसंद आए तभी payment। Premium: हर product या काम का अपना page, Google पर, app की तरह install। Premium + Customise: अलग से काम, charge अलग। किसी एक पर tap करें: order हो जाता है और payment का page खुलता है।",
  },
  preview: {
    t: "Free preview", th: "Free preview",
    en: "A preview of your website is made free in about a minute and shown on a private link for 7 days — only people with the link can see it. One free preview per account and per mobile number. Three designs are shown; after the payment you get all 12 designs of your work and can change them any time. Like it? Confirm and pay, and this same website goes live in 24 to 48 hours.",
    hi: "आपकी website का preview लगभग एक मिनट में free बनता है और 7 दिन private link पर दिखता है — सिर्फ़ link वाले देख सकते हैं। हर account और हर mobile number पर एक ही free preview। अभी 3 design दिखते हैं; payment के बाद आपके काम के पूरे 12 design मिलते हैं और कभी भी बदल सकते हैं। पसंद आए तो confirm करके payment करें, यही website 24 से 48 घंटे में live हो जाएगी।",
  },
  payLive: {
    t: "Pay and go live", th: "Payment करके live करें",
    en: "Pay by Razorpay (UPI, card or net banking). One payment for the year, no autopay. After it is paid, the website you saw goes live in 24 to 48 hours. After the 7 days it is kept 30 more days, so paying later also makes it live.",
    hi: "Razorpay से payment करें (UPI, card या net banking)। साल का एक payment, autopay नहीं। Payment के बाद वही website 24 से 48 घंटे में live होती है। 7 दिन के बाद भी 30 दिन और रखा जाता है, तो बाद में payment करने पर भी live होगा।",
  },
  wait: {
    t: "When it goes live", th: "कब live होगी",
    en: "After the payment your website is made, usually in about a minute. Then it waits a little (within 24–48 hours of your order) and goes live by itself — we WhatsApp you when it is live. You do not have to do anything.",
    hi: "Payment के बाद आपकी website बनती है, अक्सर लगभग एक मिनट में। फिर थोड़ा रुककर (order के 24–48 घंटे के अंदर) अपने-आप live होती है — live होते ही WhatsApp आएगा। आपको कुछ नहीं करना है।",
  },
  liveNow: {
    t: "Make my website live now", th: "मेरी website अभी live करें",
    en: "Your website is made and would go live by itself at the time shown. Need it today? Press this and it goes live at once. Anything still missing (photos, prices, your own words) you add yourself in Edit website.",
    hi: "आपकी website बन चुकी है और दिखाए समय पर अपने-आप live होगी। आज ही चाहिए? यह दबाएँ, तुरंत live। जो बाकी है (photos, दाम, अपनी बातें) वो आप Edit website में खुद जोड़ लें।",
  },
} satisfies Record<string, Entry>;

/** Member app → Ads. */
export const HELP_ADS = {
  whatsapp: {
    t: "WhatsApp messages", th: "WhatsApp message",
    en: "People who see the ad tap its button and a WhatsApp chat with you opens. Best for shops, services and agents. The number must be linked to your Facebook Page (Page Settings → Linked accounts → WhatsApp).",
    hi: "Ad देखने वाले button दबाते हैं और आपसे WhatsApp chat खुल जाती है। दुकान, service और agent के लिए सबसे अच्छा। यह number आपके Facebook Page से जुड़ा होना चाहिए (Page Settings → Linked accounts → WhatsApp)।",
  },
  calls: {
    t: "Phone calls", th: "Phone call",
    en: "The ad's button calls your number straight away. Good for urgent work — doctor, repair, taxi. Keep your phone on while the ad runs.",
    hi: "Ad का button सीधे आपके number पर call लगाता है। जल्दी वाले काम के लिए अच्छा — doctor, repair, taxi। Ad चलते समय phone चालू रखें।",
  },
  website: {
    t: "Website / card visits", th: "Website / card visit",
    en: "The ad's button opens your card or website, where people see products, prices and photos. Leave the link empty to use your own card / website link, or paste another link.",
    hi: "Ad का button आपका card या website खोलता है, जहाँ लोग products, दाम और photos देखते हैं। Link खाली छोड़ें तो आपके card / website का link लगेगा, या कोई और link डालें।",
  },
  leads: {
    t: "Leads (form)", th: "Leads (form)",
    en: "A short form opens inside Facebook / Instagram. The name, phone and city come straight into your CRM as a new lead. After the form, a WhatsApp button with your number is shown.",
    hi: "Facebook / Instagram के अंदर ही छोटा form खुलता है। नाम, phone और शहर सीधे आपके CRM में नई lead बनकर आते हैं। Form के बाद आपके number का WhatsApp button दिखता है।",
  },
  account: {
    t: "Ad account", th: "Ad account",
    en: "Ads run from your own Facebook ad account. Facebook takes the ad money from it directly (UPI or card) — not from Shubhora credits. Connect your Facebook Page in Connections and allow \"Manage ads\". Have more than one ad account? Pick it here.",
    hi: "Ads आपके अपने Facebook ad account से चलती हैं। Facebook ad का पैसा सीधे उसी से लेता है (UPI या card) — Shubhora के credits से नहीं। Connections में अपना Facebook Page जोड़ें और \"Manage ads\" की इजाज़त दें। एक से ज़्यादा ad account हैं? यहाँ चुनें।",
  },
  budget: {
    t: "Budget and days", th: "खर्च और दिन",
    en: "Pick how much to spend a day and for how many days. Facebook never takes more than day × days (the Total below). Start small, see the results in My ads, then spend more. The ad is saved paused unless you tap Start now, and you can pause it any time.",
    hi: "रोज़ का खर्च और कितने दिन, चुनें। Facebook रोज़ × दिन (नीचे Total) से ज़्यादा कभी नहीं लेता। छोटे से शुरू करें, My ads में नतीजे देखें, फिर बढ़ाएँ। Start now न दबाएँ तो ad रुकी हुई save होती है, और कभी भी रोक सकते हैं।",
  },
} satisfies Record<string, Entry>;
