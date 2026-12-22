"use client";

import { useEffect, useId, useState } from "react";
import { PreBlock } from "@/components/blog/pre-block";

interface MermaidDiagramProps {
  chart: string;
  description: string;
}

export const MermaidDiagram = ({ chart, description }: MermaidDiagramProps) => {
  const [svg, setSvg] = useState<string>();
  const diagramId = useId().replaceAll(":", "");

  useEffect(() => {
    let isCancelled = false;

    void import("mermaid")
      .then(async ({ default: mermaid }) => {
        const style = getComputedStyle(document.documentElement);
        const token = (name: string) => style.getPropertyValue(name).trim();
        mermaid.initialize({
          startOnLoad: false,
          theme: "base",
          themeVariables: {
            darkMode: document.documentElement.classList.contains("dark"),
            background: token("--background"),
            primaryColor: token("--card"),
            primaryTextColor: token("--foreground"),
            primaryBorderColor: token("--muted-foreground"),
            secondaryColor: token("--muted"),
            secondaryTextColor: token("--foreground"),
            tertiaryColor: token("--background"),
            tertiaryTextColor: token("--foreground"),
            lineColor: token("--muted-foreground"),
            textColor: token("--foreground"),
            edgeLabelBackground: token("--card"),
            clusterBkg: token("--background"),
            clusterBorder: token("--border"),
            fontFamily: style.fontFamily,
          },
          flowchart: { useMaxWidth: false },
          sequence: { useMaxWidth: false },
          securityLevel: "strict",
        });
        const rendered = await mermaid.render(`mermaid-${diagramId}`, chart);

        if (!isCancelled) setSvg(rendered.svg);
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, [chart, diagramId]);

  if (!svg) {
    return (
      <PreBlock variant="article" language="mermaid" aria-label={description}>
        {chart}
      </PreBlock>
    );
  }

  return (
    // mermaid는 본문 밖에서 노드 크기를 재므로 본문의 줄바꿈 규칙을 물려받으면 긴 낱말이 잘린다.
    // 인쇄할 때 페이지 색은 밝게 바뀌지만 그림은 이미 어두운 색으로 그려져 있어 dark를 유지한다.
    <div
      aria-label={description}
      className="dark my-7 max-w-full overflow-x-auto rounded-xl border border-border bg-card p-4 wrap-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-6 [&_svg]:mx-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
      role="img"
      tabIndex={0}
      data-blog-speech-exclude
    />
  );
};
