// A business's blog: /blog/<username> on the platform, /blog on the business's own domain (proxy.ts). Every published post, newest
// first. Open to search engines.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { blogDay, blogOwn, blogPosts, blogSite, niceDay } from "@/lib/blog-server";
import { blogSummary, ownBlogShows } from "@/lib/biz";
import { CardPageView, cardMetadata } from "@/app/c/[username]/render";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ username: string }>; searchParams: Promise<{ view?: string }> };
/** On the business's own domain with nothing published: the address keeps showing what it always did (lib/biz.ts ownBlogShows). */
async function staysCard(username: string): Promise<boolean> {
  if (!(await blogOwn())) return false;
  const site = await blogSite(username);
  return ownBlogShows(site ? (await blogPosts(site.ownerId)).length : 0) === "card";
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { username } = await params;
  if (await staysCard(username)) return cardMetadata(username, "blog");
  const site = await blogSite(username);
  if (!site) return { title: "Blog", robots: { index: false } };
  const title = `Blog — ${site.biz || site.username}`, description = site.hi ? `${site.biz} के लेख, सुझाव और जानकारी।` : `Articles, tips and news from ${site.biz}.`;
  return { title, description, openGraph: { title, description, type: "website", siteName: site.biz || "Shubhora", images: [site.pic] } };
}

export default async function BlogList({ params, searchParams }: P) {
  const { username } = await params;
  if (await staysCard(username)) return <CardPageView username={username} slug="blog" viewParam={(await searchParams).view} />;
  const site = await blogSite(username);
  if (!site) notFound();
  const posts = await blogPosts(site.ownerId);
  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <div className="mx-auto max-w-[720px]">
        <Link href={site.home} className="text-sm font-semibold text-neutral-500">← {site.biz || (site.hi ? "मुख्य पन्ना" : "Home")}</Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{site.hi ? "हमारे लेख" : "Our blog"}</h1>
        {!posts.length && <p className="mt-8 rounded-2xl border border-dashed border-neutral-300 px-4 py-10 text-center text-neutral-500">{site.hi ? "अभी कोई लेख नहीं। जल्दी आएँगे।" : "No articles yet. Coming soon."}</p>}
        <div className="mt-6 space-y-4">
          {posts.map((p) => (
            <Link key={p.id} href={`${site.base}/${p.id}`} className="block overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own photo link, any host */}
              {p.data?.photo ? <img src={String(p.data.photo)} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" /> : null}
              <div className="p-4">
                <p className="text-[12px] text-neutral-500">{niceDay(blogDay(p), site.hi)}</p>
                <h2 className="mt-1 text-xl font-bold leading-snug">{p.title}</h2>
                <p className="mt-1.5 text-[15px] leading-relaxed text-neutral-600">{blogSummary(String(p.data?.body ?? ""), 180)}</p>
                <span className="mt-2 inline-block text-sm font-semibold text-[#0b5cff]">{site.hi ? "पूरा पढ़ें →" : "Read more →"}</span>
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-10 text-center text-[11px] text-neutral-400">Made with Shubhora · shubhora.com</p>
      </div>
    </main>
  );
}
