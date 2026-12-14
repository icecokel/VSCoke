"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-mobile";
import { useRouter } from "@/i18n/navigation";
import { resumePath } from "@/features/resume/lib/resume-selection";
import { trackResumeRagChatOpened } from "../lib/resume-rag-chat-analytics";

const mobileChatHintStorageKey = "vscoke.resumeRag.mobileChatHintShown";
const mobileChatHintDuration = 3000;

interface QuestionTriggerProps {
  resumeKey: string;
  className: string;
}

export const ReadmeQuestionTrigger = ({ resumeKey, className }: QuestionTriggerProps) => {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const isMobile = useIsMobile();
  const [isMobileChatHintVisible, setIsMobileChatHintVisible] = useState(false);
  useEffect(() => {
    if (!isMobile || window.sessionStorage.getItem(mobileChatHintStorageKey)) return;

    window.sessionStorage.setItem(mobileChatHintStorageKey, "true");
    setIsMobileChatHintVisible(true);

    const timeoutId = window.setTimeout(() => {
      setIsMobileChatHintVisible(false);
    }, mobileChatHintDuration);

    return () => window.clearTimeout(timeoutId);
  }, [isMobile]);

  const openQuestion = () => {
    trackResumeRagChatOpened({ entryPoint: "readme", locale });
    if (isMobile) {
      router.push(resumePath("/resume/question", resumeKey));
      return;
    }
    const input = document.getElementById("resume-question");
    input?.scrollIntoView({ block: "center" });
    input?.focus({ preventScroll: true });
  };
  return (
    <Tooltip
      open={isMobile && isMobileChatHintVisible}
      onOpenChange={value => setIsMobileChatHintVisible(isMobile && value)}
    >
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={className}
          data-testid="resume-rag-chat-trigger"
          onClick={openQuestion}
        >
          <MessageCircle />
          {t("readmePage.ask")}
        </Button>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        sideOffset={3}
        className="border border-gray-600 bg-gray-900 py-1 text-blue-100"
        data-testid="resume-rag-mobile-hint"
      >
        {t("resumeRag.readmeEntry.mobileHint")}
      </TooltipContent>
    </Tooltip>
  );
};
