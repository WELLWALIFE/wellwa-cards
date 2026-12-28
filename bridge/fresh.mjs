// Something read from the database and kept in memory: read again when it is NEEDED and older than `ms`, not by the clock.
// Until 28 Dec 2026 every linked number read its card, the brand's and the platform's text, the templates and the menu every one to
// five minutes, day and night: with four numbers a fifth of everything the whole app asked of the database, though nobody was writing.
//   const card = kept(readCard, { ms: 5 * 60_000 });
//   await card.fresh();         // at a customer's message: at most one read in five minutes
//   await card.fresh(60_000);   // the same, for somebody who needs it newer (or for whom older is good enough)
//   await card.refresh();       // now, in any case (the owner has just saved something)
/** `read` never runs twice at the same time. Neither call ever throws; fresh() holds its caller for `wait` ms at the most (then what is
 *  kept is used and the read goes on behind it). `at` = when it was last read (0 = not yet). */
export function kept(read, { ms, wait = 4000, at = 0, now = Date.now } = {}) {
  let last = at, running = null;
  const refresh = () => (running ??= Promise.resolve().then(read).then(() => undefined, () => undefined).finally(() => { last = now(); running = null; }));
  const fresh = (age = ms) => {
    if (!running && now() - last <= age) return Promise.resolve();
    let timer;
    return Promise.race([refresh(), new Promise((r) => { timer = setTimeout(r, wait); })]).finally(() => clearTimeout(timer));
  };
  return { refresh, fresh };
}
