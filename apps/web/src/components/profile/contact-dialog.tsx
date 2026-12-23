import { useTranslations } from "next-intl";
import { Copy, Mail, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ResumeDocument } from "@/services/resume-service";
import styles from "./profile.module.css";

export const ContactDialog = ({ contact }: { contact: ResumeDocument["contact"] }) => {
  const t = useTranslations();
  const copyPhone = async () => {
    try {
      await navigator.clipboard.writeText(contact.phone);
      toast.success(t("readmePage.copied"));
    } catch {
      toast.error(t("readmePage.copyFailed"));
    }
  };
  if (!contact.email && !contact.phone) return null;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className={styles.primary}>
          <Mail />
          {t("readmePage.contact")}
        </Button>
      </DialogTrigger>
      <DialogContent closeLabel={t("common.close")} className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("profile.proposalTitle")}</DialogTitle>
          <DialogDescription>{t("profile.proposalDescription")}</DialogDescription>
        </DialogHeader>
        {/* aria-label은 보이는 값을 덮어쓰므로 동작 문구 뒤에 값을 넣어 함께 낭독되게 한다. */}
        {contact.email && (
          <Button asChild>
            <a
              href={`mailto:${contact.email}`}
              aria-label={`${t("profile.sendEmail")}: ${contact.email}`}
              className="min-w-0"
            >
              <Mail />
              <span className="truncate">{contact.email}</span>
            </a>
          </Button>
        )}
        {contact.phone && (
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" className="flex-1">
              <a
                href={`tel:${contact.phone}`}
                aria-label={`${t("profile.call")}: ${contact.phone}`}
              >
                <Phone />
                {contact.phone}
              </a>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={t("profile.copyPhone")}
              onClick={copyPhone}
            >
              <Copy />
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
