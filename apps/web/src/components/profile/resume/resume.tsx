"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getResumeProjectAnchorIds } from "@/features/resume/lib/project-anchor";
import {
  getReadmeEntryId,
  readReadmeReturnState,
  saveReadmeViewState,
} from "@/features/resume/lib/readme-view-state";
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
  const [returnScrollTop, setReturnScrollTop] = useState<number | null>(null);
  const isTracking = useRef(false);
  const all = projectIds.flat();
  const expanded = open.length === all.length && folded.length === 0;

  // 아래 effect가 복원 여부를 정한 뒤부터 저장한다. 그 전의 초기값이 떠날 때의 기록을 덮어쓰면 안 된다.
  useEffect(() => {
    if (!isTracking.current) return;
    saveReadmeViewState(getReadmeEntryId(), { openProjects: open, foldedCareers: folded });
  }, [open, folded]);

  // 복원한 펼침 상태가 그려져 높이가 정해진 뒤에 보던 위치로 옮긴다.
  useLayoutEffect(() => {
    const root = document.getElementById("main-scroll-container");
    if (root && returnScrollTop !== null) root.scrollTop = returnScrollTop;
  }, [returnScrollTop]);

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
    // 뒤로·앞으로 이동으로 돌아오면 해시보다 떠날 때의 화면을 우선한다.
    const returnState = readReadmeReturnState();
    if (returnState) {
      const projects = projectIds.flat();
      setOpen(returnState.openProjects.filter(id => projects.includes(id)));
      setFolded(returnState.foldedCareers);
      setReturnScrollTop(returnState.scrollTop);
    } else if (window.location.hash) {
      // 해시가 없는 첫 진입에서는 hydration 전에 사용자가 이동한 위치를 유지한다.
      restore();
    }

    const path = `${window.location.pathname}${window.location.search}`;
    let position: { entryId: string | null; scrollTop: number } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const savePosition = (hasLeftDocument = false) => {
      clearTimeout(timer);
      timer = undefined;
      if (position) {
        saveReadmeViewState(position.entryId, { scrollTop: position.scrollTop }, hasLeftDocument);
      }
    };
    const handleScroll = () => {
      // 다른 화면으로 넘어가는 중에 생기는 스크롤은 이 문서에서 보던 위치가 아니다.
      if (`${window.location.pathname}${window.location.search}` !== path) return;
      position = { entryId: getReadmeEntryId(), scrollTop: root.scrollTop };
      timer ??= setTimeout(savePosition, 150);
    };
    const handlePageHide = () => {
      position ??= { entryId: getReadmeEntryId(), scrollTop: root.scrollTop };
      savePosition(true);
    };
    root.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("pagehide", handlePageHide);
    isTracking.current = true;
    return () => {
      isTracking.current = false;
      savePosition();
      root.removeEventListener("scroll", handleScroll);
      window.removeEventListener("pagehide", handlePageHide);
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
