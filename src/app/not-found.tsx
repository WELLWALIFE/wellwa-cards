// An address that does not exist anywhere on the site or in the app: a clear page with the way Home, instead of the framework's bare
// "404" (components/app-fallback.tsx; Home is the app from an app address, the site's first page otherwise).
import { MissingPage } from "@/components/app-fallback";

export default function NotFound() {
  return <MissingPage />;
}
