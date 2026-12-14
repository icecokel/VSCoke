"use client";

import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import AchievementBox from "./achievement-box";
import { CareerProject } from "./career-project";
import type { ResumeCareerData } from "./types";
import styles from "../profile.module.css";

interface CareerSectionProps {
  careerData: ResumeCareerData;
  id: string;
  resumeKey: string;
  projectIds: string[];
  openProjects: string[];
  folded: boolean;
  onToggle: () => void;
  onToggleProject: (id: string) => void;
}

const CareerSummary = ({ text }: { text: string }) => {
  const t = useTranslations("readmePage");
  // 공개 문서의 마지막 기술 목록만 분리하고 일반 성과 문단은 원문 그대로 표시한다.
  const match = /(?:^|\n)(?:기술|技術|Tech)\s*[:：][ \t]*([^\n]+)$/u.exec(text.trim());
  if (!match) return <AchievementBox achievement={text} />;
  const summary = text.trim().slice(0, match.index).trim();
  const skills = match[1]
    .split(",")
    .map(item => item.trim())
    .filter(Boolean);
  return (
    <>
      {summary && <p className={styles.summary}>{summary}</p>}
      <div className={styles.skills}>
        {skills.slice(0, 5).map((skill, index) => (
          <span key={index}>{skill}</span>
        ))}
        {skills.length > 5 && (
          <details>
            <summary aria-label={t("moreSkills", { count: skills.length - 5 })}>
              +{skills.length - 5}
            </summary>
            <p>{skills.slice(5).join(" · ")}</p>
          </details>
        )}
      </div>
    </>
  );
};

export const CareerSection = ({
  careerData: career,
  id,
  resumeKey,
  projectIds,
  folded,
  onToggle,
  openProjects,
  onToggleProject,
}: CareerSectionProps) => {
  const hasCompany = !!career.company.trim();
  return (
    <section className={styles.career} id={id} data-outline>
      <header>
        {hasCompany && (
          <h2>
            <Button
              variant="ghost"
              className={styles.fold}
              aria-controls={id + "-work"}
              aria-expanded={!folded}
              onClick={onToggle}
            >
              <ChevronRight />
              {career.company}
            </Button>
          </h2>
        )}
        <span className={styles.role}>{career.role}</span>
        <span className={styles.period}>{career.period}</span>
      </header>
      <div className={styles.work} id={id + "-work"} hidden={folded}>
        {career.achievement && <CareerSummary text={career.achievement} />}
        <div className={styles.rows}>
          {career.projects.map((project, j) => {
            const projectId = projectIds[j];
            return (
              <CareerProject
                key={projectId}
                projectData={project}
                projectId={projectId}
                resumeKey={resumeKey}
                heading={hasCompany ? "h3" : "h2"}
                isOpen={openProjects.includes(projectId)}
                onToggle={() => onToggleProject(projectId)}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
};
