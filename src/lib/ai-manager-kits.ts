// AI Manager: ready setups by kind of business (owner, 13 Dec 2026: "koi shopkeeper hai ya institute… har business ke liye,
// easy and number 1"). The owner picks what they run and one tap makes its teams, their usual daily work (with a photo where
// proof matters) and the numbers they count. Nothing is sent to anyone by this; people are added afterwards. Client-safe.
export type KitDuty = { title: string; freq: "daily" | "weekly" | "monthly"; photo?: boolean };
export type KitTeam = { name: string; kind: string; duties: KitDuty[]; metrics: { name: string; unit: "" | "₹" }[] };
export type BizKit = { id: string; emoji: string; en: string; hi: string; teams: KitTeam[] };

const d = (title: string, freq: KitDuty["freq"] = "daily", photo = false): KitDuty => ({ title, freq, ...(photo ? { photo } : {}) });
const n = (name: string, unit: "" | "₹" = "") => ({ name, unit });
const OPEN = d("सुबह: दुकान खोली, सफ़ाई की — photo भेजें", "daily", true);
const CLOSE = d("रात: cash गिना, ताला लगाया — आज की बिक्री और cash बताएँ");
const STOCK = d("कौन सा माल कम है / खत्म होने वाला है, list भेजें", "weekly");
const UDHAAR = d("उधार वालों को याद दिलाएँ, आई रकम बताएँ", "weekly");

export const BIZ_KITS: BizKit[] = [
  { id: "shop", emoji: "🏪", en: "Shop / Retail", hi: "दुकान (किराना, कपड़ा, mobile, hardware…)", teams: [
    { name: "Counter", kind: "", duties: [OPEN, CLOSE, UDHAAR], metrics: [n("Customers"), n("Sale", "₹"), n("Udhaar given", "₹")] },
    { name: "Stock", kind: "stores", duties: [d("आया हुआ माल जाँचकर रखा, क्या आया बताएँ"), STOCK], metrics: [] },
    { name: "Delivery", kind: "dispatch", duties: [d("आज की home delivery: कितनी हुईं, कितनी बाकी")], metrics: [n("Deliveries")] }] },
  { id: "medical", emoji: "💊", en: "Medical store", hi: "Medical store / Chemist", teams: [
    { name: "Counter", kind: "", duties: [OPEN, CLOSE], metrics: [n("Customers"), n("Sale", "₹")] },
    { name: "Stock", kind: "stores", duties: [d("Expiry पास वाली दवाइयाँ अलग कीं, list भेजें", "weekly"), d("कम पड़ रही दवाइयों का order लगाएँ", "weekly"), d("Fridge वाली दवाइयों का तापमान जाँचें")], metrics: [] }] },
  { id: "food", emoji: "🍽️", en: "Restaurant / Café / Sweet shop", hi: "Restaurant / Café / मिठाई / Dhaba", teams: [
    { name: "Kitchen", kind: "production", duties: [d("Kitchen की सफ़ाई — photo भेजें", "daily", true), d("आज कितना माल बचा / खराब हुआ, बताएँ"), d("कल के लिए सब्ज़ी / राशन की list भेजें")], metrics: [n("Wastage", "₹")] },
    { name: "Service", kind: "", duties: [d("Table, counter और washroom साफ़ — photo भेजें", "daily", true), d("ग्राहक की कोई शिकायत आई हो तो बताएँ")], metrics: [n("Orders"), n("Home deliveries")] },
    { name: "Cash counter", kind: "", duties: [CLOSE], metrics: [n("Sale", "₹"), n("Online orders")] }] },
  { id: "coaching", emoji: "🎓", en: "Coaching / Institute", hi: "Coaching / Institute / Training centre", teams: [
    { name: "Teachers", kind: "", duties: [d("आज कौन सी class ली और क्या पढ़ाया, बताएँ"), d("इस हफ़्ते का test और कमज़ोर बच्चों की list", "weekly")], metrics: [n("Classes taken"), n("Students present")] },
    { name: "Counselling", kind: "sales", duties: [d("नई enquiry को call करें, कितनों ने demo / admission लिया बताएँ"), d("पुरानी enquiry का follow-up", "weekly")], metrics: [n("Enquiries"), n("Demo classes"), n("Admissions")] },
    { name: "Office", kind: "collections", duties: [d("बाकी fees वालों को याद दिलाएँ, आज आई fees बताएँ"), d("गैरहाज़िर बच्चों के घर सूचना दें")], metrics: [n("Fees collected", "₹")] }] },
  { id: "school", emoji: "🏫", en: "School / Play school", hi: "School / Play school", teams: [
    { name: "Teachers", kind: "", duties: [d("आज की class, homework और गैरहाज़िर बच्चे बताएँ")], metrics: [n("Students present")] },
    { name: "Office", kind: "collections", duties: [d("बाकी fees की याद और आज आई fees"), d("नए admission की enquiry का follow-up")], metrics: [n("Fees collected", "₹"), n("Enquiries"), n("Admissions")] },
    { name: "Transport & Support staff", kind: "", duties: [d("Bus / van की जाँच और सभी बच्चे सुरक्षित पहुँचे, बताएँ"), d("Classroom और washroom की सफ़ाई — photo भेजें", "daily", true)], metrics: [] }] },
  { id: "clinic", emoji: "🩺", en: "Clinic / Hospital / Lab", hi: "Clinic / Hospital / Lab", teams: [
    { name: "Reception", kind: "", duties: [d("कल के appointment वालों को याद दिलाएँ"), d("आज कितने मरीज़ आए और कितनी fees आई, बताएँ")], metrics: [n("Patients"), n("New patients"), n("Collection", "₹")] },
    { name: "Nursing & Staff", kind: "", duties: [d("Clinic और औज़ारों की सफ़ाई — photo भेजें", "daily", true), d("दवाई और सामान का stock जाँचें", "weekly")], metrics: [] },
    { name: "Lab / Reports", kind: "", duties: [d("आज के sample और बाकी report बताएँ")], metrics: [n("Tests done"), n("Reports pending")] }] },
  { id: "salon", emoji: "💇", en: "Salon / Parlour / Spa", hi: "Salon / Beauty parlour / Spa", teams: [
    { name: "Staff", kind: "", duties: [d("Salon की सफ़ाई और औज़ार साफ़ — photo भेजें", "daily", true), d("आज कितने ग्राहक किए और कितनी कमाई हुई, बताएँ")], metrics: [n("Customers"), n("Sale", "₹")] },
    { name: "Reception", kind: "", duties: [d("कल की booking वालों को याद दिलाएँ"), d("जो ग्राहक एक महीने से नहीं आए उन्हें message / call", "weekly"), d("Product का stock जाँचें", "weekly")], metrics: [n("Bookings")] }] },
  { id: "gym", emoji: "🏋️", en: "Gym / Fitness / Yoga", hi: "Gym / Fitness / Yoga centre", teams: [
    { name: "Trainers", kind: "", duties: [d("Machine और floor की सफ़ाई — photo भेजें", "daily", true), d("आज कितने member आए, कौन कई दिन से नहीं आ रहा बताएँ")], metrics: [n("Members present")] },
    { name: "Front desk", kind: "sales", duties: [d("जिनकी membership खत्म हो रही है उन्हें याद दिलाएँ"), d("नई enquiry को call करें")], metrics: [n("Enquiries"), n("New members"), n("Renewals"), n("Fees collected", "₹")] }] },
  { id: "hotel", emoji: "🏨", en: "Hotel / Guest house / PG", hi: "Hotel / Guest house / PG / Hostel", teams: [
    { name: "Front desk", kind: "", duties: [d("आज के check-in, check-out और खाली कमरे बताएँ"), d("आज की कमाई और बाकी payment बताएँ")], metrics: [n("Rooms occupied"), n("Collection", "₹")] },
    { name: "Housekeeping", kind: "", duties: [d("तैयार किए कमरों की photo भेजें", "daily", true), d("कोई टूट-फूट / खराबी हो तो बताएँ")], metrics: [n("Rooms cleaned")] },
    { name: "Kitchen", kind: "", duties: [d("Kitchen की सफ़ाई — photo भेजें", "daily", true), d("कल के राशन की list भेजें")], metrics: [] }] },
  { id: "service", emoji: "🔧", en: "Repair / Service (AC, RO, electrician…)", hi: "Repair / Service (AC, RO, बिजली, plumber…)", teams: [
    { name: "Technicians", kind: "service", duties: [d("आज की service: कितनी पूरी, कितनी बाकी, कितना पैसा लिया"), d("पूरे हुए काम की photo भेजें", "daily", true)], metrics: [n("Jobs done"), n("Jobs pending"), n("Collection", "₹")] },
    { name: "Office", kind: "support", duties: [d("आई शिकायतें technician को दीं, बाकी कौन सी हैं बताएँ"), d("जिनकी service / AMC आने वाली है उन्हें call", "weekly")], metrics: [n("Calls received")] },
    { name: "Spare parts", kind: "stores", duties: [STOCK], metrics: [] }] },
  { id: "garage", emoji: "🚗", en: "Garage / Workshop / Showroom", hi: "Garage / Workshop / गाड़ी showroom", teams: [
    { name: "Workshop", kind: "service", duties: [d("आज कितनी गाड़ियाँ बनीं, कितनी बाकी हैं बताएँ"), d("Workshop की सफ़ाई और औज़ार जगह पर — photo", "daily", true)], metrics: [n("Vehicles done"), n("Vehicles pending")] },
    { name: "Counter", kind: "", duties: [CLOSE, d("जिनकी service आने वाली है उन्हें याद दिलाएँ", "weekly")], metrics: [n("Sale", "₹")] },
    { name: "Spare parts", kind: "stores", duties: [STOCK], metrics: [] }] },
  { id: "factory", emoji: "🏭", en: "Factory / Manufacturing", hi: "Factory / Manufacturing", teams: [
    { name: "Production", kind: "production", duties: [d("आज कितने unit बने और कितने खराब निकले, भेजें")], metrics: [n("Units made"), n("Rejected")] },
    { name: "Stores & Inventory", kind: "stores", duties: [d("आज का stock: क्या आया, क्या गया, क्या कम है")], metrics: [] },
    { name: "Dispatch", kind: "dispatch", duties: [d("आज कितने order भेजे, कितने बाकी हैं")], metrics: [n("Orders sent"), n("Orders pending")] },
    { name: "Sales", kind: "sales", duties: [d("आज की calls, visits और sale की गिनती भेजें")], metrics: [n("Calls"), n("Sales"), n("Sale amount", "₹")] },
    { name: "Accounts", kind: "accounts", duties: [d("आज का cash / bank: कितना आया, कितना गया")], metrics: [] }] },
  { id: "wholesale", emoji: "📦", en: "Wholesale / Distributor", hi: "Wholesale / Distributor / Agency", teams: [
    { name: "Salesmen", kind: "sales", duties: [d("आज कितनी दुकानों पर गए, कितने order और कितनी वसूली हुई बताएँ")], metrics: [n("Shops visited"), n("Orders"), n("Order amount", "₹"), n("Amount collected", "₹")] },
    { name: "Godown", kind: "stores", duties: [d("आज क्या माल आया, क्या गया"), STOCK], metrics: [] },
    { name: "Delivery", kind: "dispatch", duties: [d("आज की delivery: कितनी हुईं, कितनी बाकी")], metrics: [n("Deliveries")] },
    { name: "Accounts", kind: "accounts", duties: [d("बकाया वाली पार्टियों की list", "weekly"), d("आज का cash / bank")], metrics: [] }] },
  { id: "property", emoji: "🏠", en: "Real estate / Property", hi: "Property dealer / Real estate", teams: [
    { name: "Sales", kind: "sales", duties: [d("आज कितने call, कितनी site visit और कौन सा ग्राहक पक्का हुआ बताएँ"), d("पुराने interested ग्राहकों का follow-up", "weekly")], metrics: [n("Calls"), n("Site visits"), n("Bookings")] },
    { name: "Office", kind: "", duties: [d("नई property की photo और जानकारी list में डालें", "weekly"), d("कागज़ी काम / registry की स्थिति बताएँ", "weekly")], metrics: [] }] },
  { id: "office", emoji: "💼", en: "Office / Agency (CA, travel, insurance, marketing…)", hi: "Office / Agency (CA, travel, बीमा, marketing…)", teams: [
    { name: "Team", kind: "", duties: [d("आज किस client का क्या काम पूरा किया, क्या बाकी है बताएँ")], metrics: [n("Tasks done")] },
    { name: "Sales", kind: "sales", duties: [d("नए ग्राहकों को call और follow-up, नतीजा बताएँ")], metrics: [n("Calls"), n("Meetings"), n("New clients")] },
    { name: "Accounts", kind: "collections", duties: [d("बाकी payment वाले clients को याद दिलाएँ", "weekly"), d("आने वाली आख़िरी तारीख़ें (GST, renewal, premium) जाँचें", "weekly")], metrics: [n("Amount collected", "₹")] }] },
  { id: "contractor", emoji: "🏗️", en: "Contractor / Construction / Interior", hi: "ठेकेदार / Construction / Interior", teams: [
    { name: "Site", kind: "", duties: [d("आज site पर कितने मज़दूर आए और क्या काम हुआ — photo भेजें", "daily", true), d("कल के लिए कौन सा माल चाहिए, बताएँ")], metrics: [n("Labour present")] },
    { name: "Purchase & Stock", kind: "purchase", duties: [d("Site पर आया माल और उसका bill बताएँ"), STOCK], metrics: [n("Purchase", "₹")] },
    { name: "Accounts", kind: "accounts", duties: [d("मज़दूरी और खर्च का हिसाब", "weekly"), d("Client से बाकी payment का follow-up", "weekly")], metrics: [] }] },
  { id: "transport", emoji: "🚚", en: "Transport / Taxi / Courier", hi: "Transport / Taxi / Courier", teams: [
    { name: "Drivers", kind: "", duties: [d("गाड़ी की जाँच (तेल, हवा, कागज़) — photo भेजें", "daily", true), d("आज के चक्कर, km, diesel और कमाई बताएँ")], metrics: [n("Trips"), n("Km"), n("Diesel", "₹"), n("Collection", "₹")] },
    { name: "Office", kind: "", duties: [d("कल की booking और गाड़ियों की duty बताएँ"), d("बीमा, permit, fitness, service की तारीख़ें जाँचें", "monthly")], metrics: [n("Bookings")] }] },
  { id: "home", emoji: "🏡", en: "Home staff (driver, cook, helper…)", hi: "घर का staff (driver, cook, maid, माली…)", teams: [
    { name: "Home staff", kind: "", duties: [d("आज का काम पूरा हुआ, बताएँ"), d("घर का राशन / सामान जो खत्म हो रहा है, list भेजें", "weekly")], metrics: [n("Expense", "₹")] }] },
];
export const bizKit = (id: string) => BIZ_KITS.find((k) => k.id === id);
