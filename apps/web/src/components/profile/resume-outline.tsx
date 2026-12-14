import { useEffect, useState } from "react";
import { ChevronDown, Hash } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ResumeDocument } from "@/services/resume-service";
import styles from "./profile.module.css";

interface OutlineProps {
  resume: ResumeDocument;
  sections: { id: string; label: string }[];
}

export const ResumeOutline = ({ resume, sections }: OutlineProps) => {
  const t = useTranslations();
  const [active, setActive] = useState("profile");
  const { careers } = resume;

  useEffect(() => {
    const root = document.getElementById("main-scroll-container");
    if (!root) return;
    const targets = root.querySelectorAll<HTMLElement>(
      "[data-outline], #profile, section[aria-labelledby]",
    );
    const update = () => {
      const threshold = root.getBoundingClientRect().top + Math.min(150, root.clientHeight / 3);
      let current = "profile";
      targets.forEach(target => {
        if (target.id && target.getBoundingClientRect().top <= threshold) current = target.id;
      });
      if (
        root.scrollHeight > root.clientHeight &&
        root.scrollTop + root.clientHeight >= root.scrollHeight - 2
      ) {
        current = targets[targets.length - 1]?.id || current;
      }
      setActive(current);
    };
    const observer = new ResizeObserver(update);
    observer.observe(root);
    targets.forEach(target => observer.observe(target));
    root.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      root.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [resume]);
  const entry = (id: string, label: string) => (
    <a key={id} href={"#" + id} aria-current={active === id ? "location" : undefined}>
      <Hash />
      {label}
    </a>
  );
  return (
    <nav className={styles.outline} aria-label={t("readmePage.outline")}>
      <div className={styles.outlineTitle}>
        <ChevronDown />
        {t("readmePage.outline")}
      </div>
      {entry("profile", resume.name.trim() || t("resumePreview.summary"))}
      {careers.length > 0 && (
        <>
          <a href="#experience" className={styles.outlineGroup}>
            <ChevronDown />
            <Hash />
            {t("resumePreview.experience")}
          </a>
          <div className={styles.entries}>
            {careers.map((career, i) => {
              const name = career.company.trim() || career.role || career.period;
              const repeated = careers.some(
                (other, index) => index !== i && other.company === career.company,
              );
              return entry(
                "career_" + i,
                repeated ? `${name} · ${career.period.slice(0, 4)}` : name,
              );
            })}
          </div>
        </>
      )}
      {sections.map(({ id, label }) => entry(id, label))}
    </nav>
  );
};
