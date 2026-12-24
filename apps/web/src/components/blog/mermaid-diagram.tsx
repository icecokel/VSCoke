"use client";

import { useId, useLayoutEffect, useState } from "react";
import { PreBlock } from "@/components/blog/pre-block";

interface MermaidDiagramProps {
  chart: string;
  description: string;
}

// 글을 다시 열 때마다 원문 코드를 먼저 그렸다가 그림으로 바꾸면 높이가 달라져 읽던 위치가 밀린다.
// 한 번 그린 그림은 기억해 두고 다음에는 첫 화면부터 그림으로 그린다.
const renderedSvgs = new Map<string, string>();

const readThemeVariables = () => {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return {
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
  };
};

export const MermaidDiagram = ({ chart, description }: MermaidDiagramProps) => {
  const [svg, setSvg] = useState<string>();
  const diagramId = useId().replaceAll(":", "");

  // 기억해 둔 그림은 화면에 그리기 전에 넣어야 원문 코드가 비치지 않는다. 서버가 그린 HTML과 달라지지
  // 않도록 첫 렌더가 아닌 layout effect에서 넣는다.
  useLayoutEffect(() => {
    const themeVariables = readThemeVariables();
    // 색과 글꼴이 다르면 그림도 다르다. 언어에 따라 달라지는 글꼴과 본문도 여기에 들어 있다.
    const cacheKey = JSON.stringify([chart, themeVariables]);
    const cached = renderedSvgs.get(cacheKey);
    if (cached) {
      setSvg(cached);
      return;
    }

    let isCancelled = false;

    void import("mermaid")
      .then(async ({ default: mermaid }) => {
        mermaid.initialize({
          startOnLoad: false,
          theme: "base",
          themeVariables,
          flowchart: { useMaxWidth: false },
          sequence: { useMaxWidth: false },
          securityLevel: "strict",
        });
        const rendered = await mermaid.render(`mermaid-${diagramId}`, chart);

        // 글꼴을 다 받기 전에 잰 그림은 글자와 상자가 어긋날 수 있어, 다음에 다시 그리도록 기억하지 않는다.
        if (document.fonts.status === "loaded") renderedSvgs.set(cacheKey, rendered.svg);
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
