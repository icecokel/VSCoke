import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { HistoryDocumentTitle } from "@/components/history-tabs/history-document-title";
import { EspressoLogView } from "@/features/hobby/components/espresso-log-view";
import { getEspressoBeanById } from "@/services/espresso-history-service";

interface HobbyEspressoBeanPageProps {
  params: Promise<{
    beanId: string;
  }>;
}

export const dynamic = "force-dynamic";

const getBean = cache(getEspressoBeanById);

export const generateMetadata = async ({
  params,
}: HobbyEspressoBeanPageProps): Promise<Metadata> => {
  const bean = await getBean((await params).beanId);
  return bean ? { title: bean.name } : {};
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
