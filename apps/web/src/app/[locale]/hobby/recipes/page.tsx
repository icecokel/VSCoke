import { createShareMetadata } from "@/lib/share-metadata";
import { cache } from "react";
import { getTranslations } from "next-intl/server";
import { RecipeBrowser } from "@/features/hobby/components/recipe-browser";
import { getRecipes } from "@/services/recipe-service";

export const dynamic = "force-dynamic";

const loadRecipes = cache(getRecipes);

interface RecipesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ recipe?: string | string[] }>;
}

export const generateMetadata = async ({ params, searchParams }: RecipesPageProps) => {
  const { locale } = await params;
  const { recipe } = await searchParams;
  const id = Array.isArray(recipe) ? recipe[0] : recipe;
  const selected = id ? (await loadRecipes())?.find(item => item.id === id) : undefined;
  const t = await getTranslations({ locale, namespace: "hobby.recipes" });
  // 검색어는 공유 카드 주소에서 빼고 실제로 열 수 있는 레시피만 보존한다.
  const url =
    `/${locale}/hobby/recipes` +
    (selected ? `?${new URLSearchParams({ recipe: selected.id })}` : "");
  if (selected?.id === "fbaba249-172c-5b5d-9751-3dec686199df")
    return createShareMetadata({ locale, url, card: "butadon" });
  return createShareMetadata({
    locale,
    url,
    card: "home",
    title: selected?.name ?? t("title"),
    description: t("description"),
  });
};

export default async function HobbyRecipesPage() {
  const recipes = await loadRecipes();

  return <RecipeBrowser recipes={recipes ?? []} hasLoadedRecipes={recipes !== null} />;
}
