"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getResumeProjectAnchorIds } from "@/features/resume/lib/project-anchor";
import type { ResumeDocument } from "@/services/resume-service";
import { CareerSection } from "./career-section";
import styles from "../profile.module.css";

const toggle = (items: string[], id: string) =>
  items.includes(id) ? items.filter(item => item !== id) : [...items, id];

const Resume = ({ document: resume }: { document: ResumeDocument }) => {
  const t = useTranslations();
  const { careers } = resume;
  const projectIds = useMemo(() => getResumeProjectAnchorIds(resume), [resume]);
  const [open, setOpen] = useState<string[]>([]);
  const [folded, setFolded] = useState<string[]>([]);
  const all = projectIds.flat();
  const expanded = open.length === all.length && folded.length === 0;

  useEffect(() => {
    const root = document.getElementById("main-scroll-container");
    if (!root) return;
    let frame = 0;
    const restore = () => {
      cancelAnimationFrame(frame);
      let id: string;
      try {
        id = decodeURIComponent(window.location.hash.slice(1));
      } catch {
        root.scrollTop = 0;
        return;
      }
      const target = document.getElementById(id);
      if (!target || !root.contains(target)) {
        root.scrollTop = 0;
        return;
      }
      // 회사 링크는 해당 경력 전체를, 검색 링크는 선택한 프로젝트만 펼친 뒤 위치를 복원한다.
      const careerIndex = projectIds.findIndex(
        (group, index) => id === "career_" + index || group.includes(id),
      );
      if (careerIndex >= 0) {
        const careerId = "career_" + careerIndex;
        setFolded(previous => previous.filter(item => item !== careerId));
        const reveal = id === careerId ? projectIds[careerIndex] : [id];
        setOpen(previous => [...new Set([...previous, ...reveal])]);
      }
      frame = requestAnimationFrame(() => {
        root.scrollTop +=
          target.getBoundingClientRect().top - root.getBoundingClientRect().top - 16;
      });
    };
    window.addEventListener("hashchange", restore);
    // 해시가 없는 첫 진입에서는 hydration 전에 사용자가 이동한 위치를 유지한다.
    if (window.location.hash) restore();
    return () => {
      window.removeEventListener("hashchange", restore);
      cancelAnimationFrame(frame);
    };
  }, [projectIds]);
  if (!careers.length) return null;
  return (
    <section id="experience">
      <div className={styles.sectionTitle}>
        <h2>
          <span aria-hidden="true">## </span>
          {t("resumePreview.experience")}
        </h2>
        {all.length > 0 && (
          <Button
            variant="ghost"
            className={styles.more}
            aria-expanded={expanded}
            onClick={() => {
              setFolded([]);
              setOpen(expanded ? [] : all);
            }}
          >
            {expanded ? <ChevronsDownUp /> : <ChevronsUpDown />}
            {t(expanded ? "readmePage.collapse" : "readmePage.expand")}
          </Button>
        )}
      </div>
      {careers.map((career, index) => {
        const id = "career_" + index;
        return (
          <CareerSection
            key={id}
            id={id}
            careerData={career}
            projectIds={projectIds[index]}
            resumeKey={resume.key}
            folded={folded.includes(id)}
            onToggle={() => setFolded(prev => toggle(prev, id))}
            openProjects={open}
            onToggleProject={projectId => setOpen(prev => toggle(prev, projectId))}
          />
        );
      })}
    </section>
  );
};

export default Resume;
