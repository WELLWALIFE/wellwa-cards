"use client"; // Error boundaries must be Client Components
// A screen outside the app shell crashed (the site's pages, login, a public card): a friendly screen instead of the framework's bare
// one, and the fault goes to the server log (components/app-fallback.tsx). The app's own screens have app/poster/error.tsx.
import { CrashPage } from "@/components/app-fallback";

export default function RootError({ error, retry, reset }: { error: Error & { digest?: string }; retry?: () => void; reset?: () => void }) {
  return <CrashPage error={error} again={retry ?? reset} />;
}
