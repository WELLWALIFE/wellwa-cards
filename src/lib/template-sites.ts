// Eight complete websites, ready as templates (owner, 27 Dec 2026: "dental, politician, physician, astrologer, religious leader, traders'
// association, social activist, electronics showroom — app sath me ye sabhi website banao, as a template… saare photo AI se… ek perfect
// complete website"). Unlike the generated ones (template-gen.ts) each is written by hand, has its own photographs (public/art/tpl/<folder>,
// all made by AI: the people, the places and the shops are invented) and wears a whole-page design (site.advanced, "|fix:<group>-<design>").
//
// What is only true of the sample — a price, a review, a name, a city, a phone number — never reaches an owner's website:
//   • `demo` (city, phone) is laid over the card by the preview pages only (lib/template-demo.ts);
//   • a block whose id carries "-demo" is dropped when an owner takes the template (card-personalize.ts withoutSamples), like the
//     reviews, the questions, the offer and the prices already are.
// Server only (template-catalog.ts reads it): the list is long.
import type { CardTemplateDef } from "./templates";
import type { CardBlock, CardPage, FormField, GalleryImage, ProductItem, StoryItem } from "./types";
import type { AdvancedSpec, ShowroomParts } from "./site-advanced";

type P = { name: string; pic?: string; price?: string; mrp?: string; badge?: string; category?: string; desc: string; features?: string[]; specs?: [string, string][]; cta?: string };
type Shot = [slug: string, label: string];
export type Site = {
  /** `trade` = the category's own English name (poster-categories.ts), so the design stands with that trade's others; `plain` = what people call it. */
  key: string; folder: string; trade: string; plain: string; design: string; emoji: string; group: string; description: string;
  categoryKey: string; category: string; city: string; phone?: string;
  name: string; jobTitle: string; company: string; lead: "business" | "person"; tagline: string; about: string;
  color: string; look: CardTemplateDef["data"]["template"]; cover: string; avatar?: string; /** What the banner photo keeps in view in a tall crop (phones). The templates page has its own cut, card.jpg beside hero.jpg. */ focus: string;
  kicker: string; headline: string; sub: string;
  fix: string; palette: AdvancedSpec["palette"]; fonts: AdvancedSpec["fonts"]; shape: AdvancedSpec["shape"]; hero: AdvancedSpec["hero"];
  parts: Record<string, string>; homeItems?: 3 | 4 | 6 | 8; tradeWord?: string; persona: string; knowledge: string;
  pages: (k: Kit) => [slug: string, label: string, blocks: CardBlock[]][];
};

/** The block builders of one site: ids in order, photos by their file name. */
function kit(key: string, folder: string) {
  let n = 0;
  const id = (demo = false) => `${key}-${++n}${demo ? "-demo" : ""}`;
  const pic = (slug: string) => `/art/tpl/${folder}/${slug}.jpg`;
  return {
    pic,
    about: (title: string, body: string, photo?: string): CardBlock => ({ id: id(), kind: "about", title, body, ...(photo ? { imageUrl: pic(photo) } : {}) }),
    points: (title: string, items: string[]): CardBlock => ({ id: id(), kind: "highlights", title, items }),
    steps: (title: string, items: [string, string][]): CardBlock => ({ id: id(), kind: "services", title, items: items.map(([name, desc], i) => ({ name: `${i + 1}. ${name}`, desc })) }),
    /** The same list without numbers: more things the business does. */
    plain: (title: string, items: [string, string][]): CardBlock => ({ id: id(), kind: "services", title, items: items.map(([name, desc]) => ({ name, desc })) }),
    items: (title: string, items: P[]): CardBlock => ({
      id: id(), kind: "product", title,
      items: items.map((p): ProductItem => ({
        name: p.name, ...(p.pic ? { images: [pic(p.pic)] } : {}), ...(p.price ? { price: p.price } : {}), ...(p.mrp ? { mrp: p.mrp } : {}), ...(p.badge ? { badge: p.badge } : {}),
        ...(p.category ? { category: p.category } : {}), desc: p.desc, features: p.features ?? [], specs: (p.specs ?? []).map(([label, value]) => ({ label, value })), ...(p.cta ? { ctaLabel: p.cta } : {}),
      })),
    }),
    gallery: (title: string, albums: Record<string, Shot[]>): CardBlock => ({
      id: id(), kind: "gallery", title, order: "old",
      images: Object.entries(albums).flatMap(([group, shots]) => shots.map(([slug, label]): GalleryImage => ({ url: pic(slug), color: "#94a3b8", label, group }))),
    }),
    /** Sample customers and their words: gone when an owner takes the template. */
    reviews: (title: string, items: [string, string][]): CardBlock => ({ id: id(), kind: "testimonials", title, items: items.map(([name, text]) => ({ name, text, rating: 5 })) }),
    faq: (title: string, items: [string, string][]): CardBlock => ({ id: id(), kind: "faq", title, items: items.map(([q, a]) => ({ q, a })) }),
    offer: (title: string, text: string): CardBlock => ({ id: id(), kind: "offer", title, text, code: "", expires: "" }),
    /** A price list: the owner's own figures are not these, so it goes with the samples. */
    prices: (title: string, columns: string[], rows: string[][], note?: string): CardBlock => ({ id: id(true), kind: "table", title, columns, rows, highlight: columns.length - 1, ...(note ? { note } : {}) }),
    table: (title: string, columns: string[], rows: string[][], note?: string): CardBlock => ({ id: id(), kind: "table", title, columns, rows, ...(note ? { note } : {}) }),
    /** People of the sample by name, or figures of its work: demo only. */
    people: (title: string, items: [string, string, string][]): CardBlock => ({ id: id(true), kind: "showcase", title, items: items.map(([slug, label, sub]) => ({ imageUrl: pic(slug), label, sub })) }),
    flow: (title: string, lede: string, items: [string, string][], demo = false): CardBlock => ({ id: id(demo), kind: "story", title, style: "flow", lede, items: items.map(([t, text]): StoryItem => ({ title: t, text })) }),
    hours: (rows: [string, string][]): CardBlock => ({ id: id(), kind: "hours", title: "Timings", rows: rows.map(([day, time]) => ({ day, time })) }),
    place: (title: string, address: string): CardBlock => ({ id: id(), kind: "location", title, address }),
    book: (title: string, note: string): CardBlock => ({ id: id(), kind: "appointment", title, url: "", note }),
    contact: (title: string, note: string): CardBlock => ({ id: id(), kind: "contact", title, note }),
    form: (title: string, fields: FormField[], button: string, note?: string): CardBlock => ({ id: id(), kind: "form", title, fields, button, ...(note ? { note } : {}) }),
  };
}
export type Kit = ReturnType<typeof kit>;
const f = (key: string, label: string, type: FormField["type"] = "text", required = false, options?: string[]): FormField => ({ key, label, type, ...(required ? { required } : {}), ...(options ? { options } : {}) });
export { f as formField };

/* ================= 1. dental clinic ================= */
const DENTAL: Site = {
  key: "dentist-smile-studio", folder: "dental", trade: "Dentist", plain: "Dental clinic", design: "Smile Studio", emoji: "🦷", group: "Health",
  description: "A complete dental clinic website: treatments with photos and fees, the doctor, the clinic, timings and online booking.",
  categoryKey: "dentist", category: "Dentist", city: "Jaipur",
  name: "Dr. Kavya Mehra", jobTitle: "BDS, MDS · Dental Surgeon", company: "Smile Studio Dental Care", lead: "business",
  tagline: "Gentle treatment, explained before it starts",
  about: "A bright, unhurried dental clinic for the whole family — from a child's first visit to root canals, braces and implants. The X-ray is shown to you on the screen, the cost is written down before we begin, and nothing starts until you say yes.",
  color: "#0f766e", look: "glass", cover: "hero", focus: "62% 30%", avatar: "doctor",
  kicker: "Dental clinic", headline: "Gentle care for every smile", sub: "Check-ups, root canal, braces and implants — with the cost told first.",
  fix: "clinic-care", palette: { key: "teal", tone: "light" }, fonts: { heading: "Newsreader", body: "DM Sans" }, shape: "soft", hero: "split-frame",
  parts: { hero: "cover", "care-treat": "cards" }, homeItems: 6,
  persona: "You are the front desk of a dental clinic. Be warm and calm, answer in the visitor's language, and offer a time to visit. Never diagnose or name a medicine: say the dentist will check and explain.",
  knowledge: "Treatments: check-up and cleaning, tooth-coloured fillings, root canal, caps and crowns, braces and clear aligners, implants, whitening, children's dentistry, wisdom tooth removal. The cost is told after the check-up and before any treatment. Sudden pain is seen the same day during clinic hours.",
  pages: (k) => [
    ["home", "Home", [
      k.about("A clinic where nobody is in a hurry", "Most people put off the dentist because they do not know what will happen, or what it will cost. Here both are told first. You sit beside the screen, see your own X-ray, and hear your choices in plain Hindi or English.\n\nEvery set of instruments is cleaned, sealed and autoclaved for one patient only. Needles and gloves are used once and thrown away. Children get a slow first visit with no drilling, so that they come back happily.", "doctor"),
      k.points("What you can count on", ["Cost written before treatment", "Fresh sealed instruments for each patient", "Same-day visit for tooth pain", "Digital X-ray beside the chair", "Painless injections with numbing gel", "UPI, cards and easy instalments"]),
      k.steps("How your visit goes", [
        ["Book a time", "Choose a day and an hour here or on WhatsApp. Reaching ten minutes early is enough."],
        ["Check-up and X-ray", "The dentist looks at every tooth and shows you the X-ray on the screen."],
        ["Your plan in writing", "What is needed now, what can wait, and what each step costs."],
        ["Treatment and follow-up", "We call the next day, and the follow-up visit is free."],
      ]),
      k.reviews("What patients say", [
        ["Neha Sharma", "I was scared of a root canal for two years. It was over in two visits and I felt nothing after the injection. The cost was exactly what they had written on day one."],
        ["Imran Qureshi", "My son used to cry at the word dentist. The doctor let him hold the mirror first and counted his teeth with him. He now asks when we are going again."],
        ["Sunita Verma", "Got two implants for my mother. They explained every step to her in Hindi, and the follow-up visits were on time each month."],
      ]),
      k.offer("First visit: check-up, X-ray and cleaning at ₹799", "One full mouth check, a digital X-ray where it is needed, and scaling with polishing. Book a time this month."),
      k.faq("Questions patients ask", [
        ["Does a root canal hurt?", "The tooth is made numb first, so you feel pressure and not pain. It may feel sore for a day or two after the injection wears off, and a simple medicine takes care of that."],
        ["How will I know the full cost?", "After the check-up you get a written plan with the price of each step. Nothing is added later without asking you."],
        ["How often should teeth be cleaned?", "Once every six months for most people. If you have bleeding gums, diabetes, or use tobacco, the dentist may ask you to come sooner."],
        ["At what age should a child first come?", "By the first birthday, or when the first teeth show. The early visits are only for looking and for getting comfortable."],
        ["I have sudden tooth pain. What do I do?", "Message or call us. We keep time open every day for pain, and you will be seen the same day during clinic hours."],
        ["Can I pay in instalments?", "Yes, for braces, implants and longer treatments. You pay a part at each visit."],
      ]),
    ]],
    ["treatments", "Treatments", [
      k.items("Treatments", [
        { name: "Check-up and Cleaning", pic: "checkup", price: "₹799", mrp: "₹1,200", badge: "Most booked", category: "Everyday care", desc: "A full look at teeth and gums, then scaling and polishing that takes off tartar and tea stains. One visit of about 40 minutes.", features: ["Every tooth and the gums checked", "Ultrasonic cleaning, no scraping", "Polishing that removes stains", "Brushing advice for your own teeth"], specs: [["Visits", "1"], ["Time", "About 40 minutes"], ["How often", "Every 6 months"]] },
        { name: "Root Canal Treatment", pic: "xray", price: "₹4,500", badge: "Saves the tooth", category: "Pain and repair", desc: "Saves a badly decayed tooth instead of pulling it out. Done under local anaesthesia, usually in one or two visits, then covered with a cap.", features: ["Tooth fully numb before we start", "X-ray before, during and after", "Soft, quick rotary instruments", "Cap advised within two weeks"], specs: [["Visits", "1 to 2"], ["Time", "45 to 60 minutes each"], ["Cap", "Separate, from ₹3,500"]] },
        { name: "Braces and Clear Aligners", pic: "braces", price: "₹25,000", category: "Smile care", desc: "Straightens crowded, crooked or gapped teeth for children and adults. Metal, tooth-coloured or clear aligners, with a visit every month.", features: ["Your new smile shown before you decide", "Metal, ceramic or clear choices", "Pay a part at each monthly visit", "Retainer included at the end"], specs: [["Treatment", "12 to 18 months"], ["Visits", "Once a month"], ["Best age", "From 11 years; adults too"]] },
        { name: "Dental Implants", pic: "implant", price: "₹22,000", category: "Missing teeth", desc: "A fixed new tooth on a small titanium root, for one missing tooth or many. It does not touch the teeth beside it.", features: ["Bone checked on a scan first", "Fixed tooth, nothing to take out", "Neighbouring teeth left alone", "Written warranty card"], specs: [["Visits", "3 to 4 over 3 months"], ["Price", "Per implant, cap extra"], ["Anaesthesia", "Local"]] },
        { name: "Teeth Whitening", pic: "whitening", price: "₹6,000", category: "Smile care", desc: "Takes teeth several shades lighter in one sitting, with the gums covered and safe. Good before a wedding or an interview.", features: ["Shade shown before and after", "Gums covered during treatment", "One sitting, about an hour", "Home care tips to keep it"], specs: [["Visits", "1"], ["Time", "60 minutes"], ["Lasts", "1 to 2 years with care"]] },
        { name: "Children's Dentistry", pic: "kids", price: "₹500", badge: "No-fear first visit", category: "Everyday care", desc: "A slow, friendly first visit, then fluoride, sealants and small fillings when they are needed. Parents stay in the room.", features: ["Parent beside the chair", "Fluoride to stop cavities", "Sealants on new back teeth", "A small gift for being brave"], specs: [["Age", "1 to 14 years"], ["Time", "20 to 30 minutes"]] },
        { name: "Tooth-Coloured Fillings", pic: "smile", price: "₹1,200", category: "Pain and repair", desc: "A cavity or a chipped corner filled in the exact shade of your tooth and finished in one visit.", features: ["Matched to your tooth's shade", "Done in one visit", "Eat normally after an hour"], specs: [["Visits", "1"], ["Time", "30 to 45 minutes"], ["Price", "Per tooth"]] },
        { name: "Crowns, Bridges and Dentures", pic: "couple", price: "₹3,500", category: "Missing teeth", desc: "Caps for weak teeth, bridges for a gap, and light, well-fitting dentures for parents and grandparents.", features: ["Zirconia, ceramic or metal choices", "Trial fitting before the final one", "Free adjustment for 30 days"], specs: [["Visits", "2 to 3"], ["Price", "Per unit, from"]] },
      ]),
      k.prices("Fees at a glance", ["Treatment", "Visits", "Fee"], [
        ["Consultation", "1", "₹300"], ["Cleaning and polishing", "1", "₹799"], ["Tooth-coloured filling", "1", "from ₹1,200"], ["Root canal", "1 to 2", "from ₹4,500"],
        ["Zirconia crown", "2", "from ₹8,000"], ["Tooth removal", "1", "from ₹800"], ["Wisdom tooth surgery", "1", "from ₹4,000"], ["Braces, full treatment", "Monthly", "from ₹25,000"], ["Implant", "3 to 4", "from ₹22,000"],
      ], "The exact fee is told after the check-up, before anything starts."),
    ]],
    ["about", "About us", [
      k.about("Meet the clinic", "The clinic began in 2014 with one chair and one rule: explain first, treat after. Today there are three chairs, a digital X-ray room and a separate sterilisation room, and the rule has not changed.\n\nThe dentist is a post-graduate in root canal treatment and tooth-coloured restoration, and visiting specialists come each week for braces and implants. Your whole family's records stay in one file, so nobody has to tell the same story twice.\n\nWe would rather save a tooth than remove it, and rather tell you that nothing is needed than sell you something.", "couple"),
      k.points("How we keep you safe", ["Instruments sealed and opened before you", "Separate sterilisation room", "Single-use needles, gloves and cups", "Chair wiped down after each patient", "Filtered water in every unit", "Medical history asked at each visit"]),
    ]],
    ["gallery", "Gallery", [
      k.gallery("Inside the clinic", {
        "The clinic": [["reception", "Reception"], ["waiting", "A quiet place to wait"], ["sterile", "Sterilisation room"], ["instruments", "Sealed instruments"]],
        "At work": [["checkup", "A careful check-up"], ["xray", "Your X-ray, explained"], ["kids", "A child's first visit"], ["implant", "Showing how an implant works"]],
        "Happy smiles": [["smile", "Confident again"], ["whitening", "After whitening"], ["braces", "Braces in progress"], ["couple", "Eating what they like"]],
      }),
    ]],
    ["visit", "Book a visit", [
      k.book("Book your visit", "Choose a day and a time. We confirm on WhatsApp."),
      k.hours([["Mon – Sat", "10:00 AM – 2:00 PM, 5:00 PM – 8:30 PM"], ["Sunday", "10:00 AM – 1:00 PM"]]),
      k.place("Find us", "First floor, Rose Plaza, Station Road (lift and parking available)"),
      k.contact("Talk to us", "In pain? Call us — we keep time open every day."),
    ]],
  ],
};

/* ================= 2. physician ================= */
const PHYSICIAN: Site = {
  key: "doctor-family-clinic", folder: "physician", trade: "Doctor / clinic", plain: "Physician", design: "Family Physician", emoji: "🩺", group: "Health",
  description: "A complete physician's website: consultations with fees, health plans, home visits, OPD timings and online booking.",
  categoryKey: "doctor", category: "Doctor", city: "Lucknow",
  name: "Dr. Raghav Sethi", jobTitle: "MBBS, MD (Medicine) · General Physician", company: "Arogya Family Clinic", lead: "business",
  tagline: "One doctor who knows your family's history",
  about: "A family clinic where grandparents, parents and children are seen by the same doctor. Time is given to listen, the problem is explained in plain words, and only the medicine and tests that are needed are written.",
  color: "#1d4ed8", look: "classic", cover: "hero", focus: "50% 22%", avatar: "hero",
  kicker: "General physician", headline: "A doctor who listens first", sub: "Fever to diabetes, children to seniors — unhurried care for the whole family.",
  fix: "clinic-care", palette: { key: "ocean", tone: "light" }, fonts: { heading: "Newsreader", body: "DM Sans" }, shape: "soft", hero: "split-frame",
  parts: { hero: "arch", "care-treat": "rows" }, homeItems: 6,
  persona: "You are the front desk of a family physician. Be kind and brief, answer in the visitor's language, and offer a time to visit. Never diagnose, never suggest a medicine or a dose; for chest pain, trouble breathing, heavy bleeding or fainting tell them to go to the nearest emergency at once.",
  knowledge: "General consultation, children, diabetes, blood pressure and thyroid follow-up, ECG and blood sugar in the clinic, vaccination, full body check-up, home visits for seniors, video consultation. Follow-up within 7 days is free. Bring old reports and the names of current medicines.",
  pages: (k) => [
    ["home", "Home", [
      k.about("The same doctor, every time", "Good medicine starts with a patient who has been heard. Each visit is given time: your history, a proper examination, and then a plan you can repeat back at home.\n\nYour file stays with us, so the next visit begins where the last one ended. When a problem needs a specialist or a hospital, you are told so clearly, with a letter and the right name.", "bp"),
      k.points("Good to know", ["Free follow-up within 7 days", "ECG and sugar test in the clinic", "Prescription explained line by line", "Reports read on WhatsApp", "Home visits for seniors", "Separate waiting corner for children"]),
      k.steps("How a visit works", [
        ["Book a time", "Pick an hour here or send a WhatsApp message. Walk-in patients are seen too."],
        ["Bring your papers", "Old reports and the names of the medicines you take now."],
        ["Talk and examination", "Fifteen to twenty minutes with the doctor, not with a form."],
        ["Plan and follow-up", "What to take, what to watch for, and when to come back."],
      ]),
      k.reviews("Families who come here", [
        ["Alka Mishra", "My father's sugar was never in control. In three months of regular visits and a diet he could actually follow, his reports are steady. He trusts the doctor completely."],
        ["Rohit Saxena", "No long list of tests. He examined our daughter, told us it was viral, what to watch for at night, and to message if the fever crossed the number he wrote."],
        ["Farah Khan", "The home visits for my mother have been a blessing. The nurse comes for the ECG, the doctor explains everything, and we get the report the same evening."],
      ]),
      k.offer("Full body check-up at ₹1,499", "Blood, sugar, liver, kidney, thyroid and cholesterol tests, an ECG, and a sitting with the doctor to read the reports together."),
      k.faq("Before you come", [
        ["Do I need an appointment?", "It saves you waiting, but walk-in patients are seen in every session. High fever, breathlessness and small children are seen first."],
        ["What should I bring?", "Old reports, prescriptions, and the strips of any medicine you take now. For a blood test in the morning, come without breakfast; water is fine."],
        ["Is the follow-up really free?", "Yes, once within seven days for the same problem."],
        ["Can the doctor see my reports online?", "Send a clear photo on WhatsApp. Simple reports are answered the same evening; if a talk is needed, a video consultation is offered."],
        ["Do you visit patients at home?", "Yes, for seniors and patients who cannot travel, within the city. Please call before noon."],
        ["What if it is an emergency?", "For chest pain, trouble breathing, heavy bleeding or fainting, please go straight to the nearest hospital emergency. Do not wait for an appointment."],
      ]),
    ]],
    ["services", "Consultations", [
      k.items("Consultations and care", [
        { name: "General Consultation", pic: "prescription", price: "₹400", badge: "Most booked", category: "Consultation", desc: "Fever, cough, stomach trouble, body pain, weakness, or anything new. Fifteen to twenty minutes with the doctor.", features: ["Full examination with blood pressure", "Prescription explained in plain words", "Free follow-up within 7 days"], specs: [["Time", "15 to 20 minutes"], ["Walk-in", "Yes"], ["Follow-up", "Free, 7 days"]] },
        { name: "Diabetes Care", pic: "sugar", price: "₹600", category: "Long-term care", desc: "Sugar test in the clinic, medicines set right, and a diet that fits an Indian kitchen.", features: ["Sugar checked during the visit", "Feet and eyes reviewed each year", "A meal plan you can follow"], specs: [["Visits", "Every 1 to 3 months"], ["Test", "Sugar in the clinic"]] },
        { name: "Blood Pressure and Heart Check", pic: "ecg", price: "₹700", category: "Long-term care", desc: "Blood pressure, a 12-lead ECG and a clear answer about your heart risk, in one visit.", features: ["ECG report in 10 minutes", "Risk explained with your numbers", "Medicines adjusted, not only added"], specs: [["Time", "30 minutes"], ["Includes", "ECG and consultation"]] },
        { name: "Child Consultation", pic: "child", price: "₹400", category: "Consultation", desc: "Fever, cough, tummy ache, growth and feeding worries. Weight and height are recorded each time.", features: ["Dose written by your child's weight", "Growth chart kept up to date", "Signs to watch for at night, in writing"], specs: [["Age", "6 months to 14 years"], ["Bring", "Vaccination card"]] },
        { name: "Vaccination", pic: "vaccine", price: "₹300", category: "Prevention", desc: "Flu, typhoid, hepatitis, tetanus and travel vaccines for adults and children, stored in a monitored fridge.", features: ["Expiry shown before the injection", "Card filled and dated", "Reminder for the next dose"], specs: [["Price", "Vaccine cost extra"], ["Time", "15 minutes"]] },
        { name: "Full Body Check-up", pic: "report", price: "₹1,499", mrp: "₹2,400", badge: "Once a year", category: "Prevention", desc: "Blood, sugar, liver, kidney, thyroid and cholesterol, an ECG, and a sitting to read the reports together.", features: ["Sample taken in the clinic", "Reports the next evening", "Doctor explains each number"], specs: [["Fasting", "10 hours"], ["Reports", "Next evening"]] },
        { name: "Home Visit for Seniors", pic: "homevisit", price: "₹1,000", category: "At home", desc: "The doctor comes home for parents who cannot travel, with an ECG and blood sample if needed.", features: ["Within the city", "ECG and samples at home", "Family updated on WhatsApp"], specs: [["Call before", "12 noon"], ["Time", "30 to 40 minutes"]] },
        { name: "Diet and Weight Plan", pic: "diet", price: "₹800", category: "Prevention", desc: "A plan made from what your family already cooks, for weight, sugar, cholesterol or thyroid.", features: ["No costly powders or packets", "Weekly check on WhatsApp", "Reviewed after 4 weeks"], specs: [["Plan", "4 weeks"], ["Review", "Included"]] },
      ]),
      k.table("Which day is best", ["Session", "Good for", "Please come"], [["Morning", "Blood tests, seniors, ECG", "Without breakfast for tests"], ["Evening", "Fever, children, office-goers", "With the child's card"], ["Sunday", "Full body check-ups", "By appointment only"]]),
    ]],
    ["about", "The doctor", [
      k.about("About the doctor", "The doctor completed MBBS and an MD in general medicine, and worked in a busy government hospital before opening this clinic in 2009. Fever wards, night emergencies and long queues taught one lesson: most people get better faster when somebody explains what is happening.\n\nHis areas of work are diabetes, blood pressure, thyroid, infections and the care of older people. He speaks Hindi, English and Punjabi.\n\nHe does not take payment for sending patients to a laboratory, a chemist or a hospital. The advice you get is only for you.", "family"),
      k.points("The way we work", ["Listen first, examine next", "Fewest medicines that will do", "Tests only when they change the plan", "Generic names written on request", "Referred to a specialist in time"]),
    ]],
    ["gallery", "Clinic", [
      k.gallery("A look at the clinic", {
        "The clinic": [["reception", "Front desk"], ["waiting", "Waiting area"], ["family", "Families we know by name"]],
        "Care": [["bp", "Blood pressure check"], ["child", "Little patients"], ["ecg", "ECG in the clinic"], ["vaccine", "Vaccination corner"], ["report", "Reading reports together"], ["homevisit", "At home with seniors"]],
      }),
    ]],
    ["visit", "Book a visit", [
      k.book("Book an appointment", "Choose a day and a time. We confirm on WhatsApp."),
      k.hours([["Mon – Sat", "9:30 AM – 1:30 PM, 5:30 PM – 9:00 PM"], ["Sunday", "10:00 AM – 12:30 PM (by appointment)"]]),
      k.place("Clinic address", "Shop 4, Hospital Road, opposite the City Park gate (ground floor, wheelchair ramp)"),
      k.contact("Call the front desk", "For chest pain or trouble breathing, please go to the nearest emergency at once."),
    ]],
  ],
};

/* ================= 3. political leader ================= */
const LEADER: Site = {
  key: "political-jan-sevak", folder: "leader", trade: "Politics / leader / karyakarta", plain: "Politician", design: "Jan Sevak", emoji: "🏛️", group: "Community",
  description: "A complete website for a public representative: work on the ground, public hearing days, photo albums and a request form.",
  categoryKey: "political", category: "Political leader", city: "Ramgarh",
  name: "Mohan Dev Arya", jobTitle: "Public Representative, Ramgarh", company: "Jan Seva Karyalay", lead: "person",
  tagline: "Your work is my work",
  about: "A public worker's own website: what is being done in the area, when the office is open, and how anyone can send a request and follow it up.",
  color: "#13295e", look: "corporate", cover: "hero", focus: "12% 30%", avatar: "portrait",
  kicker: "Public representative", headline: "Your work is my work", sub: "Roads, water, schools and health — tell the office, and follow it till it is done.",
  fix: "leader-profile", palette: { key: "midnight", tone: "light" }, fonts: { heading: "Bricolage Grotesque", body: "DM Sans" }, shape: "sharp", hero: "split-frame",
  parts: { hero: "plate", "profile-work": "record", tone: "blue" }, homeItems: 6,
  persona: "You are the office of a public representative. Be respectful, answer in the visitor's language, take the name, ward or village, phone number and the matter, and say the office will reply. Never promise a result, never speak against any person, party, religion or community.",
  knowledge: "The office takes requests about roads, drinking water, electricity, schools, health, pensions, ration cards and certificates. Public hearing on Tuesday and Saturday mornings. A request needs the name, ward or village, mobile number and a photo or paper if there is one. Every request gets a number.",
  pages: (k) => [
    ["home", "Home", [
      k.about("A word from me", "I was born in this area and went to the same government school your children go to. Public life for me did not begin with an election; it began with a broken hand pump and forty families who walked two kilometres for water.\n\nThis website is for the same reason our office door stays open. Tell us what is wrong in your lane, and see for yourself what has been done about it.", "meeting"),
      k.points("What I promise", ["Every request gets a number", "A reply within seven days", "Public hearing twice a week", "Works shown with photos", "No middleman, no payment", "Same hearing for everyone"]),
      k.steps("How your request moves", [
        ["Send it", "On WhatsApp, on this page or at the office. Write your name, ward and the matter; add a photo."],
        ["Get a number", "The office writes it down the same day and sends you the number."],
        ["It goes to the department", "We write to the right officer and keep asking until there is an answer."],
        ["You hear back", "Within seven days you are told what was done, or what is still stuck and why."],
      ]),
      k.reviews("From the area", [
        ["Kamla Devi, Ward 7", "Our lane had no street light for a year. We sent a photo on WhatsApp and somebody from the office came to see it on the third day. Now there are four lights."],
        ["Ramesh Yadav, farmer", "He sat with us under the tree and heard the canal problem till the end. The water turn was fixed for our side before sowing."],
        ["Shabana, teacher", "The school got a boundary wall and two new toilets. Girls' attendance is better, and the office still asks us what is needed next."],
      ]),
      k.faq("How the office works", [
        ["How do I meet you?", "Come on a public hearing day, Tuesday or Saturday, between 9 and 12 in the morning. No appointment and no recommendation is needed."],
        ["What papers should I bring?", "A copy of your ID, any old application you have made, and photos if it is about a road, water or light."],
        ["Do I have to pay for anything?", "No. The office never takes money for any request. If somebody asks you for it, please call us."],
        ["I live outside. Can I still send a request?", "Yes. Send it on WhatsApp with the ward or village it is about. The answer comes to your phone."],
        ["How can I volunteer?", "Write to us with your name and the time you can give. We need people for health camps, tree planting and helping elders with forms."],
      ]),
    ]],
    ["work", "Work", [
      k.items("Work on the ground", [
        { name: "Village roads and street lights", pic: "road", category: "Infrastructure", desc: "Broken lanes, drains and dark corners are listed ward by ward, and repaired in that order.", features: ["Ward-wise list open to everyone", "Photo before and after each work", "Drains made along with the road", "Lights reported on WhatsApp"], specs: [["Report", "Photo and location"], ["Reply", "Within 7 days"]], cta: "Report a road" },
        { name: "Clean drinking water", pic: "water", category: "Infrastructure", desc: "Hand pumps, pipelines and tanks for the lanes that still carry water from far away.", features: ["Hand pumps repaired within days", "New connections for left-out homes", "Water tested before summer"], specs: [["Report", "Name, lane, phone"]], cta: "Report a water problem" },
        { name: "Better government schools", pic: "school", category: "Education", desc: "Classrooms, toilets, boundary walls and libraries, decided together with teachers and parents.", features: ["Toilets for girls first", "Library corner and drinking water", "Meeting with parents every term"], specs: [["Meeting", "Once every term"]] },
        { name: "Health camps", pic: "health", category: "Health and nature", desc: "Free check-ups close to home for blood pressure, sugar, eyes and women's health.", features: ["Doctors come to the village", "Eye tests and spectacles for elders", "Help with hospital papers"], specs: [["Camps", "Every month"], ["Cost", "Free"]] },
        { name: "Support for farmers", pic: "farmers", category: "Livelihood", desc: "Canal turns, crop loss papers and mandi problems taken up before the season, not after it.", features: ["Crop loss papers filled at the office", "Canal timing shared on WhatsApp", "Mandi problems heard on the spot"], specs: [["Bring", "Land paper and bank book"]] },
        { name: "Women's groups", pic: "women", category: "Livelihood", desc: "Savings groups, stitching and food work, with help to open accounts and sell at fairs.", features: ["Bank accounts opened together", "Stitching and food training", "Stalls at local fairs"], specs: [["Join", "Groups of 10 to 15"]] },
        { name: "Ration, pension and cards", pic: "ration", category: "Livelihood", desc: "Old-age and widow pensions, ration cards and certificates: the office helps you fill and follow the form.", features: ["Forms filled free of cost", "Status checked for you", "Home visit for the very old"], specs: [["Bring", "ID, bank book, photo"]], cta: "Ask for help with a form" },
        { name: "Sports for young people", pic: "sports", category: "Education", desc: "Grounds levelled, kits given, and a tournament for boys and girls each winter.", features: ["Separate matches for girls", "Kits for village teams", "Coaches on weekends"], specs: [["Tournament", "Every winter"]] },
        { name: "Green lanes", pic: "trees", category: "Health and nature", desc: "Every sapling is given to a family or a school that will look after it, and counted a year later.", features: ["Saplings with tree guards", "One family, one tree", "Counted again after a year"], specs: [["Season", "July and August"]] },
      ]),
    ]],
    ["about", "About me", [
      k.about("My journey", "My father ran a small shop and my mother taught the lane's children in our courtyard. I studied in the government school here, then took a degree in arts, and came back to work with farmers on canal water.\n\nWhat I learnt in those years is simple. Most problems are not large; they are only not written down, not sent to the right person, and not asked about again. That is what this office does every day.\n\nI am answerable to you. If a work has been promised and not done, ask me at the hearing in front of everyone.", "office"),
      k.flow("Years of public work", "Step by step, always from the same area.", [
        ["Water committee", "Forty families came together for a new hand pump and learnt how a request is followed up."],
        ["Village council", "Roads and the school wall were taken up first, with the accounts read out in the open meeting."],
        ["Block level", "Health camps and the pension desk were started for the villages around."],
        ["Today", "One office, two hearing days, and one list of requests that anyone can ask to see."],
      ], true),
    ]],
    ["gallery", "Photos", [
      k.gallery("Among the people", {
        "Public meetings": [["meeting", "Listening and answering"], ["office", "Public hearing at the office"], ["elders", "With the elders of the village"]],
        "Development work": [["road", "Checking the new road"], ["water", "Water reaches the lane"], ["school", "A morning at the school"]],
        "Programmes": [["health", "Free health camp"], ["women", "Women's group meeting"], ["sports", "Girls' tournament"], ["trees", "Planting day"], ["farmers", "In the fields"], ["ration", "Help desk day"]],
      }),
    ]],
    ["contact", "Contact", [
      k.form("Send your request", [
        f("name", "Your name", "text", true), f("phone", "Mobile number", "phone", true), f("ward", "Ward or village", "text", true),
        f("matter", "What is it about", "select", false, ["Road or street light", "Water", "Electricity", "School", "Health", "Pension or ration card", "Something else"]),
        f("details", "Write it in a few lines", "textarea"),
      ], "Send to the office", "You get a request number on WhatsApp. The office never takes money for any request."),
      k.hours([["Tuesday, Saturday", "9:00 AM – 12:00 PM (public hearing)"], ["Mon – Sat", "10:00 AM – 5:00 PM (office)"], ["Sunday", "Closed"]]),
      k.place("The office", "Jan Seva Karyalay, near the Panchayat Bhawan, Main Chowk"),
    ]],
  ],
};

/* ================= 4. astrologer ================= */
const ASTRO: Site = {
  key: "astro-tara-jyotish", folder: "jyotish", trade: "Astrology / vastu / pandit", plain: "Astrologer", design: "Night Sky", emoji: "🪔", group: "Services",
  description: "A complete astrologer's website in night blue and gold: consultations with fees, vastu, puja, and online booking.",
  categoryKey: "astro", category: "Astrologer", city: "Ujjain",
  name: "Pt. Omkar Dutt Shastri", jobTitle: "Vedic Astrologer · Vastu and Muhurat", company: "Tara Jyotish Kendra", lead: "business",
  tagline: "Honest guidance, written down for you",
  about: "Kundli, match-making, vastu and muhurat, explained calmly from your exact birth time. No fear is created and nothing is sold to you; what the chart shows is told and written down.",
  color: "#23265c", look: "royal", cover: "hero", focus: "70% 30%", avatar: "portrait",
  kicker: "Vedic astrologer", headline: "Clear guidance from your stars", sub: "Kundli, match-making, vastu and muhurat — in person, on phone or on video.",
  fix: "clinic-care", palette: { key: "gold", tone: "dark" }, fonts: { heading: "Fraunces", body: "DM Sans" }, shape: "soft", hero: "split-frame",
  parts: { hero: "cover", "care-treat": "cards", tone: "night" }, homeItems: 6,
  persona: "You are the front desk of a Vedic astrologer. Be polite and calm, answer in the visitor's language, ask for the date, time and place of birth, and offer a time to talk. Never predict death, illness or disaster, never frighten anyone, and never promise a result.",
  knowledge: "Consultations: full kundli reading, match-making, career and business, vastu visit, gemstone advice, muhurat, puja and havan at home. In person, on phone or on video. The date, exact time and place of birth are needed. A written note is sent after each reading. Birth details are kept private.",
  pages: (k) => [
    ["home", "Home", [
      k.about("Guidance without fear", "People come with a worry about a marriage, a job, a child's studies or a new house. The chart is read slowly, and you are told what it shows, what it does not show, and what is in your own hands.\n\nNo one is frightened here into buying a stone or a puja. If a remedy is suggested, it is a simple one: a mantra, a day of fasting, a small act of giving. The rest is your own effort.", "portrait"),
      k.points("How we work", ["Written note after every reading", "Birth details kept private", "Hindi, English and Sanskrit", "Phone and video consultations", "No pressure to buy stones", "Reports on WhatsApp the same day"]),
      k.steps("How a consultation works", [
        ["Send your birth details", "Date, exact time and place of birth, on WhatsApp or while booking."],
        ["The chart is made first", "So that the whole sitting goes to your questions and not to the calculation."],
        ["We talk", "In person, on phone or on video. Ask everything that is on your mind."],
        ["You get it in writing", "A short note with what was said, good dates, and simple remedies if any."],
      ]),
      k.reviews("People who came", [
        ["Pooja Nair", "I expected to be scared into a costly puja. Instead he told me plainly that the delay was ordinary, gave me two good months for the move, and sent it in writing."],
        ["Vivek Agarwal", "He came for the vastu of our shop and suggested only three changes, none of them breaking a wall. We felt respected, not sold to."],
        ["Anjali and Karan", "Both families heard the match-making together. He explained every point, including the ones that did not match, and what they really mean."],
      ]),
      k.offer("First phone consultation at ₹501", "Thirty minutes for one question that matters to you. The chart is made before the call, and a short note follows."),
      k.faq("Questions people ask", [
        ["I do not know my exact birth time. Can you still help?", "Yes. A question chart can be made for the moment you ask, and an approximate time can often be corrected from two or three events of your life."],
        ["What do you need from me?", "Date, time and place of birth. For match-making, the details of both people. For vastu, a floor plan and the direction the main door faces."],
        ["Will I be told to buy a gemstone?", "Only if the chart truly calls for it, and you may buy it anywhere you like. Most people do not need one."],
        ["Is my information private?", "Yes. Your birth details and what we talk about are not shared with anyone, not even with family, unless you ask."],
        ["Can a reading change what will happen?", "It is guidance, not a guarantee. It helps you choose timing and prepare; the work remains yours. For health, law and money matters please also see the right expert."],
      ]),
    ]],
    ["services", "Consultations", [
      k.items("Consultations", [
        { name: "Full Kundli Reading", pic: "kundli", price: "₹1,100", mrp: "₹1,500", badge: "Most booked", category: "Kundli", desc: "Your birth chart, present period and the next three years, explained for work, marriage, health and money.", features: ["Printed or PDF kundli", "Present dasha explained simply", "Good and slow periods marked", "Written note of what was said"], specs: [["Time", "45 minutes"], ["Needed", "Date, time, place of birth"], ["Mode", "In person, phone or video"]] },
        { name: "Match-Making for Marriage", pic: "couple", price: "₹1,500", category: "Kundli", desc: "Both charts are read together, not only the score out of 36: nature, family, health and timing.", features: ["Both families may join", "Mangal dosha explained honestly", "Report for both sides", "Good months for the wedding"], specs: [["Time", "60 minutes"], ["Needed", "Birth details of both"]] },
        { name: "Career and Business", pic: "study", price: "₹1,100", category: "Guidance", desc: "Job or business, a change or a wait, a partner or alone: what your chart supports, and when.", features: ["Suitable lines of work", "Good time to change or start", "Partnership compared"], specs: [["Time", "45 minutes"], ["Mode", "In person, phone or video"]] },
        { name: "Vastu Visit", pic: "vastu", price: "₹5,100", category: "Vastu", desc: "Home, shop or office seen with a compass and the plan. Small changes first; breaking walls is the last thing suggested.", features: ["Every room checked", "Changes marked on your plan", "Most changes cost little"], specs: [["Time", "2 hours"], ["Area", "Within 30 km; plan review online"]] },
        { name: "Phone or Video Talk", pic: "online", price: "₹501", badge: "From anywhere", category: "Guidance", desc: "Thirty minutes for one clear question, from any city or country. The chart is ready before the call.", features: ["Chart made in advance", "Evening and Sunday times", "Short note after the call"], specs: [["Time", "30 minutes"], ["On", "WhatsApp or phone"]] },
        { name: "Puja and Havan at Home", pic: "havan", price: "₹3,100", category: "Puja", desc: "Griha pravesh, satyanarayan katha, navgrah shanti and naamkaran, done by the book with each step explained.", features: ["List of items sent in advance", "Meaning of each mantra told", "Family takes part in every step"], specs: [["Time", "2 to 3 hours"], ["Samagri", "By us or by you"]] },
        { name: "Muhurat for a New Beginning", pic: "griha", price: "₹501", category: "Puja", desc: "The right day and hour for a wedding, a new house, a shop opening, a vehicle or a naming ceremony.", features: ["Three dates to choose from", "Exact time with the panchang", "Sent on WhatsApp the same day"], specs: [["Reply", "Same day"]] },
        { name: "Gemstone Advice", pic: "gems", price: "₹751", category: "Guidance", desc: "Whether you need a stone at all, which one, what weight, and how to check that it is real.", features: ["Told honestly when none is needed", "Weight, metal and finger written", "Buy it from anyone you trust"], specs: [["Time", "20 minutes"]] },
      ]),
    ]],
    ["about", "About", [
      k.about("A family of three generations", "The work began in 1962 with my grandfather's almanacs and a small room beside the temple. I learnt from him and from my father, and later took the Jyotish Acharya degree with a study of vastu.\n\nFor more than twenty years I have read charts for families, students, shop owners and people settled abroad. Some come once with one question; some have been coming since their own naming ceremony.\n\nI follow the calculations of the traditional texts and check them with present-day software, so that the planets are right and the words are simple.", "study"),
      k.points("What you will never hear", ["Dates of death or illness", "Threats about a curse", "Promises of sure success", "A bill you did not agree to"]),
    ]],
    ["gallery", "Gallery", [
      k.gallery("At the kendra", {
        "Consultations": [["couple", "Match-making with the family"], ["palm", "Reading the palm"], ["online", "Talking to a family abroad"], ["study", "Among the old texts"]],
        "Puja and vastu": [["havan", "Havan at a home"], ["griha", "Griha pravesh"], ["vastu", "Vastu on the plan"]],
        "Tools of the work": [["kundli", "A hand-drawn chart"], ["gems", "The nine stones"], ["rudraksha", "Rudraksha"], ["ring", "Set in the right metal"], ["stars", "The night sky"]],
      }),
    ]],
    ["visit", "Book a time", [
      k.book("Book your consultation", "Choose a day and a time, and keep your birth details ready."),
      k.hours([["Mon – Sat", "10:00 AM – 1:00 PM, 4:00 PM – 8:00 PM"], ["Sunday", "10:00 AM – 1:00 PM (phone and video)"]]),
      k.place("The kendra", "Tara Jyotish Kendra, Temple Road, near the old clock tower"),
      k.contact("Send your question", "Please share your date, time and place of birth on WhatsApp."),
    ]],
  ],
};

/* ================= 5. religious leader ================= */
const GURU: Site = {
  key: "guru-prem-dham", folder: "ashram", trade: "Kathavachak / spiritual guru", plain: "Religious leader", design: "Prem Dham", emoji: "🕉️", group: "Personal",
  description: "A complete website for a saint, a guru or an ashram: satsang, daily programme, seva, yatra, photo albums and how to come.",
  categoryKey: "guru", category: "Religious leader", city: "Haridwar",
  name: "Swami Nirmalprem Ji", jobTitle: "Spiritual teacher", company: "Prem Dham Ashram", lead: "business",
  tagline: "Seva, satsang and a quiet mind",
  about: "An ashram open to everyone. Come for an hour of satsang, a day of seva or a week of stillness; there is a place in the hall, a plate in the kitchen and no question about who you are.",
  color: "#7a1a2b", look: "earthy", cover: "hero", focus: "66% 30%", avatar: "portrait",
  tradeWord: "Spiritual", kicker: "Ashram and satsang", headline: "Seva, satsang, a quiet mind", sub: "Come as you are. There is a place in the hall and a plate in the kitchen.",
  fix: "leader-profile", palette: { key: "crimson", tone: "light" }, fonts: { heading: "Fraunces", body: "DM Sans" }, shape: "soft", hero: "split-frame",
  parts: { hero: "cover", "profile-work": "record", tone: "maroon" }, homeItems: 6,
  persona: "You are the seva desk of an ashram. Greet with folded hands in words, answer in the visitor's language, and tell people the timings, how to come and how to take part. Speak well of every faith, never argue about religion, never promise a miracle or a cure, and never ask for money.",
  knowledge: "Morning meditation, evening aarti and satsang, Sunday katha, free kitchen, gaushala, children's class, yearly yatra, festivals. Everyone is welcome. Stay is simple, with prior booking. Entry and food are free; seva is by choice.",
  pages: (k) => [
    ["home", "Home", [
      k.about("The door is open", "Nobody here is asked for a name, a caste or an offering. Some come to sing, some to serve food, and some only to sit by the river for an hour. All three are worship.\n\nSwami ji says it in one line: keep the hands in seva, the tongue in truth and the mind in the present. The rest arrives by itself.", "blessing"),
      k.points("Before you come", ["Everyone is welcome", "Entry and food are free", "Simple, modest clothes", "Phones silent in the hall", "Rooms by prior booking", "Wheelchairs at the gate"]),
      k.steps("Your first visit", [
        ["Come a little early", "Leave your footwear at the counter. A sevak at the gate will show you around."],
        ["Sit for satsang", "Take any place in the hall. Chairs are kept for elders on the left."],
        ["Have prasad", "The kitchen serves everyone together, sitting in one line."],
        ["Ask your question", "Swami ji meets visitors after the evening satsang."],
      ]),
      k.reviews("From those who came", [
        ["Savita Rawat", "I came for one evening after my husband passed away and stayed three days. Nobody gave me advice. They gave me work in the kitchen, and that healed me."],
        ["Deepak Tiwari", "Our whole family serves in the kitchen on the first Sunday of the month. My sons, who never wash a plate at home, ask for this day."],
        ["Maria D'Souza", "I follow another faith and was nervous to come. I was given a place in the front row and a cup of tea. I go back every year."],
      ]),
      k.faq("Common questions", [
        ["Is there any fee?", "No. Entry, satsang and food are free. If you wish to give, there is a box at the office and a receipt for every rupee."],
        ["Can I stay at the ashram?", "Yes, up to seven days in simple rooms, if you book beforehand. Guests join the morning and evening programme."],
        ["Can I meet Swami ji?", "He meets visitors every evening after satsang. No appointment is needed. On katha days it may take longer."],
        ["Can I bring children?", "Please do. There is a children's class on Saturday and Sunday mornings with stories, songs and yoga."],
        ["How can I do seva?", "In the kitchen, the gaushala, the garden or the health camp. Tell the seva desk how many hours you have."],
      ]),
    ]],
    ["seva", "Seva and satsang", [
      k.items("Seva and satsang", [
        { name: "Daily satsang and katha", pic: "granth", category: "Satsang", desc: "One hour each evening on the Gita, the Ramayana and the lives of the saints, in simple words.", features: ["Everyone may ask a question", "Sunday katha from 10 in the morning", "Recordings on WhatsApp"], specs: [["Every day", "6:30 PM"], ["Sunday", "10:00 AM"]], cta: "Ask about satsang" },
        { name: "Bhajan and kirtan", pic: "bhajan", category: "Satsang", desc: "Harmonium, dholak and all of us together. You need not know how to sing.", features: ["Bhajan sheet in large letters", "Learn the harmonium on weekends", "Full-night kirtan on Ekadashi"], specs: [["Every day", "7:30 PM"]], cta: "Ask about bhajan" },
        { name: "Annaseva, the free kitchen", pic: "annaseva", category: "Seva", desc: "Fresh, simple food for every visitor, twice a day, cooked and served by volunteers.", features: ["Dal, sabzi, roti and rice", "Come to serve for even one hour", "Food packets to the hospital"], specs: [["Lunch", "12:00 PM"], ["Dinner", "8:00 PM"]], cta: "Join the kitchen" },
        { name: "Gau seva", pic: "gau", category: "Seva", desc: "Old and injured cows are cared for at the gaushala. Children love the morning feeding.", features: ["Feed them with your own hands", "A vet comes every week", "Clean sheds, open field"], specs: [["Feeding", "7:00 AM and 5:00 PM"]], cta: "Ask about gau seva" },
        { name: "Meditation and yoga", pic: "meditation", category: "Practice", desc: "Forty quiet minutes in the garden at sunrise. Beginners sit beside a guide.", features: ["Chairs for those who need them", "Breathing taught step by step", "Weekend silence retreat"], specs: [["Every day", "5:30 AM"]], cta: "Join the morning class" },
        { name: "Children's sanskar class", pic: "children", category: "Practice", desc: "Stories, shlokas, drawing and games that teach kindness without a lecture.", features: ["Age 5 to 14", "Small gifts on birthdays", "Yearly play at Janmashtami"], specs: [["Saturday, Sunday", "9:00 AM"]], cta: "Enrol a child" },
        { name: "Yearly yatra", pic: "yatra", category: "Yatra", desc: "A walk with bhajans to the temples of the hills, with doctors, food and a bus for elders.", features: ["Elders travel by bus", "Medical team along", "Names taken two months before"], specs: [["When", "After Diwali"], ["Days", "7"]], cta: "Give your name" },
        { name: "Evening aarti", pic: "aarti", category: "Satsang", desc: "Lamps, bells and the river. If you can come for only ten minutes in the day, come for these.", features: ["Everyone holds a lamp", "Prasad after aarti"], specs: [["Summer", "7:00 PM"], ["Winter", "6:00 PM"]], cta: "Ask the time" },
      ]),
      k.table("A day at the ashram", ["Time", "Programme"], [["5:30 AM", "Meditation and yoga"], ["7:00 AM", "Morning aarti, feeding at the gaushala"], ["10:00 AM", "Reading and seva"], ["12:00 PM", "Food for everyone"], ["6:30 PM", "Satsang"], ["7:30 PM", "Bhajan and aarti"], ["8:00 PM", "Food for everyone"]], "On festivals and katha days the times may change."),
    ]],
    ["about", "Swami ji", [
      k.about("About Swami ji", "Swami ji left home at the age of nineteen and spent eleven years with his teacher in the hills, sweeping, cooking and studying in that order. He still sweeps the courtyard every morning.\n\nHe teaches from the Gita and the Upanishads, but his examples come from kitchens, fields and buses. He speaks of no miracle and asks for no following. He asks only that you be a little kinder at home than you were yesterday.\n\nThe ashram began in 1998 with one room and a neem tree. The tree is still where people sit first.", "walk"),
      k.points("What is taught here", ["Do your work as worship", "Eat together, sitting on the ground", "Speak less, listen more", "Serve before you ask", "Respect every path"]),
    ]],
    ["gallery", "Photos", [
      k.gallery("Life at the ashram", {
        "Satsang": [["bhajan", "Evening bhajan"], ["granth", "Reading together"], ["blessing", "A moment of blessing"], ["aarti", "Aarti by the river"]],
        "Seva": [["annaseva", "Serving food"], ["gau", "At the gaushala"], ["children", "The children's class"], ["family", "A family doing seva"]],
        "The ashram": [["building", "The main hall"], ["meditation", "Sunrise meditation"], ["yatra", "On the yatra"], ["walk", "The morning walk"]],
      }),
    ]],
    ["visit", "How to come", [
      k.hours([["Every day", "5:00 AM – 9:00 PM"], ["Satsang", "6:30 PM – 7:30 PM"], ["Sunday katha", "10:00 AM – 12:00 PM"]]),
      k.place("The ashram", "Prem Dham Ashram, River Road, two kilometres from the railway station"),
      k.form("Tell us you are coming", [
        f("name", "Your name", "text", true), f("phone", "Mobile number", "phone", true), f("people", "How many people", "text"), f("date", "Which day", "date"),
        f("for", "What for", "select", false, ["Satsang", "Seva", "Stay at the ashram", "Yatra", "Children's class"]),
      ], "Tell the ashram", "The seva desk replies on WhatsApp. Entry and food are free; nobody may ask you for money."),
    ]],
  ],
};

/* ================= 6. traders' association ================= */
const TRADERS: Site = {
  key: "union-vyapar-mandal", folder: "traders", trade: "Union / association", plain: "Traders' association", design: "Vyapar Mandal", emoji: "🤝", group: "Community",
  description: "A complete website for a market or traders' association: office bearers, membership, help desk, programmes and notices.",
  categoryKey: "union", category: "Traders' association", city: "Kota",
  name: "Vyapar Mandal Office", jobTitle: "Traders' association", company: "Main Market Traders' Association", lead: "business",
  tagline: "One market, one strong voice",
  about: "The association of the shopkeepers of the main market. It takes the market's problems to the right office, helps members with papers and disputes, and keeps the market safe, clean and busy.",
  color: "#0c4a55", look: "corporate", cover: "hero", focus: "62% 30%", avatar: undefined,
  tradeWord: "Association", kicker: "Traders' association", headline: "One market, one strong voice", sub: "Help with papers, safety and disputes for every shop, small or large.",
  fix: "community-profile", palette: { key: "teal", tone: "light" }, fonts: { heading: "Bricolage Grotesque", body: "DM Sans" }, shape: "sharp", hero: "split-frame",
  parts: { hero: "plate", "profile-work": "rail", tone: "teal" }, homeItems: 6,
  persona: "You are the office of a market traders' association. Be respectful and practical, answer in the visitor's language, and take the shop's name, the owner's name, phone number and the matter. Never give legal or tax advice as final; say the help desk will guide. Stay away from party politics.",
  knowledge: "Membership is open to every shop in the market. The help desk is free for members: GST and licence papers, market safety, disputes, bank and digital payments. Monthly meeting on the first Monday. Office open on working days.",
  pages: (k) => [
    ["home", "Home", [
      k.about("Why the market stands together", "A single shop can be ignored; three hundred shops cannot. The association was formed in 1987, when one road closure had emptied the market for a month. Since then every shop, from the tea stall to the showroom, has had one vote.\n\nWe talk to the municipality, the police, the electricity board and the tax office on behalf of the market, and we keep the accounts open to every member.", "assembly"),
      k.points("What a member gets", ["Free help desk for papers", "One vote for every shop", "Market cameras and night guards", "Disputes settled within the market", "Accounts read out every quarter", "Notices on WhatsApp"]),
      k.steps("How to become a member", [
        ["Fill the form", "Online here or at the office, with your shop's name and address."],
        ["Give two papers", "The owner's ID and one proof of the shop."],
        ["Visit and approval", "A committee member visits; the name is read in the next monthly meeting."],
        ["Card and group", "You get the member card and join the market's WhatsApp notice group."],
      ]),
      k.reviews("What members say", [
        ["Mahesh, cloth merchant", "My licence renewal had been stuck for two months. The help desk found the missing paper in ten minutes and sat with me while we filed it again."],
        ["Rukhsana, bangles and gifts", "Mine is the smallest shop in the lane, and my hand counts the same as the biggest showroom's. That is why I come to every meeting."],
        ["Gurpreet, hardware", "After the cameras and night guards came, we have slept in peace. The accounts for it were read out to the last rupee."],
      ]),
      k.faq("Questions from shopkeepers", [
        ["Who can become a member?", "Any shop, stall, office or workshop in the market, owned or rented. Street vendors with a fixed place are welcome too."],
        ["What does the help desk do?", "It helps with GST, shop licences, trade certificates, bank and payment machine problems, and letters to government offices. For court matters we suggest a lawyer."],
        ["How are office bearers chosen?", "By a secret vote of all members every two years. Any member of one year's standing may contest."],
        ["When is the market closed?", "On Sundays. Festival openings and other changes are sent on the notice group a week before."],
        ["How is the money used?", "For guards, cameras, cleaning, festival lights and the office. The accounts are read out each quarter and pinned on the notice board."],
      ]),
    ]],
    ["work", "Our work", [
      k.items("What the association does", [
        { name: "Speaking for the market", pic: "memorandum", category: "Help", desc: "Parking, roads, electricity, taxes: the market's request goes in writing, and is followed till there is an answer.", features: ["One letter from three hundred shops", "Meetings with officers every month", "Replies shared with all members"], specs: [["Meeting", "First Monday"]], cta: "Raise a matter" },
        { name: "Help desk for papers", pic: "helpdesk", category: "Help", desc: "GST, shop licence, trade certificate and bank papers, checked and filled with you.", features: ["Free for members", "List of papers given first", "Status checked for you"], specs: [["Open", "Mon to Sat, 11 to 5"]], cta: "Ask the help desk" },
        { name: "Market safety", pic: "security", category: "Safety", desc: "Cameras at every entry, guards at night and one number to call.", features: ["Cameras at all entries", "Night guards, 10 to 6", "Fire extinguishers checked twice a year"], specs: [["Guards", "Every night"]], cta: "Report a problem" },
        { name: "Settling disputes", pic: "committee", category: "Help", desc: "Between shops, with a landlord or with a customer: heard by five members, in private.", features: ["Both sides are heard", "Decision within 15 days", "Nothing leaves the room"], specs: [["Hearing", "By request"]], cta: "Ask for a hearing" },
        { name: "A clean market", pic: "cleaning", category: "Market", desc: "Two cleaning rounds a day, bins at each corner and one big shramdaan every month.", features: ["Bins at every corner", "Cloth bags for shops", "Cleanest lane prize"], specs: [["Shramdaan", "Last Sunday"]] },
        { name: "Festival market", pic: "festival", category: "Market", desc: "Lights, longer hours and a lucky draw that bring the city to our market.", features: ["Common lights and gates", "Parking plan with the police", "Lucky draw for customers"], specs: [["Season", "Navratri to Diwali"]] },
        { name: "Social service", pic: "blood", category: "Market", desc: "Blood donation, winter blankets and school kits, given by the market together.", features: ["Blood camp twice a year", "Blankets every winter", "Kits for market workers' children"], specs: [["Blood camp", "January and July"]] },
      ]),
      k.prices("Membership", ["Type of shop", "Joining", "Yearly"], [["Stall or street vendor", "₹100", "₹300"], ["Shop", "₹500", "₹1,200"], ["Showroom or wholesaler", "₹1,000", "₹3,000"]], "One shop has one vote, whatever its size."),
    ]],
    ["team", "Office bearers", [
      k.people("Office bearers", [["president", "President", "Harish Chandra Gupta"], ["secretary", "General secretary", "Salim Ansari"], ["treasurer", "Treasurer", "Gurpreet Singh"], ["women-wing", "Women's wing", "Lata Maheshwari"]]),
      k.about("How we are run", "Every member has one vote, whatever the size of the shop. Office bearers are chosen for two years by secret ballot, and nobody may hold the same post more than twice in a row.\n\nThe committee of fifteen has at least three women and three small shopkeepers. It meets on the first Monday of every month, and any member may sit in and speak.", "committee"),
    ]],
    ["gallery", "Photos", [
      k.gallery("From the market", {
        "Meetings": [["assembly", "Yearly general meeting"], ["committee", "Monthly committee"], ["memorandum", "Giving a memorandum"]],
        "In the market": [["festival", "Festival evening"], ["security", "Cameras and guards"], ["cleaning", "Shramdaan"], ["helpdesk", "At the help desk"]],
        "Service": [["blood", "Blood donation camp"], ["women-wing", "Women's wing"], ["hero", "The market team"]],
      }),
    ]],
    ["join", "Join us", [
      k.form("Become a member", [
        f("shop", "Shop's name", "text", true), f("name", "Owner's name", "text", true), f("phone", "Mobile number", "phone", true),
        f("trade", "What you sell", "text"), f("type", "Type of shop", "select", false, ["Stall or street vendor", "Shop", "Showroom or wholesaler", "Office or workshop"]), f("address", "Shop number and lane", "text"),
      ], "Send the form", "A committee member will visit your shop. For a safety problem in the market, call at any hour."),
      k.hours([["Mon – Sat", "11:00 AM – 5:00 PM"], ["Sunday", "Closed"]]),
      k.place("Association office", "First floor, Community Hall, Main Market, near the clock tower"),
    ]],
  ],
};

/* ================= 7. social activist ================= */
const ACTIVIST: Site = {
  key: "ngo-saathi-seva", folder: "activist", trade: "NGO / social worker", plain: "Social activist", design: "Social Activist", emoji: "🌱", group: "Community",
  description: "A complete website for a social activist or a small NGO: the work, volunteers, photo stories and ways to help.",
  categoryKey: "ngo", category: "Social activist", city: "Bhopal",
  name: "Sunaina Kelkar", jobTitle: "Social activist", company: "Saathi Seva Samuh", lead: "person",
  tagline: "Small steps, changed lives",
  about: "A social worker's own website: evening classes, sewing and computer centres, health camps, clean lakes and help with rights and papers — done with the people of the basti, not for them.",
  color: "#1c5a34", look: "earthy", cover: "hero", focus: "68% 40%", avatar: "portrait",
  tradeWord: "Social work", kicker: "Social activist", headline: "Small steps, changed lives", sub: "Classes, skills, health and rights — with the people, lane by lane.",
  fix: "community-profile", palette: { key: "emerald", tone: "light" }, fonts: { heading: "Bricolage Grotesque", body: "DM Sans" }, shape: "soft", hero: "split-frame",
  parts: { hero: "cover", "profile-work": "record", tone: "green" }, homeItems: 6,
  persona: "You are the helper of a social activist's group. Be warm and practical, answer in the visitor's language, and guide people to help, to volunteer or to the right office. Take the name, area and phone number. Never promise money or a result, never share anyone's story or photo, and for danger or violence give the helpline 112 at once.",
  knowledge: "Evening classes for children, sewing and computer centres for women and young people, health camps, tree planting, lake cleaning, ration and winter blankets, help with documents and legal rights. Volunteers can give two hours a week. Old books, clothes and computers are accepted at the centre.",
  pages: (k) => [
    ["home", "Home", [
      k.about("Why I began", "In 2011 I taught four children on the steps of a closed shop, because the school was too far and the evening too long. By winter there were thirty-one of them, and their mothers had started to ask for classes of their own.\n\nNothing here was planned in an office. Each piece of work began because somebody in the lane asked for it, and it runs because the lane looks after it.", "blanket"),
      k.points("How we work", ["Started by the lane itself", "Accounts shown to anyone", "Women lead every centre", "No photo without permission", "Same help for every community", "Two hours a week is enough"]),
      k.steps("How you can join", [
        ["Tell us about you", "Your name, your area, and what you like to do."],
        ["Come and see", "Spend one evening at the centre. Tea is on us."],
        ["Choose your work", "Teach, sew, plant, drive, design a poster, or make phone calls."],
        ["Give two hours a week", "The same day each week helps the children most."],
      ]),
      k.reviews("Voices from the lane", [
        ["Parveen, tailor", "I learnt stitching here at the age of thirty-eight. Today I have my own machine, two orders for school uniforms, and I teach the new girls on Fridays."],
        ["Rahul, college student", "I came for my social-work hours and stayed for two years. The class of ten that I teach maths to has not missed a Wednesday."],
        ["Gita Bai", "My widow's pension had stopped for a year. They sat with me in the office till the paper moved. I had forgotten what it feels like to be heard."],
      ]),
      k.faq("Before you ask", [
        ["How can I help without giving money?", "Give two hours a week, old books, a working computer, a sewing machine, or a lift to the hospital. All of these are used every day."],
        ["Where does a gift go?", "To the centre it is given for. The accounts are pinned at the centre and sent to every donor in April."],
        ["Can a school or a company join?", "Yes. Teams join for tree planting, lake cleaning and health camps. Write to us two weeks before."],
        ["I need help myself. What do I do?", "Send a message or come to the centre between 4 and 7. Whatever you tell us stays with us. If you are in danger, please call 112 first."],
        ["Do you work with every community?", "Yes. Nobody is asked their religion or caste at our door."],
      ]),
    ]],
    ["work", "Work", [
      k.items("The work", [
        { name: "Evening classes", pic: "class", category: "Education", desc: "For children who work or help at home in the day: reading, numbers and one hot snack.", features: ["Class 1 to 8", "One volunteer for six children", "School admission every June"], specs: [["Time", "5 to 7 PM"], ["Days", "Mon to Fri"]], cta: "Teach a class" },
        { name: "Sewing centre for women", pic: "sewing", category: "Livelihood", desc: "Six months from the first stitch to a first paid order, with machines to practise on.", features: ["Machines free to use", "Orders shared by the group", "Help to open a bank account"], specs: [["Course", "6 months"], ["Batch", "15 women"]], cta: "Join a batch" },
        { name: "Computer and phone skills", pic: "computer", category: "Livelihood", desc: "Typing, forms, UPI and safe use of the internet, for young people and for their mothers.", features: ["Evening batch for working people", "Practice on real forms", "Certificate at the end"], specs: [["Course", "3 months"]], cta: "Ask for a seat" },
        { name: "Health camps", pic: "health", category: "Health and nature", desc: "Women doctors, eye checks and medicines, on the ground of the basti itself.", features: ["Women's health in private", "Blood test for anaemia", "Follow-up at the hospital with us"], specs: [["Camps", "Every two months"]], cta: "Volunteer at a camp" },
        { name: "Rights and papers", pic: "legal", category: "Rights and relief", desc: "Pension, ration, school admission and police matters: we explain, we write, and we go along.", features: ["Free help with the form", "A volunteer goes with you", "Lawyer's advice on Saturdays"], specs: [["Open", "Mon to Sat, 4 to 7 PM"]], cta: "Ask for help" },
        { name: "Clean lake, green lanes", pic: "saplings", category: "Health and nature", desc: "Children plant and name each tree, and look after it for a year.", features: ["Saplings with guards", "Lake cleaning every month", "School teams join in"], specs: [["Cleaning", "Second Sunday"]], cta: "Join a Sunday" },
        { name: "Ration and winter blankets", pic: "ration", category: "Rights and relief", desc: "For homes where the earner is ill or away. Names come from the lane, quietly.", features: ["Packed by volunteers", "Given at the door, no photos", "Blankets before the cold"], specs: [["Kit", "One month for four"]], cta: "Give a kit" },
      ]),
    ]],
    ["about", "About me", [
      k.about("My story", "I studied commerce and worked in a bank for four years. On my way home I passed the same children on the same steps each evening, and one day I sat down with them.\n\nI am not a leader of this work so much as its oldest volunteer. The women who learnt here now run the centres. The boys who planted the first trees now bring their own students.\n\nIf there is one thing I have learnt, it is to ask before helping. People know what they need; they are only waiting for someone to stand beside them.", "women"),
      k.flow("How it grew", "One lane at a time.", [
        ["Four children on the steps", "Reading and numbers after dark, under a shop's bulb."],
        ["The sewing room", "Six mothers and two borrowed machines."],
        ["The computer centre", "Old office computers, repaired by college students."],
        ["Today", "Three centres, run by the women who first came to learn."],
      ], true),
    ]],
    ["gallery", "Photo stories", [
      k.gallery("From the lanes", {
        "Learning": [["class", "Evening class"], ["computer", "First time at a computer"], ["sewing", "The sewing room"]],
        "Together": [["women", "Women's meeting"], ["team", "The volunteer team"], ["official", "Handing over a request"], ["legal", "Rights, explained"]],
        "Health and nature": [["health", "Health camp"], ["saplings", "Planting morning"], ["river", "Cleaning the lake"], ["blanket", "Before the cold"], ["ration", "Packing ration kits"]],
      }),
    ]],
    ["join", "Join or help", [
      k.form("I want to help", [
        f("name", "Your name", "text", true), f("phone", "Mobile number", "phone", true), f("area", "Your area", "text"),
        f("how", "How you would like to help", "select", false, ["Teach children", "Teach a skill", "Health camp", "Tree planting and cleaning", "Give books, clothes or a computer", "I need help myself"]),
        f("message", "Anything else", "textarea"),
      ], "Send", "We reply within a day. If you are in danger, please call 112 first."),
      k.hours([["Mon – Sat", "4:00 PM – 7:00 PM"], ["Second Sunday", "7:00 AM – 9:00 AM (lake cleaning)"]]),
      k.place("The centre", "Saathi Seva Centre, behind the government primary school, Lake Road"),
    ]],
  ],
};

/* ================= 8. electronics showroom ================= */
const ELECTRONICS: Site = {
  key: "mobile-electronics-showroom", folder: "electronics", trade: "Mobile / electronics", plain: "Electronics showroom", design: "Electronics Showroom", emoji: "📺", group: "Retail",
  description: "A complete electronics showroom website: TVs, fridges, washing machines, ACs and phones with prices, EMI, delivery and installation.",
  categoryKey: "mobile", category: "Electronics showroom", city: "Indore",
  name: "Prakash Electronics World", jobTitle: "Electronics and home appliances", company: "Prakash Electronics World", lead: "business",
  tagline: "Everything for a modern home",
  about: "A family-run showroom for TVs, refrigerators, washing machines, air conditioners, phones and kitchen appliances. See it working before you buy, pay in easy instalments, and get it delivered and installed.",
  color: "#1e40af", look: "bold", cover: "hero", focus: "22% 40%",
  tradeWord: "Electronics", kicker: "Electronics showroom", headline: "Everything for a modern home", sub: "See it working, pay in easy EMI, and get it delivered and installed.",
  fix: "shop-showroom", palette: { key: "brand", color: "#3f3a33", tone: "light" }, fonts: { heading: "Space Grotesk", body: "DM Sans" }, shape: "pill", hero: "split-frame",
  parts: { header: "bar", hero: "stage", models: "grid" }, homeItems: 6,
  persona: "You are a salesperson of an electronics showroom. Be friendly and clear, answer in the visitor's language, ask about the room size, family size and budget before suggesting, and offer to keep the model ready to see. Tell the price as shown; say the final price and EMI are confirmed at the showroom.",
  knowledge: "TVs, refrigerators, washing machines, air conditioners, mobile phones, laptops, microwaves, coolers, soundbars, water purifiers, mixers and fans. EMI on cards and finance with approval in the showroom. Free delivery within the city, installation by a trained team, exchange of old appliances, GST bill and brand warranty.",
  pages: (k) => [
    ["home", "Home", [
      k.about("A showroom, not only a shop", "Buying a TV or a fridge is a decision for ten years, so take your time. Every model on the floor is switched on. Bring the family, open the doors, hear the sound, and ask the same question twice if you like.\n\nWe began in 2003 with ceiling fans and a single television. Many of our customers' children now buy their own first fridge from us.", "front"),
      k.points("Why buy here", ["See every model working", "Free delivery in the city"]),
      k.steps("From choosing to using", [
        ["Tell us the need", "Room size, number of people, budget. Two or three right models are shown, not twenty."],
        ["See it working", "Compare side by side. Check the power use and the running cost."],
        ["Pay your way", "UPI, card, cash or EMI, with old-appliance exchange taken off the price."],
        ["Delivered and installed", "Usually the same or the next day, and shown to the family before we leave."],
      ]),
      k.reviews("From our customers", [
        ["Amit and Ritu Joshi", "We went in for the biggest fridge. They asked how many we are at home and showed us a smaller one that costs less to run. That honesty brings us back."],
        ["Zoya Sheikh", "The washing machine came the next morning. The boys installed it, ran one wash in front of my mother and wrote the settings on a card for her."],
        ["K. Raman", "Exchanged our old AC, got EMI without a long wait, and the bill had every number on it. When it needed service, they called the company for us."],
      ]),
      k.offer("Festival exchange: up to ₹8,000 off for your old appliance", "Bring a photo of your old TV, fridge, washing machine or AC and get its price on WhatsApp before you come."),
      k.faq("Good to know", [
        ["How does EMI work?", "On most credit and debit cards it is done at the counter. Without a card, finance is approved in about ten minutes with an ID, a PAN card and a bank statement."],
        ["How soon will it be delivered?", "Within the city, the same day if you buy before 2 in the afternoon, else the next day. Outside the city we give you a date before you pay."],
        ["Is installation free?", "For TVs, washing machines and fridges, yes. For AC and purifiers the brand's fixed charge applies, and is written on the bill."],
        ["What size of TV or AC do I need?", "Send your room's length and width on WhatsApp. We reply with the right size, and the reason."],
        ["Do you take old appliances?", "Yes, working or not. Send a photo with the brand label and get the exchange price before you come."],
        ["Who handles the warranty?", "The brand gives the warranty, and we help you use it. Bring the bill, or only your mobile number; we keep a copy."],
      ]),
    ]],
    ["products", "Products", [
      k.items("Products", [
        { name: "55-inch 4K Smart TV", pic: "tv", price: "₹42,990", mrp: "₹59,990", badge: "Best seller", category: "TV, sound", desc: "A wide, bright 4K picture with the streaming apps built in and voice search in Hindi and English.", features: ["4K picture with HDR", "Voice remote, Hindi and English", "Three HDMI ports", "Wall mounting included"], specs: [["Screen", "55 inch (139 cm)"], ["Best distance", "6 to 9 feet"], ["Sound", "30 W"], ["Warranty", "1 year, panel 2 years"]] },
        { name: "Double Door Refrigerator 340 L", pic: "fridge", price: "₹38,490", mrp: "₹46,000", category: "Appliances", desc: "Frost-free and quiet, for a family of four to five. The freezer turns into fridge space for a party.", features: ["Convertible freezer", "Inverter compressor", "Works on a home inverter", "Toughened glass shelves"], specs: [["Capacity", "340 litres"], ["For", "4 to 5 people"], ["Energy", "3 star"], ["Warranty", "1 year, compressor 10 years"]] },
        { name: "Front Load Washing Machine 8 kg", pic: "washing", price: "₹33,990", mrp: "₹42,500", badge: "Free installation", category: "Appliances", desc: "Gentle on clothes and light on water, with a hot wash that takes out collar and food stains.", features: ["Hot wash up to 60 degrees", "Quick 15-minute wash", "Child lock", "Stand and cover offer"], specs: [["Load", "8 kg"], ["For", "4 to 6 people"], ["Energy", "5 star"], ["Warranty", "2 years, motor 10 years"]] },
        { name: "1.5 Ton Inverter Split AC", pic: "ac", price: "₹37,990", mrp: "₹52,000", badge: "5 star", category: "Cooling", desc: "Cools a room of up to 160 square feet even at 48 degrees, and slows down to save power once it is cool.", features: ["Copper coil", "Runs without a stabiliser", "Sleep mode", "Dust filter you can wash"], specs: [["Room", "Up to 160 sq ft"], ["Energy", "5 star"], ["Installation", "Extra, fixed rate"], ["Warranty", "1 year, compressor 10 years"]] },
        { name: "5G Smartphone 256 GB", pic: "phone", price: "₹24,999", mrp: "₹29,999", category: "Devices", desc: "Fast 5G, a clear night camera and a battery that lasts the day, with half an hour's charge for the evening.", features: ["Data moved from your old phone", "Screen guard fitted free", "Exchange offer on old phones"], specs: [["Memory", "8 GB and 256 GB"], ["Battery", "5000 mAh"], ["Charging", "67 W"], ["Warranty", "1 year"]] },
        { name: "Thin and Light Laptop", pic: "laptop", price: "₹49,990", mrp: "₹64,990", category: "Devices", desc: "For college, office and home: starts in seconds, weighs 1.5 kg, and lasts through a day of classes.", features: ["Windows and basics set up", "Backlit keyboard", "Student offer with ID"], specs: [["Memory", "16 GB and 512 GB SSD"], ["Screen", "14 inch"], ["Weight", "1.5 kg"], ["Warranty", "1 year"]] },
        { name: "Convection Microwave 28 L", pic: "microwave", price: "₹13,490", mrp: "₹17,900", category: "Appliances", desc: "Reheat, grill and bake in one, with ready settings for paneer tikka, cakes and rotis.", features: ["Indian auto-cook menu", "Steam clean", "Starter glass bowls free"], specs: [["Capacity", "28 litres"], ["For", "4 to 5 people"], ["Warranty", "1 year, magnetron 5 years"]] },
        { name: "RO and UV Water Purifier", pic: "purifier", price: "₹12,990", mrp: "₹18,500", badge: "Free water test", category: "Appliances", desc: "Safe drinking water from tap, tank or tanker supply, with a filter-change light you cannot miss.", features: ["Water tested at your home", "7 litre storage", "Filter change reminder"], specs: [["Stages", "7"], ["Storage", "7 litres"], ["Service", "Every 6 months"], ["Warranty", "1 year"]] },
        { name: "Soundbar with Subwoofer", pic: "soundbar", price: "₹9,990", mrp: "₹15,990", category: "TV, sound", desc: "Cinema sound for films, cricket and bhajans. One cable to the TV, or Bluetooth from the phone.", features: ["Wireless subwoofer", "Clear voice mode", "Bluetooth and HDMI"], specs: [["Power", "160 W"], ["Warranty", "1 year"]] },
        { name: "Desert Air Cooler 70 L", pic: "cooler", price: "₹8,990", mrp: "₹11,500", category: "Cooling", desc: "Strong air for halls and shops, with a tank that lasts the night and thick honeycomb pads.", features: ["Ice chamber", "Runs on an inverter", "Wheels with lock"], specs: [["Tank", "70 litres"], ["Area", "Up to 500 sq ft"], ["Warranty", "1 year"]] },
        { name: "Mixer Grinder 750 W", pic: "mixer", price: "₹3,290", mrp: "₹4,500", category: "Appliances", desc: "Three steel jars for chutney, dry masala and dosa batter, with a motor that does not give up on turmeric.", features: ["3 steel jars", "Overload protection", "Blades sharpened free once"], specs: [["Motor", "750 W"], ["Warranty", "2 years, motor 5 years"]] },
        { name: "BLDC Ceiling Fan", pic: "fan", price: "₹2,890", mrp: "₹3,990", badge: "Saves power", category: "Cooling", desc: "Uses about a third of the electricity of an old fan and comes with a remote.", features: ["Remote with sleep timer", "Runs longer on an inverter", "Steady speed in low voltage"], specs: [["Power", "28 W"], ["Size", "1200 mm"], ["Warranty", "2 years"]] },
      ]),
    ]],
    ["service", "EMI and delivery", [
      k.about("Easy to pay, easy to bring home", "Choose the model first; the paperwork takes ten minutes. We work with card EMI and with finance for those who do not use a card. The full amount, the monthly amount and the last date are written on one page before you sign.\n\nOur own team delivers and installs, so the person who carries your fridge up the stairs also knows how to level it.", "delivery"),
      k.prices("What an EMI looks like", ["Price", "6 months", "9 months", "12 months"], [["₹15,000", "₹2,500", "₹1,667", "₹1,250"], ["₹30,000", "₹5,000", "₹3,334", "₹2,500"], ["₹45,000", "₹7,500", "₹5,000", "₹3,750"], ["₹60,000", "₹10,000", "₹6,667", "₹5,000"]], "Example of no-cost EMI on selected models. The final plan depends on the bank and the product."),
      k.points("With every purchase", ["GST bill in your name", "Delivery time told in advance", "Demo to the family at home", "Old packing taken away", "Service call booked by us"]),
    ]],
    ["gallery", "Showroom", [
      k.gallery("Inside the showroom", {
        "The showroom": [["front", "Our showroom"], ["family", "Choosing together"], ["hero", "See it before you buy"]],
        "At your home": [["delivery", "On the way to you"], ["install", "Installed by our team"]],
      }),
    ]],
    ["visit", "Visit us", [
      k.hours([["Mon – Sat", "10:30 AM – 9:00 PM"], ["Sunday", "11:00 AM – 8:00 PM"]]),
      k.place("The showroom", "Prakash Electronics World, MG Road, opposite the bus stand (parking behind the building)"),
      k.form("Ask for a price", [
        f("name", "Your name", "text", true), f("phone", "Mobile number", "phone", true),
        f("what", "What are you looking for", "select", false, ["TV or sound", "Refrigerator", "Washing machine", "AC or cooler", "Phone or laptop", "Kitchen appliance", "Exchange of an old appliance"]),
        f("budget", "Your budget", "text"), f("note", "Room size or anything else", "textarea"),
      ], "Get the price", "We reply on WhatsApp with two or three right models, and keep them ready for you to see."),
    ]],
  ],
};

/* ================= the eight, as templates ================= */
/** The usual "example" number of Indian forms; the preview's buttons never dial it (components/template-demo.tsx). */
const DEMO_PHONE = "+919876543210";
export function buildSite(s: Site): CardTemplateDef {
  const k = kit(s.key, s.folder);
  const pages: CardPage[] = s.pages(k).map(([slug, label, blocks], i) => ({ id: `${s.key}-p${i + 1}`, slug, label, blocks }));
  const cover = k.pic(s.cover);
  const advanced = {
    v: 1, seed: `${s.key}|fix:${s.fix}`, archetype: s.design, palette: s.palette, fonts: s.fonts, shape: s.shape, density: "airy", hero: s.hero,
    order: ["hero", "trust", "about", "services", "gallery", "proof", "process", "faq", "visit", "cta", "footer"],
    sections: { services: "price-list", trust: "icon-row", gallery: "mosaic", about: "overlap-card", proof: "cards", faq: "accordion", visit: "split", cta: "band", footer: "minimal" },
    motion: "subtle", notes: "", parts: s.parts as ShowroomParts,
  } as unknown as AdvancedSpec;
  return {
    key: s.key, name: `${s.trade} — ${s.design}`, category: `${s.group} · Full website`, emoji: s.emoji, description: s.description,
    full: s.plain,
    demo: { city: s.city, phone: s.phone ?? DEMO_PHONE },
    data: {
      name: s.name, jobTitle: s.jobTitle, company: s.company, tagline: s.tagline, about: s.about,
      avatarColor: s.color, themeColor: s.color, template: s.look, verified: false,
      ...(s.avatar ? { avatarUrl: k.pic(s.avatar), avatarShape: "circle" as const } : {}),
      coverUrl: cover, lead: s.lead, botPersona: s.persona, botKnowledge: s.knowledge,
      seo: { categoryKey: s.categoryKey, category: s.category },
      links: [
        { id: `${s.key}-l1`, type: "whatsapp", label: "WhatsApp", value: "+91" },
        { id: `${s.key}-l2`, type: "phone", label: "Call", value: "+91" },
        { id: `${s.key}-l3`, type: "location", label: "Directions", value: "" },
        { id: `${s.key}-l4`, type: "instagram", label: "Instagram", value: "" },
      ],
      pages,
      site: {
        enabled: true, templateKey: s.key, ...(s.tradeWord ? { tradeWord: s.tradeWord } : {}),
        hero: { headline: s.headline, sub: s.sub, imageUrl: cover, kicker: s.kicker, focus: s.focus, focusOwn: true },
        ...(s.homeItems ? { catalog: { count: s.homeItems } } : {}),
        advanced, advancedOn: true,
      } as CardTemplateDef["data"]["site"],
    },
  };
}

export const SITE_TEMPLATES: CardTemplateDef[] = [DENTAL, LEADER, PHYSICIAN, ASTRO, GURU, TRADERS, ACTIVIST, ELECTRONICS].map(buildSite);
/** The full website of a trade (seo.categoryKey), when there is one. */
export const siteTemplateFor = (categoryKey: string | undefined): CardTemplateDef | undefined => SITE_TEMPLATES.find((t) => !!categoryKey && t.data.seo?.categoryKey === categoryKey);
