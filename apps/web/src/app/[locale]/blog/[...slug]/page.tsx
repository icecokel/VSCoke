import { createShareMetadata } from "@/lib/share-metadata";
import { getBlogCard } from "@/lib/site-og-image";
import { getAllPosts, getPostBySlug } from "@/lib/blog";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { BlogPostShell } from "@/components/blog/blog-post-shell";
import { siteUrl } from "@/lib/site-url";

interface BlogPostPageProps {
  params: Promise<{
    locale: string;
    slug: string[];
  }>;
}

export const generateStaticParams = async () => {
  const posts = getAllPosts();
  return posts.map(post => ({ slug: post.slug.split("/") }));
};

export const generateMetadata = async ({ params }: BlogPostPageProps): Promise<Metadata> => {
  const { slug, locale } = await params;
  const slugPath = slug.join("/");
  const post = getPostBySlug(slugPath);

  if (!post || !post.published) {
    const t = await getTranslations({ locale, namespace: "notFound" });
    return { title: t("title") };
  }

  const url = `${siteUrl}/${locale}/blog/${slugPath}`;

  const card = getBlogCard(slugPath);
  return {
    title: post.title,
    description: post.description,
    keywords: post.tags,
    alternates: {
      canonical: url,
    },
    ...createShareMetadata({
      locale,
      url,
      card,
      article: { publishedTime: post.date, tags: post.tags },
      ...(card === "blog" ? { title: post.title, description: post.description } : {}),
    }),
  };
};

const BlogPostPage = async ({ params }: BlogPostPageProps) => {
  const { slug, locale } = await params;
  // 요청 헤더로 언어를 찾으면 정적 생성이 되지 않는다.
  setRequestLocale(locale);
  const slugPath = slug.join("/");
  const post = getPostBySlug(slugPath);
  const t = await getTranslations("blog");

  if (!post || !post.published) {
    notFound();
  }

  const { default: PostContent } = await post.load();

  return (
    <BlogPostShell
      post={post}
      locale={locale}
      canonicalUrl={`${siteUrl}/${locale}/blog/${slugPath}`}
      backToListLabel={t("backToList")}
    >
      <PostContent />
    </BlogPostShell>
  );
};

export default BlogPostPage;
