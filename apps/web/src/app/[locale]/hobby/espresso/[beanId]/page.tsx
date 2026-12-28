import { createShareMetadata } from "@/lib/share-metadata";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { HistoryDocumentTitle } from "@/components/history-tabs/history-document-title";
import { EspressoLogView } from "@/features/hobby/components/espresso-log-view";
import { getEspressoBeanById } from "@/services/espresso-history-service";

interface HobbyEspressoBeanPageProps {
  params: Promise<{
    locale: string;
    beanId: string;
  }>;
}

export const dynamic = "force-dynamic";

const getBean = cache(getEspressoBeanById);

export const generateMetadata = async ({
  params,
}: HobbyEspressoBeanPageProps): Promise<Metadata> => {
  const { locale, beanId } = await params;
  const bean = await getBean(beanId);
  if (!bean) return {};
  const card =
    beanId === "bean-fritz-jal-doeeo-gasina"
      ? "fritz"
      : beanId === "bean-momos-espresso-chocolat"
        ? "momos"
        : undefined;
  return {
    title: bean.name,
    ...createShareMetadata({
      locale,
      ...(card ? { card } : { card: "home", title: bean.name, description: bean.roaster }),
    }),
  };
};

export default async function HobbyEspressoBeanPage({ params }: HobbyEspressoBeanPageProps) {
  const { beanId } = await params;
  const bean = await getBean(beanId);

  if (!bean) {
    notFound();
  }

  return (
    <>
      <HistoryDocumentTitle path={`/hobby/espresso/${beanId}`} title={bean.name} />
      <EspressoLogView bean={bean} />
    </>
  );
}
