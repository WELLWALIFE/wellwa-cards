// Run: node --test src/lib/site-pics.test.mjs
// The owner's own pick for a picture a design borrows from the website (lib/site-pics.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { createJiti } from "jiti";
const jiti = createJiti(import.meta.url, { alias: { "@": new URL("..", import.meta.url).pathname } });
const { cleanPics, isPicPlace, picsOf, withPic } = await jiti.import("./site-pics.ts");
const { slotDef } = await jiti.import("./site-slots.ts");

test("only the borrowed places, only a real https photo", () => {
  assert.equal(cleanPics(null), null);
  assert.equal(cleanPics([]), null);
  assert.equal(cleanPics({ "hero.inset": "http://a.b/x.jpg", "about.2.photo": "/art/x.jpg", "cta.photo": "javascript:alert(1)" }), null);
  assert.deepEqual(cleanPics({ "hero.inset": " https://a.b/x.jpg ", "gallery.1.photo": "https://a.b/y.jpg", "hero.photo": "https://a.b/z.jpg" }), { "hero.inset": "https://a.b/x.jpg" });
});

test("each place is a photo slot the page knows", () => {
  for (const p of ["hero.inset", "hero.2.inset", "about.2.photo", "cta.photo", "process.photo", "occasion.3.photo"]) {
    assert.equal(isPicPlace(p), true, p);
    assert.equal(slotDef(p)?.kind, "photo", p);
  }
  for (const p of ["about.photo", "about.1.photo", "hero.photo", "hero.5.inset", "item.1.photo", "", null]) assert.equal(isPicPlace(p), false, String(p));
});

test("one place changed or taken away; nothing left = no setting at all", () => {
  const one = withPic(null, "cta.photo", "https://a.b/x.jpg");
  assert.deepEqual(one, { "cta.photo": "https://a.b/x.jpg" });
  assert.equal(withPic(one, "cta.photo", ""), undefined);
  assert.deepEqual(withPic(one, "gallery.1.photo", "https://a.b/y.jpg"), one, "a photo with a field of its own is not kept here");
  assert.deepEqual(picsOf({ site: { enabled: true, pics: { "cta.photo": "https://a.b/x.jpg", junk: 1 } } }), one);
  assert.equal(picsOf({ site: { enabled: true } }), null);
});
