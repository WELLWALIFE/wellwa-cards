// The look and the banner's words of each trade's complete website (28 Dec 2026, owner: "sabhi category ke perfect template"). One line a
// trade: trade | the design's name | which whole-page design | its looks | palette | small line | headline | line under it.
// The words are true of ANY business of the trade: no year, no price, no promise — they stay on the website of the owner who takes it.
// `looks`: three digits, the look of each part of the design (design-parts.ts DESIGN_PARTS, in that order), then an optional colour.
export type FullLook = { trade: string; name: string; design: string; looks: number[]; tone?: string; palette: string; kicker: string; headline: string; sub: string };

/** The part of each trade's banner photograph that stays in view when a design cuts it (28 Dec 2026): these photographs keep their left side
 *  free for words, so the people stand on the right, and a tall frame or a phone cut at the middle lost them. Seen photo by photo in four
 *  cuts (a phone's screen, a frame, a circle, a wide band): left-right in percent, then top-bottom. A new photograph needs a new line here. */
export const FULL_FOCUS: Record<string, string> = Object.fromEntries(`agent 80 18;agri 83 13;anchor 78 8;army 80 21;artist 80 23;auto 58 28;ayurveda 93 23;builder 80 21;ca 95 38;cafe 91 0;catering 83 28;cleaning 83 38;
cleanprod 78 18;club 70 21;coach 70 26;coaching 95 13;college 83 38;computer 70 5;courier 78 26;craftartist 72 31;dairy 70 21;dance 67 0;
distributor 71 38;electrician 62 0;employee 83 8;event 80 31;finance 62 54;footwear 56 13;freelancer 90 38;furniture 90 0;garments 64 13;gift 83 13;
govt 90 51;grocery-online 93 0;gym 76 18;hardware 80 18;honoured 80 5;hospital 70 21;hotel 83 31;housing 93 44;influencer 73 18;insurance 74 26;
interior 76 60;it 52 38;jewellery 72 0;journalist 83 0;kirana 80 31;lawyer 62 38;manufacturer 67 13;medical 70 8;mehndi 81 0;mla 52 46;mlm 54 21;
optical 70 5;other 80 13;personal 75 13;pharma 75 33;photography 70 26;playschool 73 33;printing 83 13;realestate 82 21;restaurant 80 0;sales 68 18;
salon 76 0;samaj 80 31;school 90 0;security 81 31;singer 78 5;spa 81 0;speaker 83 13;sports 80 13;student 81 18;sweets 90 0;tailor 90 3;teacher 90 3;
temple 73 0;textile 52 33;tiffin 90 0;transport 90 0;travel 90 38;water 70 0;wellness 78 38;wholesale 81 21;writer 78 21`
  .split(";").map((l) => { const [k, x, y] = l.trim().split(" "); return [k, `${x}% ${y}%`]; }));

const LINES = `
garments|Wardrobe|showroom|2 1 1|rose|Family clothing|Dressed well, the whole family|Sarees, suits, shirts and kids' wear, picked with care and shown with patience.
jewellery|Heirloom|showroom|2 1 2|ivory|Jewellery|Made to be handed down|Gold, diamond and silver for weddings, gifts and every day.
furniture|Living Room|showroom|0 1 0|sage|Furniture|Furniture that feels like home|Sofas, beds, dining sets and pieces made to your size.
hardware|Toolbox|showroom|0 1 1|steel|Hardware and sanitary|Everything your house needs|Paint, taps, pipes, tools and fittings, with advice you can use.
kirana|Daily Basket|showroom|1 1 1|saffron|Daily needs|Your daily needs, sorted|Atta, dal, spices, snacks and cleaning needs. Send your list on WhatsApp.
medical|Care Counter|showroom|1 1 1|teal|Medical store|Your medicines, looked after|Prescription medicines, health devices and baby care. Send the slip on WhatsApp.
sweets|Mithai Counter|kitchen|0 2|saffron|Sweets and bakery|Sweetness for every occasion|Mithai, namkeen, cakes and gift boxes for home, office and festivals.
grocery-online|Doorstep|showroom|1 2 1|saffron|Online store|Good things, sent to you|Pickles, dry fruits, home and gift items, ordered on WhatsApp.
gift|Ribbon|showroom|0 2 1|rose|Gifts and stationery|A gift for every feeling|Hampers, frames, mugs and stationery, wrapped and ready to give.
optical|Clear View|showroom|1 1 1|ocean|Eyewear|See well, look your best|Frames, lenses and sunglasses, fitted to your face and your eyes.
footwear|First Step|showroom|0 2 2|steel|Footwear|Shoes for every step|Sports, formal, ethnic and school shoes for the whole family.
restaurant|Family Table|kitchen|0 0|saffron|Restaurant|Good food, full table|Thali, curries, tandoor and biryani, served hot to family and friends.
cafe|Morning Chai|kitchen|1 2|cocoa|Cafe|Chai, bakes and a chat|Fresh chai and coffee, warm snacks and a quiet corner to sit.
tiffin|Home Kitchen|kitchen|1 0|emerald|Home food|Home food, wherever you are|Dal, sabzi, roti and rice, cooked at home and packed hot.
catering|The Feast|kitchen|0 1|crimson|Catering|Food your guests remember|Menus for weddings, pujas, birthdays and offices, cooked and served with care.
hotel|The Stay|estate|0 0|steel|Hotel|Rest well, feel at home|Comfortable rooms, warm food and a team that looks after you.
hospital|City Care|care|1 1|ocean|Hospital|Care for your whole family|Doctors, tests, operations and recovery, all looked after in one place.
ayurveda|Ayur Vatika|care|0 1|sage|Ayurveda and homeopathy|Health, the natural way|Consultation, therapies and diet, with time given to every patient.
pharma|Pharma Line|showroom|1 1 1|teal|Pharma|Medicines that reach on time|Tablets, syrups, creams and more for chemists, clinics and hospitals.
gym|Power House|campus|1 0|midnight|Gym and fitness|Stronger than yesterday|Weights, cardio, yoga and classes, with a trainer beside you.
salon|Glow Studio|care|1 1|rose|Salon and beauty|You, at your best|Hair, skin, nails and bridal looks, done with time and care.
spa|Quiet Hour|care|1 2 night|teal|Spa|Slow down, breathe, relax|Massage, scrubs and rituals in a calm room made for rest.
water|Pure Drop|showroom|1 1 0|ocean|Water purifiers|Clean water, every glass|Purifiers and ionizers for home and office, with fitting and service.
wellness|Daily Wellness|showroom|2 1 1|emerald|Wellness|Feel good, every day|Nutrition, herbal care and health devices, explained honestly.
ca|Ledger|desk|1 1|midnight|Accounts and tax|Tax and accounts, made simple|Returns, GST, registrations and books, handled with care.
lawyer|Chamber|desk|1 0|midnight|Advocate|Clear advice, steady support|Notices, agreements, property and court matters, explained in plain words.
insurance|Safe Hands|desk|1 1|ocean|Insurance|Protect what matters most|Life, health, vehicle and savings plans, compared and explained.
finance|Next Step|desk|1 2|teal|Loans and finance|The right loan, explained|Home, business, vehicle and personal loans, and plans for tomorrow.
realestate|Key Handover|estate|0 0|sage|Real estate|Find the place you want|Flats, houses, plots and shops, shown in person with papers explained.
builder|Foundation|estate|0 1|steel|Builder and construction|Built the way you planned|Homes, floors, repairs and commercial work, from drawing to handover.
interior|Warm Rooms|estate|1 0|ivory|Interior design|Rooms made around you|Kitchens, wardrobes, living rooms and offices, designed and finished.
travel|Open Road|showroom|0 1 1|teal|Travel and tours|Your next trip starts here|Yatras, hills, beaches and group tours, planned from door to door.
transport|On the Move|desk|1 1|steel|Transport and packers|Moved with care, every time|House shifting, trucks and goods transport, packed and tracked.
auto|Service Bay|showroom|1 1 1|steel|Auto care|Your vehicle in good hands|Service, repair, denting, painting and tyres, explained before we start.
electrician|Quick Fix|desk|0 0|steel|Electrician, plumber, AC|Home repairs, done right|Wiring, AC, plumbing and inverters. Send a photo on WhatsApp.
photography|Golden Hour|showroom|2 1 0|noir|Photography|Moments worth keeping|Weddings, families, babies and products, photographed with feeling.
event|Grand Evening|showroom|0 1 0|noir|Events and decoration|Celebrations, beautifully done|Stage, flowers, lights, sound and tents, planned with your family.
printing|Fresh Ink|showroom|1 2 1|crimson|Printing and design|Printed right, looks great|Cards, banners, bill books and labels, with a proof before we print.
it|Launchpad|desk|1 0|ocean|Software and digital|Your business, online|Websites, apps, software and marketing, built in simple steps.
security|On Guard|desk|1 1|midnight|Security and housekeeping|Watchful, day and night|Guards, supervisors and housekeeping staff for homes, offices and events.
cleaning|Spotless|desk|1 1|emerald|Pest control and cleaning|A clean, healthy home|Pest control, deep cleaning, sofa and tank cleaning, done with care.
tailor|Perfect Fit|showroom|2 2 1|rose|Tailor and boutique|Stitched to fit you|Suits, blouses, lehengas and menswear, measured and finished by hand.
mehndi|Bridal Glow|care|1 1|rose|Mehndi and makeup|Your day, your look|Bridal mehndi, makeup and hair, planned with you before the day.
courier|Counter One|desk|1 1|saffron|Courier and online services|All your papers, one counter|Couriers, forms, cards, bills and prints, done while you wait.
school|Bright Campus|campus|1 0|midnight|School|Where every child grows|Classrooms, sports, arts and care, from the first day to the last.
playschool|Little Steps|campus|1 0|midnight|Play school|Happy first steps|Play, stories, colours and friends in a safe and loving place.
coaching|Topper Batch|campus|0 0|midnight|Coaching|Understand it, then ace it|Classes, tests and doubt time, for school and exams.
college|Open Campus|campus|1 1|midnight|College|Learn here, go far|Degrees, labs, library and campus life, with teachers who guide you.
computer|Skill Lab|campus|0 0|midnight|Computer centre|Skills that open doors|Computer, accounts, design and typing courses, taught hands-on.
teacher|Study Room|campus|0 1|midnight|Teacher|Learning made easy|Home, online and group classes, taught at your child's pace.
dance|Stage Ready|campus|1 0|midnight|Dance, music and art|Find your rhythm|Dance, singing, instruments and art classes for every age.
student|My Desk|profile|0 0 teal|teal|Student|Learning, making, growing|My projects, notes and the ways I can help you study.
mlm|Good Health Circle|showroom|0 1 1|emerald|Wellness and home products|Products I use and trust|Nutrition, home and personal care, shown and explained in person.
distributor|Stock Line|showroom|1 1 1|steel|Distributor|Stock that keeps moving|Fans, lights, wires and switches for shops, with regular supply.
sales|Product Expert|showroom|1 1 1|steel|Sales and service|The right product for you|Home and office appliances, shown, delivered and fitted.
agent|Fair Deal|desk|1 1|saffron|Commission agent|A fair deal, both sides|Grain, vehicles, land and rentals, with clear talk and clean papers.
agri|Green Field|showroom|0 1 1|emerald|Seeds and farm needs|A better crop begins here|Seeds, nutrition, sprayers and drip, with advice for your field.
dairy|Morning Milk|showroom|1 2 0|ivory|Dairy|Fresh milk, every morning|Milk, curd, paneer and ghee, brought fresh to your home.
manufacturer|Factory Floor|showroom|1 1 0|steel|Manufacturer|Made strong, made here|Furniture, racks and fabrication, made to your size and quantity.
wholesale|Bulk Bay|showroom|1 1 1|saffron|Wholesale|Bulk stock, ready to move|Grains, oil, spices and daily goods for shops, hotels and kitchens.
cleanprod|Fresh Shine|showroom|1 1 1|ocean|Cleaning products|Clean made easy|Floor, dish, fabric and hand care, for homes, shops and bulk buyers.
textile|Silk Route|showroom|2 1 0|crimson|Sarees and textile|Woven with love|Silk, cotton and bridal wear, opened and shown one by one.
mla|Jan Seva|profile|1 0 blue|midnight|Public representative|Always among the people|Your problem heard, your work followed, your area looked after.
samaj|Sangathan|profile|1 0 maroon|saffron|Samaj|One family, one voice|Events, help, education and a place for every family to meet.
temple|Devalaya|profile|1 1 saffron|saffron|Temple trust|Come, sit in peace|Darshan, puja, seva and festivals, open to every devotee.
club|Service First|profile|1 0 blue|ocean|Service club|Together, we serve|Health camps, trees, books and warm clothes for those in need.
housing|Good Neighbours|profile|1 1 green|emerald|Housing society|A good place to live|Notices, bookings, complaints and events, all in one place.
personal|Our Family|profile|1 2 maroon|rose|Our family|Our people, our moments|Festivals, weddings, birthdays and the days we want to remember.
employee|Career Page|profile|1 0 blue|midnight|My work|Work I am proud of|What I do, the projects I have worked on, and how to reach me.
govt|Public Desk|profile|1 0 teal|teal|In public service|Here to help you|Which paper, which office, which step: explained simply.
army|Proud Service|profile|1 0 green|emerald|Ex-serviceman|Discipline, duty, service|Guidance for soldiers' families, training and safety work.
influencer|Creator Page|profile|1 2 maroon|rose|Creator|Stories worth watching|Reels, videos and honest reviews, made with brands I like.
honoured|Life of Work|profile|0 0 maroon|ivory|A life of work|A life given to work|The work, the people it reached, and the honours along the way.
sports|Finish Line|profile|1 0 green|emerald|Athlete|Train hard, play fair|My sport, my journey, and how we can work together.
coach|The Akhada|campus|1 0|midnight|Sports academy|Champions are trained here|Batches for beginners and players, with fitness and discipline.
singer|Live Tonight|profile|1 2 maroon|crimson|Singer|Music that stays with you|Sangeet, concerts, bhajans and recordings, sung from the heart.
artist|Spotlight|profile|1 2 maroon|noir|Artist and actor|Every role, fully lived|Stage, screen, dance and voice, with my recent work.
writer|Ink and Paper|profile|1 1 teal|ivory|Writer and poet|Words from the heart|Poems, stories, scripts and evenings with readers.
speaker|On Stage|profile|1 0 blue|midnight|Speaker and coach|Words that move people|Talks, workshops and one-to-one sessions for students and teams.
craftartist|Atelier|profile|1 2|ivory|Painter and sculptor|Made slowly, by hand|Paintings, sculpture and murals, ready or made for your place.
anchor|Mic On|profile|1 2 maroon|crimson|Anchor and emcee|Keeping every crowd smiling|Weddings, corporate shows, college fests and voice work.
journalist|Ground Report|profile|1 0 blue|midnight|Journalist|Stories from the ground|Reports, interviews and features about people and places.
freelancer|Solo Studio|desk|1 0|teal|Consultant|Good work, on time|Consulting, design, content and digital work for growing businesses.
other|Open Door|desk|1 1|teal|At your service|Good work, honest dealing|Tell us what you need. We listen, explain and get it done.
`;
export const FULL_LOOKS: FullLook[] = LINES.trim().split("\n").map((l) => {
  const [trade, name, design, looks, palette, kicker, headline, sub] = l.split("|"); const p = looks.split(" ");
  const tone = /^[a-z]/.test(p.at(-1)!) ? p.pop() : undefined;
  return { trade, name, design, looks: p.map(Number), ...(tone ? { tone } : {}), palette, kicker, headline, sub };
});
