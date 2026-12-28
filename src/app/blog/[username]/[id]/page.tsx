// One blog post of a business: /blog/<username>/<id>, or /blog/<id> on its own domain. Open to search engines, with the article's
// own title and summary.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { blogDay, blogOwn, blogPost, blogPosts, blogSite, niceDay } from "@/lib/blog-server";
import { blogBlocks, blogSummary } from "@/lib/biz";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ username: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { username, id } = await params;
  const site = await blogSite(username);
  const post = site ? await blogPost(site.ownerId, id) : null;
  if (!site || !post) return { title: "Blog", robots: { index: false } };
  const description = blogSummary(String(post.data?.body ?? ""), 160);
  return { title: `${post.title} — ${site.biz || site.username}`, description, openGraph: { title: post.title, description, type: "article", siteName: site.biz || "Shubhora", images: [post.data?.photo ? String(post.data.photo) : site.pic] } };
}

export default async function BlogPostPage({ params }: P) {
  const { username, id } = await params;
  const site = await blogSite(username);
  const post = site ? await blogPost(site.ownerId, id) : null;
  // On the business's own domain an address that is not a published article goes to its home, never to the platform's 404.
  if ((!site || !post) && (await blogOwn())) redirect("/");
  if (!site || !post) notFound();
  const host = ((await headers()).get("host") ?? "shubhora.com").replace(/[^a-z0-9.:-]/gi, "");
  const url = `https://${host}${site.base}/${post.id}`;
  const more = (await blogPosts(site.ownerId)).filter((m) => m.id !== post.id).slice(0, 3);
  const ld = { "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, datePublished: blogDay(post), dateModified: post.updated_at, author: { "@type": "Organization", name: site.biz || site.username } };
  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-8 text-black">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <article className="mx-auto max-w-[720px]">
        <Link href={site.base} className="text-sm font-semibold text-neutral-500">← {site.hi ? "सारे लेख" : "All articles"}</Link>
        <p className="mt-4 text-[13px] text-neutral-500">{site.biz}{site.biz ? " · " : ""}{niceDay(blogDay(post), site.hi)}</p>
        <h1 className="mt-1 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{post.title}</h1>
        {/* eslint-disable-next-line @next/next/no-img-element -- the owner's own photo link, any host */}
        {post.data?.photo ? <img src={String(post.data.photo)} alt={post.title} className="mt-5 aspect-[16/9] w-full rounded-2xl object-cover" /> : null}
        <div className="mt-6 space-y-4 text-[17px] leading-[1.75] text-neutral-800">
          {blogBlocks(String(post.data?.body ?? "")).map((b, i) => b.h ? <h2 key={i} className="pt-2 text-2xl font-bold leading-snug text-black">{b.text}</h2> : <p key={i} className="whitespace-pre-line">{b.text}</p>)}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span className="text-neutral-500">{site.hi ? "इसे भेजें:" : "Share this:"}</span>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${post.title}\n${url}`)}`} target="_blank" rel="noreferrer" className="rounded-full bg-[#25D366] px-3 py-1.5 text-white">WhatsApp</a>
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" className="rounded-full bg-[#1877F2] px-3 py-1.5 text-white">Facebook</a>
        </div>
        {more.length > 0 && <div className="mt-8"><h2 className="text-lg font-bold">{site.hi ? "और लेख" : "More articles"}</h2><div className="mt-2 space-y-2">{more.map((m) => <Link key={m.id} href={`${site.base}/${m.id}`} className="block rounded-xl border border-neutral-200 bg-white px-4 py-3"><p className="font-bold leading-snug">{m.title}</p><p className="text-[12px] text-neutral-500">{niceDay(blogDay(m), site.hi)}</p></Link>)}</div></div>}
        <div className="mt-10 rounded-2xl border border-neutral-200 bg-white p-5 text-center">
          <p className="text-lg font-bold">{site.biz}</p>
          <Link href={site.home} className="mt-3 inline-block rounded-xl bg-[#0b5cff] px-5 py-2.5 text-sm font-bold text-white">{site.hi ? "हमसे संपर्क करें" : "Contact us"}</Link>
        </div>
        <p className="mt-8 text-center text-[11px] text-neutral-400">Made with Shubhora · shubhora.com</p>
      </article>
    </main>
  );
}
