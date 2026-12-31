// The old "Teach the bot" page. Everything that teaches the AI is on AI Training now (/poster/ai); the answers to approve are its
// part "Answers to approve" (components/poster/bot-learn.tsx). An old link or bookmark lands on that part.
import { redirect } from "next/navigation";

export default function LearnPage() {
  redirect("/poster/ai#ai-learn");
}
