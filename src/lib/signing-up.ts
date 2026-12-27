// A sign-up in progress on this page. When another account was open in the browser before, the account guard (components/account-guard.tsx)
// reloads the page as soon as the new one signs in, so nothing of the old one stays on the screen. On /signup that reload cut the sign-up
// off in the middle: no congratulations, no next page, the empty form again (owner, 27 Dec 2026). While this is on, the guard leaves the
// page alone; the sign-up itself ends with a full page load, which clears the same things.
let on = false;
export const setSigningUp = (v: boolean) => { on = v; };
export const isSigningUp = () => on;
