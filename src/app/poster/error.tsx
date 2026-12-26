"use client"; // Error boundaries must be Client Components
// A screen of the app crashed: the app's bars stay (this sits inside app/poster/layout.tsx), the page's place shows a friendly
// "Something went wrong here" with Try again and Go to Home, and the fault goes to the server log (components/app-fallback.tsx).
import { CrashScreen } from "@/components/app-fallback";

export default function PosterError({ error, retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset?: () => void }) {
  return <CrashScreen error={error} again={retry ?? reset} />;
}
