type ApiErrorLike = Error & {
  name: "ApiError";
  status: number;
};

const isFetchNetworkError = (error: unknown): boolean =>
  error instanceof TypeError && error.message === "fetch failed";

const isApiErrorLike = (error: unknown): error is ApiErrorLike =>
  error instanceof Error &&
  error.name === "ApiError" &&
  typeof (error as { status?: unknown }).status === "number";

// 없는 자원(404)과 잠시 조회할 수 없는 상태(530·연결 실패)를 호출부가 나눠 다룰 때 쓴다.
export const isNotFoundReadError = (error: unknown): boolean =>
  isApiErrorLike(error) && error.status === 404;

export const isRecoverableReadError = (error: unknown): boolean => {
  if (isApiErrorLike(error)) {
    return error.status === 404 || error.status === 530;
  }

  return isFetchNetworkError(error);
};

export const logRecoverableReadError = (scope: string, error: unknown) => {
  if (isNotFoundReadError(error)) {
    return;
  }

  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${scope}] API read fallback: ${message}`);
};
