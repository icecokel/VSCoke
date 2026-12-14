import type { ReactNode } from "react";
import styles from "./profile.module.css";

interface ProfileItemProps {
  id: string;
  title: string;
  children: ReactNode;
}

export const ProfileItem = ({ id, title, children }: ProfileItemProps) => (
  <section id={id} className={styles.end} aria-labelledby={id + "-title"}>
    <h2 id={id + "-title"}>
      <span aria-hidden="true">## </span>
      {title}
    </h2>
    {children}
  </section>
);
