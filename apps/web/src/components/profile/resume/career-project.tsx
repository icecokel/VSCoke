"use client";

import { ArrowUpRight, ChevronRight, FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { resumePath } from "@/features/resume/lib/resume-selection";
import { useCustomRouter } from "@/hooks/use-custom-router";
import DescriptionItem from "./description-item";
import type { ResumeProjectData } from "./types";
import styles from "../profile.module.css";

interface CareerProjectProps {
  projectData: ResumeProjectData;
  projectId: string;
  resumeKey: string;
  heading: "h2" | "h3";
  isOpen: boolean;
  onToggle: () => void;
}

export const CareerProject = ({
  projectData: project,
  projectId,
  resumeKey,
  heading: Heading,
  isOpen,
  onToggle,
}: CareerProjectProps) => {
  const t = useTranslations("resume");
  const router = useCustomRouter();
  const { fileRef, title, descriptions } = project;
  const descriptionHeading = title.trim() ? (Heading === "h2" ? "h3" : "h4") : Heading;
  const canFold = !!title.trim() && descriptions.length > 0;
  return (
    <article id={projectId}>
      <header>
        {title.trim() && (
          <Heading>
            {canFold ? (
              <Button
                variant="ghost"
                className={styles.row}
                aria-expanded={isOpen}
                aria-controls={projectId + "-body"}
                onClick={onToggle}
              >
                <ChevronRight />
                <FileText />
                {title}
              </Button>
            ) : (
              title
            )}
          </Heading>
        )}
        {fileRef && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={styles.more}
            onClick={() => router.push(resumePath(`/resume/${fileRef}`, resumeKey), { title })}
          >
            {t("viewDescription")}
            <ArrowUpRight />
          </Button>
        )}
      </header>
      {project.period && <p className={styles.period}>{project.period}</p>}
      <div id={projectId + "-body"} hidden={canFold && !isOpen} className={styles.detail}>
        {descriptions.map((description, index) => (
          <DescriptionItem key={index} description={description} heading={descriptionHeading} />
        ))}
      </div>
    </article>
  );
};
