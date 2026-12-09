import { getAllPosts } from "@/lib/blog";
import DashboardSearch from "./dashboard-search";
import BaseText from "@/components/base-ui/text";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { Metadata } from "next";

interface LocalePageProps {
  params: Promise<{ locale: string }>;
}

export const generateMetadata = async ({ params }: LocalePageProps): Promise<Metadata> => {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "blog" });

  return {
    title: t("dashboardTitle"),
    description: t("dashboardDescription"),
    robots: {
      index: false,
      follow: false,
    },
  };
};

const BlogDashboardPage = async ({ params }: LocalePageProps) => {
  // 요청 헤더로 언어를 찾으면 정적 생성이 되지 않는다.
  setRequestLocale((await params).locale);
  const t = await getTranslations("blog");
  const posts = getAllPosts();

  return (
    <div className="p-3 md:p-5">
      <div className="mb-6">
        <BaseText type="h3" className="text-yellow-200 mb-2">
          {t("dashboardTitle")}
        </BaseText>
        <BaseText type="body1" className="text-gray-300">
          {t("dashboardDescription")}
        </BaseText>
      </div>

      <div className="mb-8 p-4 bg-gray-800 rounded-lg">
        <BaseText type="h5" className="mb-2 text-blue-300">
          {t("stats")}
        </BaseText>
        <div className="flex gap-4">
          <div className="flex flex-col">
            <span className="text-sm text-gray-400">{t("totalPosts")}</span>
            <span className="text-2xl font-bold">{posts.length}</span>
          </div>
        </div>
      </div>

      <DashboardSearch posts={posts} />
    </div>
  );
};

export default BlogDashboardPage;
