# Shubhora on Google Play — com.shubhora.app

Built 18 Dec 2026. The app is a Trusted Web Activity: it opens https://shubhora.com/poster full screen, so every website change
reaches the app at once — no new upload is needed for normal changes.

## Status
18 Dec 2026: everything filled in Play Console (Google account shubhoraindia@gmail.com, console /u/1/) and 11 changes sent
for review: production release 1 (1.0.0), India only, target audience 18+, content rating (Everyone; Brazil 14+), Data safety,
advertising ID = No, store name "Shubhora – Business App", reviewer login = demo mobile 9999999999 (password entered by
the owner). Managed publishing is OFF, so the app goes live as soon as Google approves (usually up to 7 days).
assetlinks.json has both keys: Play App Signing D4:E1:…:C0:2B and the upload key E0:2B:…:1C:F0.
Store screenshots are the promo "real screens" images (public/demo); swap in real phone screenshots later.

## Files (on the owner's computer, NOT in git)
`C:\Users\hp\Documents\Shubhora-Android\`
- `shubhora-1.0.0.aab` — upload this to Play Console (version 1.0.0, version code 1).
- `shubhora-1.0.0-test.apk` — install on an Android phone to try it before uploading (allow "install unknown apps").
- `feature-graphic-1024x500.png`, `app-icon-512.png` — store listing pictures.
- `keys\shubhora-upload.jks` + `keys\PASSWORD.txt` — the UPLOAD KEY. Keep a backup (pen drive / Google Drive, private).
  Without it a new version cannot be uploaded until Google Play support resets the upload key.
- `twa-manifest.json` — the app's settings (name, colours, start page, version).
Build tools live in WSL `~/android-build` (JDK 17, Android SDK, Bubblewrap). A new version: raise `appVersionCode` and
`appVersionName` in `~/android-build/twa/twa-manifest.json`, then `bubblewrap update` + `bubblewrap build` there.

## Address bar check (Digital Asset Links)
`public/.well-known/assetlinks.json` holds the upload key's SHA-256. After the first upload, Play Console →
**Test and release → App integrity → App signing** shows the **App signing key certificate SHA-256**. That one MUST be added
to the same file (second entry in `sha256_cert_fingerprints`) and deployed, or the Play-installed app shows a browser address bar.

## Play Console steps (organisation account "Shubhora", app "Shubhora" draft already made)
1. **Dashboard → Set up your app**, in order:
   - **App access**: "All or some functionality is restricted" → add a demo login (mobile + password of a demo account the
     owner chooses) and the line: "Log in at the first screen with these details. The app opens the business dashboard."
   - **Ads**: No, the app has no ads.
   - **Content rating**: questionnaire → category "Utility, productivity, communication or other" → answer No to violence,
     sexual content, gambling, drugs; Yes to "users can interact / share content" (WhatsApp, posts) → result: Everyone / 3+.
   - **Target audience**: 18 and over.
   - **News app**: No. **COVID-19 apps**: No. **Government app**: No. **Financial features**: none (payments are for our own plans).
   - **Data safety**: see below.
   - **Privacy policy**: https://shubhora.com/privacy
   - **App category**: Business. **Contact**: the support email and https://shubhora.com
2. **Store listing** (Grow → Store presence → Main store listing): texts below, icon `app-icon-512.png`, feature graphic,
   at least 2 phone screenshots (1080×1920 or similar, from the app on a phone).
3. **Test and release → Production → Create new release** → upload `shubhora-1.0.0.aab` → release name "1.0.0" →
   notes "First release" → Review → Start rollout. Google's review usually takes 1–7 days.
   (An organisation account can go straight to Production; a closed test first is optional.)
4. After the upload: copy the **App signing key SHA-256** (step above) → add it to assetlinks.json → deploy.

## Store listing texts
- **App name** (30): `Shubhora – Business App`
- **Short description** (80): `Website, digital card, daily posters, WhatsApp AI and CRM for your business.`
- **Full description**:

```
Shubhora is the all-in-one app for small businesses in India.

• Website and digital visiting card — made for your business in minutes, with your products, prices, photos, map and WhatsApp button.
• Daily posters — festival and offer posters with your name and logo, ready to share.
• WhatsApp AI assistant — answers your customers 24×7 in Hindi or English, takes orders and bookings.
• CRM — every enquiry in one list: calls, follow-ups, reminders, team, and reports.
• Google profile check — see how your business looks on Google and what to fix.
• Team and franchise tools — give leads to your telecallers and sales team and see their work.

Made in India for shops, clinics, agents, dealers and every local business.
Hindi and English.
```

## Data safety (answer as below; the owner confirms before submitting)
- Data collected: **Personal info** (name, email, phone number), **Photos** (logo, product and profile photos the user uploads),
  **Messages** (WhatsApp messages of the user's own customers, when the user links WhatsApp), **App activity** (in-app
  actions), **Financial info → purchase history** (plan payments; card/UPI details are handled by Razorpay, not stored by us),
  **Location → approximate/precise** only when the user taps "Map pin" (optional), **Contacts** (customer leads the user adds).
- Purpose: App functionality, Account management, Customer support. Not used for advertising. Not sold.
- Shared: only with service providers acting for us (hosting, Razorpay for payments, Meta/WhatsApp when the user connects them).
- Encrypted in transit: Yes. Users can ask for deletion: Yes — https://shubhora.com/data-deletion
