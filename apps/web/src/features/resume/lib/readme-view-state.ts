export interface ReadmeViewState {
  scrollTop: number | null;
  openProjects: string[];
  foldedCareers: string[];
  isIntroExpanded: boolean;
}

const entryStateKey = "vscokeReadmeEntry";
const storagePrefix = "vscoke-readme-view:";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const toStringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter(item => typeof item === "string") : [];

const readRecord = (entryId: string): Record<string, unknown> | null => {
  const raw = sessionStorage.getItem(`${storagePrefix}${entryId}`);
  if (!raw) return null;
  const record: unknown = JSON.parse(raw);
  return isRecord(record) ? record : null;
};

/**
 * 현재 이력 항목의 식별자를 돌려준다. 없으면 만들어 이력 항목에 남기고, 남길 수 없으면 null이다.
 * 브라우저가 해시 이동으로 직접 만든 이력에는 state가 없다. 여기에 값을 쓰면 Next가 자기 이력이 아니라고
 * 보고 돌아올 때 문서를 다시 받으므로, 그런 이력에는 표시하지 않는다.
 */
export const getReadmeEntryId = (): string | null => {
  try {
    const state: unknown = window.history.state;
    if (!isRecord(state)) return null;
    const current = state[entryStateKey];
    if (typeof current === "string") return current;
    const entryId = crypto.randomUUID();
    window.history.replaceState({ ...state, [entryStateKey]: entryId }, "");
    return entryId;
  } catch {
    return null;
  }
};

/**
 * 뒤로·앞으로 이동으로 돌아온 이력 항목이면 떠날 때의 화면 상태를 돌려준다.
 * 링크로 새로 열었거나 새로 고친 화면은 null을 돌려주어 기본 상태로 시작하게 한다.
 */
export const readReadmeReturnState = (): ReadmeViewState | null => {
  try {
    const state: unknown = window.history.state;
    const entryId = isRecord(state) ? state[entryStateKey] : undefined;
    if (typeof entryId !== "string") return null;
    const record = readRecord(entryId);
    if (!record) return null;
    // 문서를 떠날 때 남긴 기록은 뒤로·앞으로 이동으로 다시 받았을 때만 쓴다. 새로 고침에서는 버린다.
    const isHistoryLoad = performance
      .getEntriesByType("navigation")
      .some(entry => "type" in entry && entry.type === "back_forward");
    if (record.hasLeftDocument === true && !isHistoryLoad) {
      sessionStorage.removeItem(`${storagePrefix}${entryId}`);
      return null;
    }
    return {
      scrollTop:
        typeof record.scrollTop === "number" && Number.isFinite(record.scrollTop)
          ? record.scrollTop
          : null,
      openProjects: toStringList(record.openProjects),
      foldedCareers: toStringList(record.foldedCareers),
      isIntroExpanded: record.isIntroExpanded === true,
    };
  } catch {
    // 저장소가 차단되거나 값이 손상되면 기본 상태로 시작한다.
    return null;
  }
};

/**
 * 바뀐 값만 이력 항목의 기록에 합친다. 다른 화면으로 넘어간 뒤에는 현재 이력 항목이 이미 바뀌어 있으므로
 * entryId는 그 화면에 있는 동안 getReadmeEntryId로 받아 둔 값을 넘긴다.
 */
export const saveReadmeViewState = (
  entryId: string | null,
  patch: Partial<ReadmeViewState>,
  hasLeftDocument = false,
): void => {
  if (!entryId) return;
  try {
    const record = { ...readRecord(entryId), ...patch, hasLeftDocument };
    sessionStorage.setItem(`${storagePrefix}${entryId}`, JSON.stringify(record));
  } catch {
    // 저장 실패가 문서 탐색을 막지 않도록 한다.
  }
};
