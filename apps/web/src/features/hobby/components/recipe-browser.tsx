"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ExternalLink, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { filterRecipes } from "@/features/hobby/lib/recipes";
import type { Recipe } from "@/features/hobby/types/recipe";
import { useTranslations } from "next-intl";

type RecipeBrowserProps = {
  recipes: Recipe[];
  hasLoadedRecipes: boolean;
};

const sourceLabelMap: Record<string, string> = {
  notion: "Notion",
  youtube: "YouTube",
  web: "Web",
};

const RecipeTag = ({ children }: { children: string }) => {
  return (
    <span className="rounded-md border border-gray-700 bg-gray-800 px-2 py-1 text-xs font-medium text-gray-300">
      {children}
    </span>
  );
};

const RecipeListItem = ({
  recipe,
  labels,
  onSelect,
}: {
  recipe: Recipe;
  labels: {
    detailAria: (name: string) => string;
    summary: (recipe: Recipe) => string;
    viewDetail: string;
  };
  onSelect: () => void;
}) => {
  return (
    <button
      type="button"
      data-recipe-id={recipe.id}
      aria-label={labels.detailAria(recipe.name)}
      onClick={onSelect}
      className="group flex min-h-32 w-full cursor-pointer flex-col justify-between rounded-lg border border-gray-700 bg-gray-900 p-4 text-left transition-colors hover:border-blue-300/70 hover:bg-gray-850 focus-visible:border-blue-300 focus-visible:ring-2 focus-visible:ring-blue-300/30 focus-visible:outline-none"
    >
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-gray-100">{recipe.name}</h2>
          {recipe.tags.map(tag => (
            <RecipeTag key={`${recipe.name}-${tag}`}>{tag}</RecipeTag>
          ))}
        </div>
        <p className="mt-3 text-sm leading-6 text-gray-400">{labels.summary(recipe)}</p>
      </div>
      <span className="mt-4 text-sm font-medium text-blue-200 transition-colors group-hover:text-blue-100">
        {labels.viewDetail}
      </span>
    </button>
  );
};

const RecipeDetail = ({
  recipe,
  labels,
  titleRef,
  onBack,
}: {
  recipe: Recipe;
  labels: {
    backToList: string;
    ingredients: string;
    source: (source: string) => string;
    steps: string;
    summary: (recipe: Recipe) => string;
  };
  titleRef: RefObject<HTMLHeadingElement | null>;
  onBack: () => void;
}) => {
  const sourceUrl = recipe.source?.url;
  const sourceLabel = recipe.source
    ? (sourceLabelMap[recipe.source.type] ?? recipe.source.type)
    : null;

  return (
    <article className="rounded-lg border border-gray-700 bg-gray-900 p-5 md:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onBack}
          className="border-gray-600 bg-gray-800 text-gray-100 hover:bg-gray-700 hover:text-white"
        >
          <ArrowLeft className="size-4" />
          {labels.backToList}
        </Button>
        {sourceUrl && (
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="text-gray-300 hover:bg-gray-800 hover:text-white"
          >
            <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" />
              {labels.source(sourceLabel ?? sourceUrl)}
            </a>
          </Button>
        )}
      </div>

      <div className="border-b border-gray-800 pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 ref={titleRef} tabIndex={-1} className="text-2xl font-bold text-gray-50 md:text-3xl">
            {recipe.name}
          </h2>
          {recipe.tags.map(tag => (
            <RecipeTag key={`${recipe.name}-detail-${tag}`}>{tag}</RecipeTag>
          ))}
        </div>
        <p className="mt-3 text-sm text-gray-400">{labels.summary(recipe)}</p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section>
          <h3 className="text-sm font-semibold tracking-wide text-blue-200 uppercase">
            {labels.ingredients}
          </h3>
          <ul className="mt-3 space-y-2">
            {recipe.ingredients.map((ingredient, index) => (
              <li
                key={`${recipe.name}-ingredient-${index}`}
                className="rounded-md border border-gray-800 bg-gray-950 px-3 py-2 text-sm leading-6 text-gray-200"
              >
                {ingredient}
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="text-sm font-semibold tracking-wide text-blue-200 uppercase">
            {labels.steps}
          </h3>
          <ol className="mt-3 space-y-3">
            {recipe.recipe.map((step, index) => (
              <li
                key={`${recipe.name}-step-${index}`}
                className="flex gap-3 text-sm leading-6 text-gray-200"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-blue-300 text-xs font-bold text-white">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </article>
  );
};

export const RecipeBrowser = ({ recipes, hasLoadedRecipes }: RecipeBrowserProps) => {
  const t = useTranslations("hobby.recipes");
  // 상세 선택과 검색어는 이미 받은 목록만으로 그릴 수 있다. Next 라우터로 주소를 바꾸면 매번 서버를
  // 다녀오고 오프라인에서는 화면이 깨지므로 history API를 쓴다. Next가 useSearchParams를 맞춰 준다.
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const recipeId = searchParams.get("recipe");
  const [query, setQuery] = useState(urlQuery);
  const [historyWrite, setHistoryWrite] = useState<(() => void) | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestedQuery = useRef<string | null>(null);

  const filteredRecipes = useMemo(() => filterRecipes(recipes, query), [query, recipes]);
  const selectedRecipe = recipes.find(recipe => recipe.id === recipeId);
  const selectedRecipeId = selectedRecipe?.id ?? null;
  const shownRecipeId = useRef(selectedRecipeId);
  const detailTitleRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isSwitchRequested = useRef(false);
  // next-intl의 pathname에는 언어 접두사가 없어 실제 주소를 기준으로 만든다.
  const getListUrl = (value: string): URL => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    url.searchParams.delete("recipe");
    return url;
  };

  useEffect(() => {
    // 직접 요청한 query의 반영이 늦어져도 그 사이 입력한 검색어는 유지한다.
    if (requestedQuery.current === urlQuery) {
      requestedQuery.current = null;
      return;
    }
    if (searchTimer.current) clearTimeout(searchTimer.current);
    setQuery(urlQuery);
  }, [recipeId, urlQuery]);

  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    },
    [],
  );

  // Next는 history API 연결을 상위 컴포넌트의 effect에서 설치한다. 첫 렌더 직후에는 아직 연결 전일 수 있고,
  // 그때 주소를 바꾸면 Next가 변경을 모르고 history 항목에 둔 복원 정보도 지워진다. 주소 변경을 state에
  // 담으면 React가 앞선 effect를 모두 끝낸 뒤에 실행한다.
  useEffect(() => {
    if (!historyWrite) return;
    historyWrite();
    setHistoryWrite(null);
  }, [historyWrite]);

  useEffect(() => {
    if (!hasLoadedRecipes || recipeId === null || selectedRecipe) return;
    setHistoryWrite(() => () => {
      const url = new URL(window.location.href);
      // 그사이 다른 history 항목으로 옮겨 갔다면 그 항목의 주소는 건드리지 않는다.
      if (url.searchParams.get("recipe") !== recipeId) return;
      url.searchParams.delete("recipe");
      window.history.replaceState(null, "", url);
    });
  }, [hasLoadedRecipes, recipeId, selectedRecipe]);

  // 상세와 목록은 같은 자리를 바꿔 그린다. 누른 버튼이 사라지면 초점이 body로 떨어지고, 목록을 내려 둔
  // 스크롤 위치가 남아 상세가 중간부터 보인다. 그리기 전에 맞춰 중간 화면이 비치지 않게 한다.
  useLayoutEffect(() => {
    const previousId = shownRecipeId.current;
    const isRequested = isSwitchRequested.current;
    shownRecipeId.current = selectedRecipeId;
    isSwitchRequested.current = false;
    // 주소로 바로 연 상세(첫 렌더)에서는 사용자가 옮기지 않은 초점과 스크롤을 건드리지 않는다.
    if (previousId === selectedRecipeId) return;
    // Back·Forward로 바뀔 때 검색창처럼 남아 있는 요소에 초점이 있으면 그대로 둔다. 카드나 "목록으로"를
    // 직접 눌렀다면 옮긴다. Safari는 누른 버튼에 초점을 주지 않아 초점이 사라졌는지로는 알 수 없다.
    const shouldMoveFocus =
      isRequested || !document.activeElement || document.activeElement === document.body;

    if (selectedRecipeId) {
      const title = detailTitleRef.current;
      const detail = title?.closest("article");
      const container = document.getElementById("main-scroll-container");
      if (title && detail && container) {
        const view = container.getBoundingClientRect();
        const offset = detail.getBoundingClientRect().top - view.top;
        // scrollIntoView는 바깥 레이아웃까지 움직일 수 있어 컨테이너만 직접 옮긴다.
        if (offset < 0 || title.getBoundingClientRect().bottom > view.bottom) {
          container.scrollTop += offset;
        }
      }
      if (shouldMoveFocus) title?.focus({ preventScroll: true });
      return;
    }

    if (!shouldMoveFocus) return;
    const list = listRef.current;
    const openedCard = previousId
      ? list?.querySelector<HTMLElement>(`[data-recipe-id="${CSS.escape(previousId)}"]`)
      : null;
    // 열었던 카드가 검색으로 걸러졌으면 첫 카드로, 카드가 없으면 안내 문구로 옮긴다.
    (openedCard ?? list?.querySelector<HTMLElement>("[data-recipe-id]") ?? list)?.focus();
  }, [selectedRecipeId]);

  const emptyMessage = recipes.length === 0 ? t("empty") : t("noResults");
  const labels = {
    backToList: t("backToList"),
    detailAria: (name: string) => t("detailAria", { name }),
    ingredients: t("ingredients"),
    source: (source: string) => t("source", { source }),
    steps: t("steps"),
    summary: (recipe: Recipe) =>
      t("summary", { ingredients: recipe.ingredients.length, steps: recipe.recipe.length }),
    viewDetail: t("viewDetail"),
  };

  const handleSearch = (value: string) => {
    setQuery(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setHistoryWrite(() => () => {
        requestedQuery.current = value;
        window.history.replaceState(null, "", getListUrl(value));
      });
    }, 300);
  };

  const handleSelect = (id: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    isSwitchRequested.current = true;
    setHistoryWrite(() => () => {
      // 상세를 쌓기 전에 입력 중인 검색어를 현재 항목에 확정해 Back으로 돌아갈 목록을 남긴다.
      const listUrl = getListUrl(query);
      if (listUrl.href !== window.location.href) {
        requestedQuery.current = query;
        window.history.replaceState(null, "", listUrl);
      }
      const detailUrl = new URL(listUrl);
      detailUrl.searchParams.set("recipe", id);
      // 목록에서 연 상세만 "목록으로"가 Back과 같은 항목으로 돌아가도록 출처를 함께 남긴다.
      window.history.pushState(
        { recipeListEntry: { listUrl: listUrl.href, detailUrl: detailUrl.href } },
        "",
        detailUrl,
      );
    });
  };

  const handleBack = () => {
    isSwitchRequested.current = true;
    const entry = window.history.state?.recipeListEntry;
    const listUrl = new URL(window.location.href);
    listUrl.searchParams.delete("recipe");
    if (entry?.detailUrl === window.location.href && entry.listUrl === listUrl.href) {
      window.history.back();
    } else {
      setHistoryWrite(() => () => window.history.replaceState(null, "", listUrl));
    }
  };

  return (
    <div className="min-h-full bg-gray-950 text-gray-100">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-6 md:py-8">
        <header className="border-b border-gray-800 pb-5">
          <p className="text-xs font-semibold tracking-[0.18em] text-blue-200 uppercase">
            {t("eyebrow")}
          </p>
          <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-50 md:text-4xl">{t("title")}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-400">{t("description")}</p>
            </div>
            <p className="text-sm font-medium text-gray-300">
              {t("total", { count: recipes.length })}
            </p>
          </div>
        </header>

        <div className="flex flex-col gap-3 rounded-lg border border-gray-800 bg-gray-900/70 p-3 md:flex-row md:items-center">
          <label className="relative block flex-1">
            <span className="sr-only">{t("searchLabel")}</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
            <Input
              type="search"
              role="searchbox"
              aria-label={t("searchLabel")}
              value={query}
              onChange={event => handleSearch(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className="border-gray-700 bg-gray-950 pl-9 text-gray-100 placeholder:text-gray-400"
            />
          </label>
          <div className="text-sm text-gray-400">
            {query
              ? t("resultCount", { count: filteredRecipes.length })
              : t("displayCount", { count: filteredRecipes.length })}
          </div>
        </div>

        {selectedRecipe ? (
          <RecipeDetail
            recipe={selectedRecipe}
            labels={labels}
            titleRef={detailTitleRef}
            onBack={handleBack}
          />
        ) : filteredRecipes.length > 0 ? (
          <div ref={listRef} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filteredRecipes.map(recipe => (
              <RecipeListItem
                key={recipe.id}
                recipe={recipe}
                labels={labels}
                onSelect={() => handleSelect(recipe.id)}
              />
            ))}
          </div>
        ) : (
          <div
            ref={listRef}
            tabIndex={-1}
            className="rounded-lg border border-gray-800 bg-gray-900 px-4 py-12 text-center text-sm text-gray-400"
          >
            {emptyMessage}
          </div>
        )}
      </div>
    </div>
  );
};
