import { createShareMetadata } from "@/lib/share-metadata";
import { getAllPosts, getAllTags } from "@/lib/blog";
import PostList from "@/components/blog/post-list";
import BaseText from "@/components/base-ui/text";
import BlogTags from "@/components/blog/blog-tags";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";
import { ShareLinkButton } from "@/components/share/share-link-button";
import { ShareQrDialog } from "@/components/share/share-qr-dialog";

interface LocalePageProps {
  params: Promise<{ locale: string }>;
}

export const generateMetadata = async ({ params }: LocalePageProps): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });
  return {
    title: t("title"),
    description: t("description"),
    ...createShareMetadata({ locale, card: "blog" }),
  };
};

const BlogPage = async ({ params }: LocalePageProps) => {
  // 요청 헤더로 언어를 찾으면 정적 생성이 되지 않는다.
  setRequestLocale((await params).locale);
  const t = await getTranslations("blog");
  const posts = getAllPosts();
  const tags = getAllTags();

  return (
    <div className="p-3 md:p-5">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <BaseText type="h3" className="text-yellow-200 mb-2">
            {t("title")}
          </BaseText>
          <BaseText type="body1" className="text-gray-300">
            {t("description")}
          </BaseText>
        </div>
        <div className="flex items-center gap-2">
          <ShareLinkButton />
          <ShareQrDialog />
        </div>
      </div>

      {tags.length > 0 && <BlogTags tags={tags} limit={15} />}

      <PostList posts={posts} />
    </div>
  );
};

export default BlogPage;
