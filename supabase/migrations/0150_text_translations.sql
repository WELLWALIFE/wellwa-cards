-- 0150: a shop's fixed texts in a customer's language, translated ONCE (29 Dec 2026; src/lib/text-translate-server.ts).
-- The owner's own words that customers meet outside the website (the website's words live in card_translations, 0145): the terms on a bill,
-- the owner's own follow-up messages, a tagline in a confirmation. Each is asked of the AI the first time a customer in that language
-- needs it, and read from here after that; `hash` is the source text's fingerprint, so a text the owner changed is translated again and
-- an unchanged one never is. Written and read only by the server (service key): row security on, no policy, so no login and no visitor
-- can read or write it. Safe to run more than once. Until it is run nothing changes: the helper translates without a cache and says so
-- once in the log.

create table if not exists public.text_translations (
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  key        text not null,                 -- what the text is: "bill.terms", "fu.shop.2" (a follow-up step), "card.tagline"
  lang       text not null,                 -- the customer's language code (src/lib/langs.ts): mr, gu, ta, te, kn, ml, bn, pa, or, as, hi, en
  text       text not null,                 -- the translation
  hash       text not null,                 -- sha1 of the source text, first 16 hex digits
  updated_at timestamptz not null default now(),
  primary key (owner_id, key, lang)
);
comment on table public.text_translations is 'A shop''s fixed texts in a customer''s language, translated once; src/lib/text-translate-server.ts';
alter table public.text_translations enable row level security;
