// One blog post of a business: /blog/<username>/<id>, or /blog/<id> on its own domain. Open to search engines, with the article's
// own title and summary.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { blogDay, blogOwn, blogPost, blogSite, niceDay } from "@/lib/blog-server";
import { blogBlocks, blogSummary } from "@/lib/biz";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ username: string; id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { username, id } = await params;
  const site = await blogSite(username);
  const post = site ? await blogPost(site.ownerId, id) : null;
  if (!site || !post) return { title: "Blog", robots: { index: false } };
  const description = blogSummary(String(post.data?.body ?? ""), 160);
  return { title: `${post.title} — ${site.biz || site.username}`, description, openGraph: { title: post.title, description, type: "article", ...(post.data?.photo ? { images: [String(post.data.photo)] } : {}) } };
}

export default async function BlogPostPage({ params }: P) {
  const { username, id } = await params;
  const site = await blogSite(username);
  const post = site ? await blogPost(site.ownerId, id) : null;
  // On the business's own domain an address that is not a published article goes to its home, never to the platform's 404.
  if ((!site || !post) && (await blogOwn())) redirect("/");
  if (!site || !post) notFound();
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
        <div className="mt-10 rounded-2xl border border-neutral-200 bg-white p-5 text-center">
          <p className="text-lg font-bold">{site.biz}</p>
          <Link href={site.home} className="mt-3 inline-block rounded-xl bg-[#0b5cff] px-5 py-2.5 text-sm font-bold text-white">{site.hi ? "हमसे संपर्क करें" : "Contact us"}</Link>
        </div>
        <p className="mt-8 text-center text-[11px] text-neutral-400">Made with Shubhora · shubhora.com</p>
      </article>
    </main>
  );
}
