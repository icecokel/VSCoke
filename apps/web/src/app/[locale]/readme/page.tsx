import { createShareMetadata } from "@/lib/share-metadata";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { cache } from "react";
import Profile from "@/components/profile/profile";
import { ResumeRagPageViewTracker } from "@/features/resume-rag/components/resume-rag-page-view-tracker";
import { ReadmeResumeQuestionComposer } from "@/features/resume-rag/components/readme-resume-question-composer";
import { ResumeLocaleUnavailable } from "@/features/resume/components/resume-locale-unavailable";
import {
  getResumeKey,
  resumePath,
  type ResumeSearchParams,
} from "@/features/resume/lib/resume-selection";
import { routing } from "@/i18n/routing";
import { ApiError } from "@/lib/api-client";
import { siteUrl } from "@/lib/site-url";
import { getResumeDocument } from "@/services/resume-service";

export const dynamic = "force-dynamic";

interface ReadmePageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<ResumeSearchParams>;
}

const getDocument = cache(async (key: string) => {
  try {
    return await getResumeDocument(key);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
});

export const generateMetadata = async ({
  params,
  searchParams,
}: ReadmePageProps): Promise<Metadata> => {
  const { locale } = await params;
  const key = getResumeKey((await searchParams).resume);
  const document = await getDocument(key);
  const url = `${siteUrl}/${locale}${resumePath("/readme", key)}`;
  const share =
    key === "pe" || key === "fe"
      ? createShareMetadata({ locale, url, card: key === "fe" ? "resume-fe" : "resume" })
      : createShareMetadata({
          locale,
          url,
          card: "home",
          title: document.title,
          description: document.introduction[0],
        });
  if (locale !== routing.defaultLocale) {
    const t = await getTranslations("resumeLocaleUnavailable");
    return { ...share, title: t("title"), robots: { index: false, follow: true } };
  }
  return {
    title: document.title,
    description: document.introduction.join(" "),
    alternates: { canonical: url },
    ...share,
  };
};

const ReadmePage = async ({ params, searchParams }: ReadmePageProps) => {
  const { locale } = await params;
  const key = getResumeKey((await searchParams).resume);
  const document = await getDocument(key);
  if (locale !== routing.defaultLocale)
    return <ResumeLocaleUnavailable path="/readme" resumeKey={key} />;
  return (
    <>
      <ResumeRagPageViewTracker surface="readme" />
      <Profile key={`${key}:${document.versionId}`} document={document}>
        <ReadmeResumeQuestionComposer resumeKey={key} />
      </Profile>
    </>
  );
};

export default ReadmePage;
