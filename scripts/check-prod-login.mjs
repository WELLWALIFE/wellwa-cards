// The server can render Log in even if hydration switches the browser to demo.
// Check the actual login client chunks, never .env files or old cached assets.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

if (process.env.NEXT_PUBLIC_DEPLOY_ID || process.env.NEXT_PUBLIC_SITE_URL === "https://shubhora.com") {
  const manifest = readFileSync(".next/server/app/login/page_client-reference-manifest.js", "utf8");
  const dir = ".next/static/chunks";
  const configured = readdirSync(dir).some(name => {
    if (!name.endsWith(".js") || !manifest.includes('"' + name + '"')) return false;
    const code = readFileSync(join(dir, name), "utf8");
    return code.includes("https://kyywwgkrbozbsyodolvj.supabase.co") &&
      /(?:sb_publishable_[\w-]{16,}|eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+)/.test(code);
  });
  if (!configured) {
    throw new Error("Release stopped. Check the Supabase URL and public key in the Shubhora login bundle before deploying.");
  }
  console.log("Shubhora login client configuration present.");
}
