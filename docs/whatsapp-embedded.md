# WhatsApp official API (Cloud API): our own number, then every customer's

Rewritten 26 Dec 2026 (owner: "मुझे व्हाट्सएप ऑफिशियल एपीआई लेनी है … अपने कस्टमरों को भी दे पाए"). Meta's pages were read that day; the ones used are listed at the end.
The owner's own step list, in Hindi: `work/_review/whatsapp-api/steps.md` (not in git).

## Two ways in, one end
| | Who | Meta's review | Screen |
|---|---|---|---|
| **By hand** | our own number; a customer with their own Meta app | not needed for a number of our own business | WhatsApp → Business API → Connect: Phone number ID, WhatsApp Business Account ID, System User token |
| **One button** (Meta's Embedded Signup v5) | any customer | App Review, Advanced access for `whatsapp_business_messaging` + `whatsapp_business_management` | the same place: "Connect with Facebook" |

Both end in `connectNumber()` (src/lib/wa-connect.ts): the number is checked with Meta, saved for this owner, its messages are pointed at our webhook and the number is switched on ("register").
A number that is also on the WhatsApp Business app is never registered: it stays on the phone.

**A Meta app of its own.** WhatsApp has its own app ("Shubhora Connect"; Meta does not allow "WhatsApp" in an app's name), under the same verified business. The app "Shubhora" (posting, ads) is under review since 20 Dec 2026 and
must not be touched for this.

## Set-up, once
1. Create the Meta app with the use case "Connect with customers through WhatsApp".
2. Super Admin → Platform settings → **WhatsApp API (official)**: App ID and App secret → Check and save. The server checks them with Meta and sets the webhook by itself (`https://shubhora.com/api/whatsapp/webhook`; fields messages,
   account_update, smb_message_echoes). Kept in `admin_settings` → `wa_app` (service role only); never sent back to a screen, never written in a customer's row (`app_secret = "platform"` stands for it). Fallback: env `META_WA_APP_ID`, `META_WA_APP_SECRET`.
3. Own number: the free test number (API Setup page) or a real one (WhatsApp Manager → OTP → payment method); a System User token that never expires with `business_management`, `whatsapp_business_messaging`, `whatsapp_business_management`; fill the form. "App secret" stays empty: the server sees the token is from our app.
4. Publish the app (icon `public/icons/app-1024.png`, privacy `https://shubhora.com/privacy`, data deletion `https://shubhora.com/data-deletion`). Meta's pages do not say plainly whether real customers' messages reach an unpublished app; publish before the real number.
5. The button: Facebook Login for Business → Settings (Client OAuth, Web OAuth, Enforce HTTPS, Embedded Browser OAuth, Strict Mode, **Login with JavaScript SDK** = Yes; `shubhora.com` in Allowed domains and `https://shubhora.com/` in Valid OAuth redirect URIs) → Configurations → Create → "WhatsApp Embedded Signup", token that never expires → Configuration ID into Platform settings. From now on the owner's own accounts (src/lib/owner-test.ts) see the button.
6. App Review: Use cases → Customize → Tech Provider onboarding. After the approval switch on "Every customer may connect their number".

### Words for the review
- `whatsapp_business_messaging`: "Shubhora is a CRM for small Indian businesses. A business connects its own WhatsApp number. We use this permission to receive the messages its customers send, show them in the business's inbox, and send the business's replies (typed by its staff or by its AI assistant) and order, booking and reminder messages."
  Video 1: in Shubhora open a customer → type a reply → Send → the same message arrives in WhatsApp on a phone (both on screen).
- `whatsapp_business_management`: "We use this permission to connect the business's WhatsApp account during Embedded Signup, read its phone numbers and their quality, subscribe to its webhooks, and create and list its message templates from Shubhora."
  Video 2: WhatsApp → Business API → Templates → New template → Submit → it appears in the list (and in WhatsApp Manager).
- Meta also wants at least one successful API call per permission within the last 30 days: the test message and one template do it.

## Rules the code follows
- **AI starts off** on a new number; the same number connected again keeps its setting.
- **QR and API on one account:** a customer is answered on the line they last wrote to (src/lib/wa-way.ts); nobody wrote yet → QR. The same number on both: the API side stays quiet, so nothing is saved or answered twice.
  Bulk messages, review asks and other senders in the bridge still go out by QR only. So **do not move 7410995599 to the API first**: joining a phone-app number to the API unlinks its linked devices, our QR too.
- **Typed on the phone** (field smb_message_echoes): kept as the owner's message, and the AI is quiet as with QR.
- **Old chats and the phone's contacts are never asked for** (Meta offers them within 24 hours): private chats would become leads.
- **Hidden numbers:** a person who hides the number behind a username comes with Meta's id (`IN.…`). We answer that id (`recipient`), ask for the number with WhatsApp's own button, and move the lead and its chat to the number when it is shared.
- **Meta takes an account off** (account_update, signed only): the number is switched off here with the reason, and on again when Meta says so.
- **Two-step PIN:** ours is computed from the number's id and the service key (`pinFor`), stored nowhere. If the number has another PIN the screen asks for it. If the service key is ever changed, a number that must be registered again asks for a PIN: switch two-step verification off in WhatsApp Manager.
- **Webhook signature:** our app's secret for numbers through our app, the customer's own secret otherwise. No secret given = messages taken as before, but account news is not believed.
- **Migration 0131** closes `wa_cloud_accounts` for browsers (a login could read its own Meta token); the server alone reads it. Safe before or after the deploy.

## What Meta charges (checked 26 Dec 2026)
Per delivered message, paid by each number's owner straight to Meta; no payment method = only the first 1,000 replies a month. India, from a news article and not from Meta's own table: offers about ₹0.86, replies and service messages about ₹0.12, plus GST.

## Limits to remember
- 10 new customers in 7 days, 200 after business verification and review. A new number may start 250 chats a day, 2,000 after verification.
- WhatsApp calls use Graph **v26.0** (`WA_GRAPH_VERSION`). Facebook / Instagram posting, ads and lead forms have their own number in `src/lib/meta-version.ts` and `bridge/meta-version.mjs`.
- The connect code lives 5 minutes and works once. A phone that is offline about 14 days drops out of the shared (app + API) mode.

## Tested, and not
A pretend Meta, a pretend database and the real routes: 56 checks (app set-up, by hand, one button, PIN, signatures, hidden number, phone echoes, account news, QR + API, a customer's own Meta app), the screens in a browser, 10 rules in `src/lib/wa-api-calc.test.mjs`.
**Against the real Meta since 26 Dec 2026** with Meta's free test number (+1 555 629 1689) in @Next_Level: app and webhook accepted, number connected, template list, `hello_world` sent, a customer's message in the CRM, a typed reply back to the phone, a new template (`service_visit_reminder`) made from Shubhora. Not yet tried: "Connect with Facebook", a real number, a permanent token (the test one is short-lived).

The app: "Shubhora Connect", App ID 1185932254174764, configuration 1030974056247943, test phone number ID 1076371888899545, test WhatsApp account 999636375922789. The review request (submission 1185935737507749) is a draft, not sent.

Pages: developers.facebook.com/documentation/business-messaging/whatsapp → get-started, access-tokens, embedded-signup (implementation, onboarding business app users), solution-providers (get-started-for-tech-providers, app-review), webhooks (overview, create-webhook-endpoint), pricing, error-codes; development/create-an-app/whatsapp-use-case.
