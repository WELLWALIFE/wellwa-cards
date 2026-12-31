// The old "Your card in 12 looks" page. The same twelve looks and the colour are the first part of the card editor now
// (/poster/card/edit, part "look"), with the live card beside them; an old link or bookmark lands there.
import { redirect } from "next/navigation";

export default function CardLooks() {
  redirect("/poster/card/edit?part=look");
}
