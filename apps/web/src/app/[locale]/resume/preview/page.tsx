import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MDXRemote } from "next-mdx-remote/rsc";
import { ResumePreviewActions } from "@/features/resume-preview/components/resume-preview-actions";
import { InlineCodeText } from "@/features/resume/components/inline-code-text";
import { ResumeLocaleUnavailable } from "@/features/resume/components/resume-locale-unavailable";
import { splitCareerAchievement } from "@/features/resume/lib/career-achievement";
import { calculateTotalExperience } from "@/features/resume/lib/total-experience";
import { getResumePreview, type ResumePreview } from "@/services/resume-service";
import { getResumeKey, type ResumeSearchParams } from "@/features/resume/lib/resume-selection";
import { routing } from "@/i18n/routing";
import { ApiError } from "@/lib/api-client";
import { notFound } from "next/navigation";
import { cache } from "react";

interface ResumePreviewPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<ResumeSearchParams>;
}

const getPreview = cache(async (key: string) => {
  try {
    return await getResumePreview(key);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
});

type ResumePreviewTranslator = Awaited<ReturnType<typeof getTranslations<"resumePreview">>>;

// 문서에 총 경력이 비어 있으면 같은 문서의 경력 기간으로 계산하고, 계산할 수 없으면 숨긴다.
const getTotalExperienceLabel = (
  document: ResumePreview["document"],
  t: ResumePreviewTranslator,
): string | null => {
  const storedValue = document.totalExperience.trim();
  if (storedValue) return storedValue;
  const duration = calculateTotalExperience(
    document.careers.map(career => career.period),
    new Date(),
  );
  if (!duration) return null;
  if (duration.years === 0) return t("experienceMonths", { months: duration.months });
  if (duration.months === 0) return t("experienceYears", { years: duration.years });
  return t("experienceYearsMonths", { years: duration.years, months: duration.months });
};

export const dynamic = "force-dynamic";

export const generateMetadata = async ({
  params,
  searchParams,
}: ResumePreviewPageProps): Promise<Metadata> => {
  const { locale } = await params;
  const { document } = await getPreview(getResumeKey((await searchParams).resume));
  if (locale !== routing.defaultLocale) {
    const tUnavailable = await getTranslations("resumeLocaleUnavailable");
    return { title: tUnavailable("title"), robots: { index: false, follow: true } };
  }
  const t = await getTranslations("resumePreview");

  return {
    title: `${document.title} · ${t("metaTitle")}`,
    description: t("metaDescription"),
  };
};

const ResumePreviewPage = async ({ params, searchParams }: ResumePreviewPageProps) => {
  const { locale } = await params;
  const key = getResumeKey((await searchParams).resume);
  const [t, tProfile, tResume, tAchievement, preview] = await Promise.all([
    getTranslations("resumePreview"),
    getTranslations("profile"),
    getTranslations("resume"),
    getTranslations("achievement"),
    getPreview(key),
  ]);
  if (locale !== routing.defaultLocale)
    return <ResumeLocaleUnavailable path="/resume/preview" resumeKey={key} />;
  const { document, details: careerDetails } = preview;
  const tDescription = await getTranslations("descriptionItem");
  const { contact, introduction } = document;
  const totalExperience = getTotalExperienceLabel(document, t);

  return (
    <main className="resume-preview-page min-h-full bg-gray-800 px-3 py-4 text-gray-100 md:px-5 md:py-8">
      <ResumePreviewActions resumeKey={key} />

      <article
        className="resume-preview-document mx-auto w-full max-w-[210mm] bg-beige-400 px-6 py-8 text-gray-900 shadow-2xl shadow-black/30 sm:px-10 sm:py-12"
        data-testid="resume-preview-document"
      >
        <header className="resume-preview-header border-b-2 border-gray-900 pb-6">
          <p className="text-xs font-bold tracking-[0.24em] text-blue-500">{t("documentType")}</p>
          <div className="resume-preview-header-content mt-4 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                {document.name.trim() ? document.name : document.title.trim() || t("documentType")}
              </h1>
              <p className="mt-2 max-w-xl text-base leading-6 text-gray-700">{document.title}</p>
            </div>
            <dl className="resume-preview-contact shrink-0 space-y-1 text-sm text-gray-700 sm:text-right">
              <div>
                <dt className="sr-only">{t("email")}</dt>
                <dd>{contact.email}</dd>
              </div>
              <div>
                <dt className="sr-only">{t("phone")}</dt>
                <dd>{contact.phone}</dd>
              </div>
            </dl>
          </div>
        </header>

        <section className="resume-preview-summary border-b border-gray-300 py-6">
          <h2 className="text-sm font-bold uppercase tracking-[0.16em] text-blue-500">
            {t("summary")}
          </h2>
          <div className="mt-3 space-y-2 text-sm leading-6 text-gray-700">
            {introduction.map(summary => (
              <p key={summary}>{summary}</p>
            ))}
          </div>
        </section>

        <section className="resume-preview-experience py-6">
          <div className="flex items-baseline justify-between gap-4 border-b border-gray-300 pb-3">
            <h2 className="text-sm font-bold uppercase tracking-[0.16em] text-blue-500">
              {t("experience")}
            </h2>
            {totalExperience && (
              <p className="text-xs text-gray-600">
                {t("totalExperience", { value: totalExperience })}
              </p>
            )}
          </div>

          <div className="divide-y divide-gray-300">
            {document.careers.map(career => {
              const ProjectHeading = career.company.trim() ? "h4" : "h3";
              // README와 같은 기준으로 마지막 기술 목록 줄을 성과에서 떼어 낸다.
              const achievementParts = career.achievement
                ? splitCareerAchievement(career.achievement)
                : null;
              const achievement = achievementParts ? achievementParts.summary : career.achievement;
              return (
                <section
                  key={career.id}
                  className="resume-preview-career py-5 first:pt-4 last:pb-0"
                >
                  <div className="resume-preview-career-heading flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                    <div>
                      {career.company.trim() && (
                        <h3 className="text-base font-bold text-gray-900">{career.company}</h3>
                      )}
                      <p className="mt-1 text-sm font-medium text-gray-700">{career.role}</p>
                    </div>
                    <p className="shrink-0 text-sm text-gray-600">{career.period}</p>
                  </div>

                  <div className="mt-4 space-y-5">
                    {career.projects.map(project => {
                      const { descriptions } = project;
                      const DescriptionHeading = project.title.trim()
                        ? ProjectHeading === "h4"
                          ? "h5"
                          : "h4"
                        : ProjectHeading;

                      return (
                        <article key={project.id} className="resume-preview-project">
                          {project.title.trim() && (
                            <ProjectHeading className="text-sm font-bold text-gray-900">
                              {project.title}
                            </ProjectHeading>
                          )}
                          {project.period && (
                            <p className="mt-1 text-xs text-gray-600">{project.period}</p>
                          )}

                          <div className="mt-3 space-y-4">
                            {descriptions.map((description, descriptionIndex) => (
                              <section
                                key={`${description.subtitle}-${descriptionIndex}`}
                                className="resume-preview-description"
                              >
                                {description.subtitle.trim() && (
                                  <DescriptionHeading className="text-sm font-medium text-gray-800">
                                    {description.subtitle}
                                  </DescriptionHeading>
                                )}
                                {description.detail && (
                                  <p className="mt-2 text-sm leading-6 text-gray-700">
                                    {description.detail}
                                  </p>
                                )}
                                {description.skills && (
                                  <p className="mt-2 text-xs leading-5 text-gray-600">
                                    <span className="font-semibold text-gray-700">
                                      {tDescription("techStack")}
                                    </span>{" "}
                                    {description.skills}
                                  </p>
                                )}
                                {description.tasks && description.tasks.length > 0 && (
                                  <ul className="mt-2 space-y-1.5 text-sm leading-6 text-gray-700">
                                    {description.tasks.map(task => (
                                      <li key={task} className="flex gap-2">
                                        <span
                                          className="mt-2.5 size-1 shrink-0 rounded-full bg-blue-400"
                                          aria-hidden="true"
                                        />
                                        <span>
                                          <InlineCodeText text={task} />
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                                {description.achievement && (
                                  <div className="mt-3 border-l-2 border-blue-400 bg-blue-50 px-3 py-2">
                                    <p className="text-xs font-semibold text-blue-700">
                                      {tAchievement("label")}
                                    </p>
                                    <p className="mt-1 whitespace-pre-line text-sm leading-6 text-gray-700">
                                      {description.achievement}
                                    </p>
                                  </div>
                                )}
                              </section>
                            ))}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {achievement && (
                    <div className="mt-4 border-l-2 border-blue-400 bg-blue-50 px-3 py-2">
                      <p className="text-xs font-semibold text-blue-700">{tAchievement("label")}</p>
                      <p className="mt-1 whitespace-pre-line text-sm leading-6 text-gray-700">
                        {achievement}
                      </p>
                    </div>
                  )}
                  {achievementParts && achievementParts.skills.length > 0 && (
                    <p
                      className="mt-3 text-xs leading-5 text-gray-600"
                      data-testid="resume-preview-career-skills"
                    >
                      <span className="font-semibold text-gray-700">
                        {tDescription("techStack")}
                      </span>{" "}
                      {achievementParts.skills.join(", ")}
                    </p>
                  )}
                </section>
              );
            })}
          </div>
        </section>

        {(document.education.length > 0 || document.certifications.length > 0) && (
          <section className="border-t border-gray-300 py-6">
            <h2 className="text-sm font-bold uppercase tracking-[0.16em] text-blue-500">
              {tProfile("education")}
            </h2>
            {document.education.map(education => (
              <div
                key={`${education.school}-${education.period}`}
                className="mt-4 flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
              >
                <div>
                  {education.school.trim() && (
                    <h3 className="text-sm font-bold text-gray-900">{education.school}</h3>
                  )}
                  {education.status && (
                    <p className="mt-1 text-xs text-gray-600">{education.status}</p>
                  )}
                  {education.major && (
                    <p className="mt-2 text-sm leading-6 text-gray-700">{education.major}</p>
                  )}
                </div>
                {education.period && (
                  <p className="shrink-0 text-sm text-gray-600">{education.period}</p>
                )}
              </div>
            ))}
            {document.certifications.map(certification => (
              <div
                key={certification.name}
                className="mt-4 flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-6"
              >
                <div>
                  {certification.name.trim() && (
                    <h3 className="text-sm font-bold text-gray-900">{certification.name}</h3>
                  )}
                  <ul className="mt-2 text-sm leading-6 text-gray-700">
                    {certification.details.map(detail => (
                      <li key={detail} className="flex gap-2">
                        <span
                          className="mt-2.5 size-1 shrink-0 rounded-full bg-blue-400"
                          aria-hidden="true"
                        />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="shrink-0 text-sm text-gray-600">{certification.date}</p>
              </div>
            ))}
          </section>
        )}

        {document.links.length > 0 && (
          <section className="border-t border-gray-300 py-6">
            <h2 className="text-sm font-bold uppercase tracking-[0.16em] text-blue-500">
              {tProfile("links")}
            </h2>
            <ul className="mt-4 space-y-1 text-sm leading-6">
              {document.links.map(url => (
                <li key={url}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-gray-700 underline"
                  >
                    {url}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="border-t border-gray-300 pt-4 text-xs text-gray-600">
          {t("updatedAt", { date: document.lastUpdated })}
        </footer>
      </article>

      <div>
        {careerDetails.map(detail => (
          <article
            key={detail.slug}
            className="resume-preview-career-detail-document mx-auto w-full max-w-[210mm] bg-beige-400 px-6 py-8 text-gray-900 sm:px-10 sm:py-12"
            data-testid="resume-preview-career-detail-document"
          >
            <header className="border-b-2 border-gray-900 pb-6">
              <p className="text-xs font-bold tracking-[0.24em] text-blue-500">
                {tResume("viewDescription")}
              </p>
              <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">{detail.title}</h1>
              {(detail.startDate || detail.endDate) && (
                <p className="mt-2 text-sm text-gray-600">
                  {detail.startDate} {detail.endDate ? `- ${detail.endDate}` : ""}
                </p>
              )}
            </header>

            <div className="resume-preview-career-detail-content mt-6 text-sm leading-6 text-gray-700 [&_h2]:mt-6 [&_h2]:border-b [&_h2]:border-gray-300 [&_h2]:pb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-gray-900 [&_li]:list-disc [&_p]:mt-3 [&_strong]:font-semibold [&_strong]:text-gray-900 [&_ul]:mt-3 [&_ul]:space-y-1.5 [&_ul]:pl-5">
              <MDXRemote source={detail.content} />
            </div>
          </article>
        ))}
      </div>
    </main>
  );
};

export default ResumePreviewPage;
