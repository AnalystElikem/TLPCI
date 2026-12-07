import ContentImage from "@/components/ui/ContentImage";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { blogPostPath, getBlogPost, getBlogPosts } from "@/lib/content-source";
import FullCover, { BlurredBackdrop } from "@/components/ui/FullCover";
import { sanitizeHtml } from "@/lib/sanitize";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 300;

export async function generateStaticParams() {
  const items = await getBlogPosts();
  return items.map((item) => ({ slug: encodeURIComponent(String(item.id)) }));
}

// Read a JPEG/PNG's pixel dimensions from its header bytes. Declaring
// og:image:width/height makes WhatsApp, Facebook, etc. render the large
// banner-style preview instead of a small square thumbnail. Best-effort:
// returns null on any problem so metadata generation never fails.
async function imageDimensions(
  url: string
): Promise<{ width: number; height: number } | null> {
  try {
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // PNG: width/height are big-endian uint32 at bytes 16 and 20.
    if (buf.length > 24 && buf.toString("ascii", 1, 4) === "PNG") {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    // JPEG: scan segments for a Start-Of-Frame marker, read its dimensions.
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let o = 2;
      while (o + 9 < buf.length) {
        if (buf[o] !== 0xff) {
          o++;
          continue;
        }
        const marker = buf[o + 1];
        const isSOF =
          marker >= 0xc0 &&
          marker <= 0xcf &&
          marker !== 0xc4 &&
          marker !== 0xc8 &&
          marker !== 0xcc;
        if (isSOF) {
          return {
            height: buf.readUInt16BE(o + 5),
            width: buf.readUInt16BE(o + 7),
          };
        }
        o += 2 + buf.readUInt16BE(o + 2);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const item = await getBlogPost(decodeURIComponent(slug));
  if (!item) {
    return { title: "Latest News" };
  }
  // Per-article link preview (Open Graph / Twitter). Falls back to the site
  // share image when a post has no cover. The post's own cover is used so
  // WhatsApp, Facebook, X, etc. show the article image and title.
  const url = blogPostPath(item.id);
  const image = item.image || "/og-share.jpg";
  const size = item.image ? await imageDimensions(item.image) : null;
  const ogImage = size
    ? { url: image, alt: item.title, width: size.width, height: size.height }
    : { url: image, alt: item.title };
  return {
    title: item.title,
    description: item.excerpt,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      title: item.title,
      description: item.excerpt,
      url,
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: item.title,
      description: item.excerpt,
      images: [image],
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const item = await getBlogPost(decodeURIComponent(slug));
  if (!item) notFound();

  const all = await getBlogPosts();
  const others = all
    .filter((n) => String(n.id) !== String(item.id))
    .slice(0, 3);
  const bodyHtml = sanitizeHtml(item.body);

  return (
    <>
      <section className="relative overflow-hidden bg-foreground">
        <BlurredBackdrop src={item.image} priority />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/50 to-black/40" />
        <div className="relative px-4 pb-10 pt-12 md:pb-12 md:pt-16 lg:px-8">
          <div className="mx-auto w-full max-w-[820px]">
            <Link
              href="/news-events/blog"
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-white/80 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Latest news
            </Link>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.25em] text-white/75">
              {item.category} · {item.date}
            </p>
            <h1 className="mt-2 font-serif text-3xl font-bold leading-tight text-white md:text-4xl">
              {item.title}
            </h1>
            {item.blogger && (
              <p className="mt-3 text-sm text-white/85">By {item.blogger}</p>
            )}
          </div>
        </div>
      </section>

      <section className="bg-white py-14 lg:py-20">
        <div className="mx-auto max-w-[900px] px-4 lg:px-8">
          <FullCover src={item.image} alt={item.title} />
        </div>
        <div className="mx-auto mt-10 max-w-[760px] px-4 lg:px-8">
          {bodyHtml ? (
            <div
              className="prose-tlpci text-justify leading-relaxed text-text-muted"
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />
          ) : (
            <p className="text-justify text-lg leading-relaxed text-text-muted">
              {item.excerpt}
            </p>
          )}

          <div className="mt-10 border-t border-border pt-6">
            <Link
              href="/news-events/events"
              className="text-xs font-bold uppercase tracking-wide text-primary hover:underline"
            >
              See upcoming events →
            </Link>
          </div>
        </div>
      </section>

      {others.length > 0 && (
        <section className="border-t border-border bg-muted-surface py-14 lg:py-20">
          <div className="mx-auto max-w-[1100px] px-4 lg:px-8">
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-text-muted">
              More news
            </h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {others.map((n) => (
                <Link
                  key={n.id}
                  href={blogPostPath(n.id)}
                  className="group block overflow-hidden bg-white shadow-sm"
                >
                  <div className="relative aspect-[4/3] overflow-hidden">
                    <ContentImage
                      src={n.image}
                      alt={n.title}
                      fill
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      sizes="(max-width: 640px) 100vw, 33vw"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-primary">
                      {n.category} · {n.date}
                    </p>
                    <h3 className="mt-1 font-bold leading-snug text-foreground group-hover:text-primary">
                      {n.title}
                    </h3>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
