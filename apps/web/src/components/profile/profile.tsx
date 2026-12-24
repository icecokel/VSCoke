"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsLeftRight,
  FileText,
  GitBranch,
  Link2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Avatar from "@/components/base-ui/avatar";
import { CustomLink } from "@/components/custom-link";
import { ShareLinkButton } from "@/components/share/share-link-button";
import { ShareQrDialog } from "@/components/share/share-qr-dialog";
import { Button } from "@/components/ui/button";
import { ReadmeQuestionTrigger } from "@/features/resume-rag/components/readme-question-trigger";
import {
  getReadmeEntryId,
  readReadmeReturnState,
  saveReadmeViewState,
} from "@/features/resume/lib/readme-view-state";
import { resumePath } from "@/features/resume/lib/resume-selection";
import type { ResumeDocument } from "@/services/resume-service";
import { ContactDialog } from "./contact-dialog";
import { ProfileItem } from "./profile-item";
import { ResumeOutline } from "./resume-outline";
import Resume from "./resume/resume";
import styles from "./profile.module.css";

interface ProfileProps {
  document: ResumeDocument;
  children: ReactNode;
}

const Profile = ({ document: resume, children }: ProfileProps) => {
  const t = useTranslations();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (readReadmeReturnState()?.isIntroExpanded) setExpanded(true);
  }, []);
  const { name, title, introduction, careers, education, certifications, personalProjects, links } =
    resume;
  const role =
    resume.key === "pe" || resume.key === "fe" ? t(`readmePage.${resume.key}`) : undefined;
  const sections = [
    {
      id: "personal-projects",
      label: t("resume.personalProjects.title"),
      visible: personalProjects.length > 0,
    },
    {
      id: "education",
      label: t("profile.education"),
      visible: education.length + certifications.length > 0,
    },
    { id: "links", label: t("profile.links"), visible: links.length > 0 },
  ].filter(section => section.visible);
  const projectCount = careers.reduce(
    (total, career) => total + career.projects.length,
    personalProjects.length,
  );
  return (
    <div className={styles.readme} data-testid="resume-readme">
      <div className={styles.bar}>
        <div className={styles.breadcrumb}>
          <span>{t("readmePage.workspace")}</span>
          <ChevronRight />
          <FileText />
          {t("historyTabs.readmeTitle")}
          {name.trim() && (
            <span>
              <ChevronRight />
              {name}
            </span>
          )}
        </div>
        <div className={styles.tools}>
          <Button asChild variant="ghost" className={styles.tool}>
            <CustomLink
              href={resumePath("/resume/preview", resume.key)}
              title={t("resumePreview.metaTitle")}
              aria-label={t("resumePreview.openPreview")}
            >
              <FileText />
              <span>{t("resumePreview.openPreview")}</span>
            </CustomLink>
          </Button>
          <ShareLinkButton title={title} iconOnly className={styles.tool} />
          <ShareQrDialog triggerClassName={styles.tool} triggerLabelClassName="sr-only" />
        </div>
      </div>
      <div className={styles.inner}>
        <div className={styles.body}>
          <header className={styles.profile} id="profile">
            <div className={styles.identity}>
              <Avatar src="profile-image.jpg" alt={name} size={168} className={styles.avatar} />
              <div>
                {name.trim() && title.trim() && (
                  <strong>
                    <span aria-hidden="true"># </span>
                    {name}
                  </strong>
                )}
                {role && <span>{role}</span>}
              </div>
              <h1>{title.trim() || name.trim() || t("resumePreview.documentType")}</h1>
            </div>
            {introduction.length > 0 && (
              <div className={styles.intro}>
                <div id="introduction">
                  {introduction.slice(0, expanded ? undefined : 2).map((line, index) => (
                    <p key={index}>{line}</p>
                  ))}
                </div>
                {introduction.length > 2 && (
                  <Button
                    variant="ghost"
                    className={styles.more}
                    aria-expanded={expanded}
                    aria-controls="introduction"
                    onClick={() => {
                      setExpanded(!expanded);
                      saveReadmeViewState(getReadmeEntryId(), { isIntroExpanded: !expanded });
                    }}
                  >
                    {t(expanded ? "readmePage.less" : "readmePage.more")}
                    <ChevronDown />
                  </Button>
                )}
              </div>
            )}
            <div className={styles.actions}>
              <ContactDialog contact={resume.contact} />
              <ReadmeQuestionTrigger resumeKey={resume.key} className={styles.ask} />
            </div>
          </header>
          <Resume document={resume} />
          {sections.map(({ id, label }) => (
            <ProfileItem key={id} id={id} title={label}>
              {id === "personal-projects" &&
                personalProjects.map(project => (
                  <article key={project.id}>
                    {project.title.trim() && <h3>{project.title}</h3>}
                    <p>{project.description}</p>
                    <CustomLink href={resumePath(`/resume/${project.fileRef}`, resume.key)}>
                      {t("resume.personalProjects.viewDescription")}
                      <ChevronRight />
                    </CustomLink>
                  </article>
                ))}
              {id === "education" && (
                <>
                  {education.map(item => (
                    <article key={item.school + item.period}>
                      {item.school.trim() && <h3>{item.school}</h3>}
                      {item.period && <span>{item.period}</span>}
                      {item.status && <p>{item.status}</p>}
                      {item.major && <p>{item.major}</p>}
                    </article>
                  ))}
                  {certifications.map(item => (
                    <article key={item.name + item.date}>
                      {item.name.trim() && <h3>{item.name}</h3>}
                      <span>{item.date}</span>
                      <ul>
                        {item.details.map(detail => (
                          <li key={detail}>{detail}</li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </>
              )}
              {id === "links" &&
                links.map(url => (
                  <div key={url}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      <Link2 />
                      {url}
                    </a>
                  </div>
                ))}
            </ProfileItem>
          ))}
          {children}
        </div>
        <ResumeOutline resume={resume} sections={sections} />
      </div>
      <footer className={styles.status}>
        <span>
          <GitBranch />
          {t("readmePage.branch")}
        </span>
        {resume.lastUpdated && (
          <span>
            <Check />
            {t("readmePage.updated", { date: resume.lastUpdated })}
          </span>
        )}
        <span className={styles.roles}>{t("readmePage.roles", { count: careers.length })}</span>
        <span>{t("readmePage.projects", { count: projectCount })}</span>
        <span className={styles.encoding}>{t("readmePage.encoding")}</span>
        <span>
          <ChevronsLeftRight />
          {t("readmePage.language")}
        </span>
      </footer>
    </div>
  );
};

export default Profile;
