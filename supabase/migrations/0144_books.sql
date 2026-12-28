-- The books, and the CA's part of Bills & accounts (owner, 28 Dec 2026: "क्या हमारा software CA वाला काम भी कर सकता है?";
-- docs/ca-books.md). Double entry is worked out each time it is read, from the bills, purchases, expenses, papers, repair jobs and
-- salary slips that are already there (lib/books.ts): no entry of theirs is copied here, so a changed bill always agrees.
-- These need a place, because the app cannot know them:
--  · how the books begin (first day, kind of business, balances of that day), and which account the money of each way goes to;
--  · bank accounts, loans, machines, partners, accounts of the owner's own;
--  · entries by hand (money in, money out, cash to bank, journal), also those of the CA; cheques with a date on them;
--  · tax details of a supplier or a worker; the count of goods the owner confirmed for 31 March.
-- Read and written only by the server (service key) after checking the workspace, like the rest of Bills & accounts. Safe to run more
-- than once. Until it is run, everything else works as before and the pages of the books only say that they are not switched on yet.

create table if not exists public.ms_books (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  -- the first day of the books: what was before it comes in as opening balances
  begin_day date not null,
  entity text not null default 'prop' check (entity in ('prop', 'firm', 'llp', 'company', 'huf')),
  -- lib/books-setup.ts, BookPrefs: { modes { upi, card, bank, cheque }, main, unknown, legal, pan, tan … }
  setup jsonb not null default '{}'::jsonb,
  -- balances of the first day: [{ acc, party, name, p }] in paise, plus = debit
  opening jsonb not null default '[]'::jsonb,
  updated_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A bank account, a loan with its EMI, a machine with its wear, a partner, or an account of the owner's own.
create table if not exists public.ms_book_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('bank', 'loan', 'asset', 'partner', 'ledger')),
  name text not null check (length(name) between 1 and 120),
  -- on the first day of the books, plus = debit; null = it came later
  opening_paise bigint,
  -- lib/books-assets.ts (AssetData, LoanData), lib/books.ts (BankData, PartnerData, { g } for an own account)
  data jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ms_book_accounts_owner_idx on public.ms_book_accounts (owner_id, kind);

-- An entry made by hand. It is never deleted or rewritten: a wrong one is cancelled, with the reason, and made again.
create table if not exists public.ms_book_vouchers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('receipt', 'payment', 'contra', 'journal')),
  number integer not null,
  fin_year text not null,
  code text not null,
  day date not null,
  -- [{ acc, party, name, p }] in paise, plus = debit; adds up to zero (checked by the server)
  lines jsonb not null,
  who text not null default '',
  about text not null default '',
  ref text not null default '',
  -- where it was made: hand, bank (a line of the statement), cheque, tds, tax
  src text not null default 'hand',
  -- made by the CA's login
  ca boolean not null default false,
  client_id text,
  cancelled_at timestamptz,
  cancelled_by_name text not null default '',
  cancel_reason text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  unique (owner_id, kind, fin_year, number)
);
create index if not exists ms_book_vouchers_day_idx on public.ms_book_vouchers (owner_id, day);
create unique index if not exists ms_book_vouchers_client_idx on public.ms_book_vouchers (owner_id, client_id) where client_id is not null;

-- Which account a payment really went to or came from, when that is not what its mode says. `money` is the engine's own name of the
-- payment (bill:<id>:0, purchase:<id>:first, expense:<id> …), `acc` an account of the books.
create table if not exists public.ms_book_moves (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  money text not null check (length(money) <= 160),
  -- an account, or (money = 'to:<expense>') the person an expense went to
  acc text not null check (length(acc) <= 120),
  by_name text not null default '',
  updated_at timestamptz not null default now(),
  primary key (owner_id, money)
);

-- What is known of a supplier, a customer or a worker besides the name on the bill. `key` = lib/books.ts, partyBook.
create table if not exists public.ms_book_parties (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  side text not null check (side in ('c', 's', 'e')),
  key text not null check (length(key) <= 100),
  name text not null default '',
  phone text not null default '',
  gstin text not null default '',
  pan text not null default '',
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner_id, side, key)
);

-- A cheque with a later date. It is money only when it is cleared: then it goes on its bill, its purchase, or into an entry.
create table if not exists public.ms_book_cheques (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  side text not null check (side in ('in', 'out')),
  party text not null default '',
  name text not null default '',
  phone text not null default '',
  -- an expense it pays (rent …); empty = the account of the person
  acc text not null default '',
  paise bigint not null check (paise > 0),
  no text not null default '',
  bank text not null default '',
  day date not null,
  -- our bank account it goes into or out of
  account uuid references public.ms_book_accounts(id) on delete set null,
  bill_id uuid references public.ms_bills(id) on delete set null,
  purchase_id uuid references public.ms_purchases(id) on delete set null,
  state text not null default 'waiting' check (state in ('waiting', 'clearing', 'cleared', 'bounced', 'cancelled')),
  done_day date,
  note text not null default '',
  voucher_id uuid references public.ms_book_vouchers(id) on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ms_book_cheques_owner_idx on public.ms_book_cheques (owner_id, state, day);

-- One financial year (2026 = April 2026 to March 2027): the value of the goods the owner confirmed for 31 March.
create table if not exists public.ms_book_years (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  stock_paise bigint check (stock_paise >= 0),
  stock_by_name text not null default '',
  stock_at timestamptz,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner_id, year)
);

-- A bank statement that was read in: for which days, and the balances the bank printed. The file itself is not kept.
create table if not exists public.ms_bank_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  account uuid not null references public.ms_book_accounts(id) on delete cascade,
  name text not null default '',
  from_day date not null,
  to_day date not null,
  open_paise bigint,
  close_paise bigint,
  -- lines in the file, and how many of them were new
  lines integer not null default 0,
  added integer not null default 0,
  created_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists ms_bank_files_owner_idx on public.ms_bank_files (owner_id, account, to_day);

-- One line of a statement. n counts equal amounts of one day, so the same statement read in twice adds nothing.
create table if not exists public.ms_bank_lines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  account uuid not null references public.ms_book_accounts(id) on delete cascade,
  file_id uuid references public.ms_bank_files(id) on delete set null,
  day date not null,
  -- plus = came in
  paise bigint not null check (paise <> 0),
  n integer not null default 1,
  -- its place in the file, for the order inside a day
  seq integer not null default 0,
  text text not null default '',
  ref text not null default '',
  bal_paise bigint,
  state text not null default 'open' check (state in ('open', 'busy', 'done', 'skip')),
  -- the entries of the books it is: [{ id, p }]; the engine's own names, as in ms_book_moves
  money jsonb not null default '[]'::jsonb,
  -- lib/books-bank.ts, LineData: what was written from it, for taking it back
  data jsonb not null default '{}'::jsonb,
  done_by_name text not null default '',
  done_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, account, day, paise, n)
);
create index if not exists ms_bank_lines_state_idx on public.ms_bank_lines (owner_id, state);

-- What a line of this kind was the last time: the next one is proposed the same way.
create table if not exists public.ms_book_rules (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  side text not null check (side in ('in', 'out')),
  -- "@name@bank" of a UPI address, or the words that say something
  words text not null check (length(words) between 1 and 160),
  acc text not null check (length(acc) <= 60),
  party text not null default '',
  name text not null default '',
  phone text not null default '',
  by_name text not null default '',
  updated_at timestamptz not null default now(),
  primary key (owner_id, side, words)
);

-- A month of the books: ticked as checked by the CA, and locked. Months are locked one after the other, from the first one on.
create table if not exists public.ms_book_months (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  checked_at timestamptz,
  checked_by_name text not null default '',
  -- the month's figures in one word (lib/books-months.ts, monthSum): shows whether something changed after the tick
  checked_sum text not null default '',
  locked_at timestamptz,
  locked_by_name text not null default '',
  -- how every account stood when it was locked: { n, rows: [[account, at the start, debit, credit]] }
  snap jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner_id, month)
);

-- What was done to the books as a whole: checked, locked, opened again, first balances, accounts, goods counted. Only added to.
create table if not exists public.ms_book_trace (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  by_id uuid,
  by_name text not null default '',
  ca boolean not null default false,
  what text not null check (length(what) between 1 and 40),
  month text not null default '',
  note text not null default '' check (length(note) <= 500),
  data jsonb not null default '{}'::jsonb
);
create index if not exists ms_book_trace_at_idx on public.ms_book_trace (owner_id, at desc);

-- A question on an entry (or on the books as a whole), with its answers. turn = who has to do something now.
create table if not exists public.ms_book_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  -- the entry's name in the engine (lib/books.ts); '' = about the books as a whole
  entry text not null default '' check (length(entry) <= 160),
  title text not null default '',
  day date,
  text text not null check (length(text) between 1 and 1000),
  by_id uuid,
  by_name text not null default '',
  ca boolean not null default false,
  turn text not null default 'owner' check (turn in ('owner', 'ca', 'done')),
  -- [{ at, by, ca, text }], the oldest first
  replies jsonb not null default '[]'::jsonb,
  done_by_name text not null default '',
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ms_book_notes_turn_idx on public.ms_book_notes (owner_id, turn, updated_at desc);

-- The photo or PDF of a paper (a supplier's bill, a receipt), put on an entry. The file is in the private store biz-docs.
create table if not exists public.ms_book_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  entry text not null check (length(entry) between 1 and 160),
  day date,
  title text not null default '',
  name text not null default '',
  path text not null,
  mime text not null default '',
  size integer not null default 0,
  by_id uuid,
  by_name text not null default '',
  ca boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ms_book_files_entry_idx on public.ms_book_files (owner_id, entry);

-- Tax kept back (TDS) from a supplier, a landlord, a partner …, and tax collected from a buyer (TCS): lib/books-tds.ts. The rate, the
-- code and the PAN stay as they were on that day, because they go into the statement of the quarter. TDS on a salary stands on its slip.
create table if not exists public.ms_book_tds (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  -- the bill or payment, and the day the tax was kept back
  day date not null,
  cut_day date not null,
  -- its entry in the engine (lib/books.ts); '' = typed by hand
  entry text not null default '' check (length(entry) <= 160),
  party text not null check (length(party) between 1 and 160),
  name text not null default '',
  pan text not null default '' check (pan = '' or pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  type text not null default 'own' check (type in ('own', 'co', 'other')),
  kind text not null check (length(kind) between 1 and 20),
  code text not null default '',
  base_paise bigint not null check (base_paise >= 0),
  rate_bp integer not null default 0 check (rate_bp between 0 and 10000),
  tax_paise bigint not null default 0 check (tax_paise >= 0),
  flag text not null default '' check (flag in ('', 'A', 'B', 'C', 'T')),
  cert text not null default '',
  how text not null check (how in ('in', 'on', 'due', 'book', 'none', 'skip', 'got')),
  note text not null default '' check (length(note) <= 300),
  data jsonb not null default '{}'::jsonb,
  ca boolean not null default false,
  client_id text,
  created_by uuid,
  created_by_name text not null default '',
  cancelled_at timestamptz,
  cancelled_by_name text not null default '',
  cancel_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ms_book_tds_day_idx on public.ms_book_tds (owner_id, day);
-- two taps at once must not keep back the same tax twice
create unique index if not exists ms_book_tds_entry_idx on public.ms_book_tds (owner_id, entry) where entry <> '' and cancelled_at is null;
create unique index if not exists ms_book_tds_client_idx on public.ms_book_tds (owner_id, client_id) where client_id is not null;

-- A challan with which such tax was deposited: the numbers on its receipt, and whose tax is in it ("tds:<id>", "slip:<id>").
create table if not exists public.ms_book_challans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  -- the bank's branch and the challan's number
  bsr text not null default '' check (bsr = '' or bsr ~ '^[0-9]{7}$'),
  serial text not null default '' check (serial = '' or serial ~ '^[0-9]{5}$'),
  tax_paise bigint not null check (tax_paise >= 0),
  interest_paise bigint not null default 0 check (interest_paise >= 0),
  fee_paise bigint not null default 0 check (fee_paise >= 0),
  other_paise bigint not null default 0 check (other_paise >= 0),
  minor text not null default '200' check (minor in ('200', '400')),
  form text not null check (form in ('138', '140', '141', '143')),
  covers jsonb not null default '[]'::jsonb,
  -- the money: an entry that was there already, or the voucher written with the challan
  entry text not null default '' check (length(entry) <= 160),
  voucher_id uuid references public.ms_book_vouchers(id) on delete set null,
  note text not null default '' check (length(note) <= 300),
  client_id text,
  created_by uuid,
  created_by_name text not null default '',
  cancelled_at timestamptz,
  cancelled_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ms_book_challans_day_idx on public.ms_book_challans (owner_id, day);
create unique index if not exists ms_book_challans_no_idx on public.ms_book_challans (owner_id, bsr, serial, day) where bsr <> '' and cancelled_at is null;
create unique index if not exists ms_book_challans_client_idx on public.ms_book_challans (owner_id, client_id) where client_id is not null;

-- A private company behind the books (lib/books-co.ts): its directors and shareholders, what happened to its shares, and its meetings with
-- their agenda and who came. Notice, minutes, report and the figures for the forms are made from these when somebody asks for them.
create table if not exists public.ms_book_company (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('person', 'shares', 'meeting')),
  -- shares: the day they were given or moved; meeting: its day; person: empty
  day date,
  data jsonb not null default '{}'::jsonb,
  client_id text,
  created_by uuid,
  created_by_name text not null default '',
  updated_by_name text not null default '',
  cancelled_at timestamptz,
  cancelled_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'person' or day is not null)
);
create index if not exists ms_book_company_idx on public.ms_book_company (owner_id, kind, day);
create unique index if not exists ms_book_company_client_idx on public.ms_book_company (owner_id, client_id) where client_id is not null;

alter table public.ms_books enable row level security;
alter table public.ms_book_accounts enable row level security;
alter table public.ms_book_vouchers enable row level security;
alter table public.ms_book_moves enable row level security;
alter table public.ms_book_parties enable row level security;
alter table public.ms_book_cheques enable row level security;
alter table public.ms_book_years enable row level security;
alter table public.ms_bank_files enable row level security;
alter table public.ms_bank_lines enable row level security;
alter table public.ms_book_rules enable row level security;
alter table public.ms_book_months enable row level security;
alter table public.ms_book_trace enable row level security;
alter table public.ms_book_notes enable row level security;
alter table public.ms_book_files enable row level security;
alter table public.ms_book_tds enable row level security;
alter table public.ms_book_challans enable row level security;
alter table public.ms_book_company enable row level security;
revoke all on public.ms_books, public.ms_book_accounts, public.ms_book_vouchers, public.ms_book_moves, public.ms_book_parties, public.ms_book_cheques, public.ms_book_years,
  public.ms_bank_files, public.ms_bank_lines, public.ms_book_rules, public.ms_book_months, public.ms_book_trace, public.ms_book_notes, public.ms_book_files, public.ms_book_tds, public.ms_book_challans, public.ms_book_company
  from anon, authenticated;
