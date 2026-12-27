import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pictures are resized and converted to WebP by our own server (sharp) and cached on disk under .next/cache/images.
  // Only our own files and the Supabase storage bucket may be fetched by the optimiser (see src/components/pic.tsx).
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/object/public/**" },
      { protocol: "https", hostname: "**.supabase.co", pathname: "/storage/v1/render/image/public/**" },
    ],
    // Replaced uploads keep their address (the slot number), so a resized copy must not outlive the upload for long.
    minimumCacheTTL: 60 * 60,
    // Dev only: on a NAT64 network (a phone hotspot) the Supabase host resolves to 64:ff9b::/96, which the
    // optimiser treats as a private address and refuses — every photo would vanish on the laptop. Never in production.
    ...(process.env.NODE_ENV !== "production" ? { dangerouslyAllowLocalIP: true } : {}),
  },
  // How ChatGPT and Claude find the login of Shubhora's connector (src/lib/mcp-calc.ts): the path of the connector may stand behind it.
  async rewrites() {
    return [
      { source: "/.well-known/oauth-protected-resource/:path*", destination: "/api/oauth/resource" },
      { source: "/.well-known/oauth-authorization-server/:path*", destination: "/api/oauth/server" },
    ];
  },
  async redirects() {
    return [
      // The old MLM page was taken down with a permanent redirect, which browsers keep: the new page (Shubhora Network, 22 Nov 2026)
      // lives under a new address, and the old one leads to it.
      { source: "/solutions/mlm-software", destination: "/solutions/direct-selling-software", permanent: false },
      // The APK is gone (owner's call, 24 Sep 2026) — every old download link now opens the "Install app" page.
      { source: "/poster/Shubhora.apk", destination: "/app", permanent: false },
      { source: "/poster/:file(.*\\.apk)", destination: "/app", permanent: false },
    ];
  },
  async headers() {
    return [
      // The app manifest and the service worker: always fresh, so a new icon or a new worker reaches phones at once.
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/poster/manifest.json", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      {
      // Every page refuses to be framed — except /preview/*, which the "Website" tab on /poster/card/build shows
      // in a same-origin iframe (DENY there = "refused to connect").
      // /templates/*/site and /templates/review (the owner's template review board, 12 Oct 2026) frame each other the same way.
      source: "/((?!preview/|templates/|api/partner-panel|poster/(?:products|onboard|testimonials|site/seo|embed-done|d/editor)(?:/|$)).*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(self)" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      ],
    }, {
      // The public card may sit in a same-origin frame: the installed app shows it in a sheet with a close button
      // instead of navigating away (30 Sep 2026). Other sites still cannot frame it.
      source: "/c/:path*",
      headers: [
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
      ],
    }, {
      // The free website preview (/preview/<token>, Part 5) and the app's own previews: never indexed, framed by this site only.
      source: "/preview/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
      ],
    }, {
      source: "/templates/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }, {
      // The Business tab shows the partner panel inside the app (Business → User Panel, Team, Wallet…): this hand-off page and the
      // panel under /partners may be framed by this same site only.
      source: "/api/partner-panel",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }, {
      // The screens Website edit shows in its own tabs (owner, 25 Oct 2026: "saari cheez ek hi page par"): this same site only.
      source: "/poster/:p(products|onboard|testimonials|site/seo|embed-done|d/editor)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(self)" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
      ],
    }, {
      source: "/preview/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "X-Robots-Tag", value: "noindex" },
      ],
    }];
  },
};

export default nextConfig;
