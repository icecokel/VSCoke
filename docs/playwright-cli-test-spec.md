# Playwright CLI 테스트 흐름 스펙

이 문서는 Web E2E의 실행 정책, 파일 분류와 작성 규칙에 대한 기준 문서다. 실제 PR job과 실행
대상은 `.github/workflows/pull-request-check.yml`을 기준으로 한다.

## 1. 목적

이 문서는 `vscoke` 프로젝트의 E2E 테스트를 `Playwright CLI` 중심으로 운영하기 위한 표준을 정의한다.

- 로컬 개발자가 같은 명령 체계로 테스트를 실행할 수 있어야 한다.
- 테스트 추가 시 파일 위치, 시나리오 분류, 실행 방법이 일관되어야 한다.
- 전체 실행과 단일 시나리오 실행 모두 서버 기동 정책이 명확해야 한다.

이 스펙은 현재 저장소에 이미 존재하는 Playwright 기반 구현을 정식 운영 규칙으로 고정하는 문서다.

기능별 사전조건, 상세 절차와 기대 결과는 [웹 E2E 테스트](../apps/web/tests/e2e/)에서 확인한다.

## 2. 현재 기준 구현

- 설정 파일: `apps/web/playwright.config.ts`
- 러너 스크립트: `apps/web/scripts/playwright-runner.mjs`
- 전용 서버 스크립트: `apps/web/scripts/playwright-web-server.mjs`
- 테스트 루트: `apps/web/tests/e2e`
- 리포터: `list`, `html`
- 실패 산출물: screenshot, trace, video

현재 프로젝트는 단순 `pnpm exec playwright test`만으로 전체 흐름을 돌리는 구조가 아니라, 서버 자동 기동과 종료를 포함하는 래퍼 스크립트를 함께 사용한다.

## 3. 목표

### 3-1. 필수 목표

- 공식 진입점은 `pnpm e2e:*` 스크립트로 통일한다.
- 전체 E2E, 스모크, 비주얼 갱신, 디버깅, 코드젠 흐름을 명령 단위로 분리한다.
- 로컬에서 서버를 자동 기동하는 흐름과, 이미 떠 있는 서버를 재사용하는 흐름을 모두 지원한다.
- 테스트 파일은 기능 단위 시나리오로 유지하고, 공통 유틸은 `apps/web/tests/e2e/test-helpers.ts`에 모은다.

### 3-2. 비목표

- 이 문서는 API mocking 프레임워크 교체를 다루지 않는다.
- 이 문서는 단위 테스트 도입 전략을 다루지 않는다.
- 이 문서는 전체 cross-browser CI 상시 실행을 강제하지 않는다.

## 4. 공식 실행 흐름

| 목적                | 명령                        | 비고                           |
| ------------------- | --------------------------- | ------------------------------ |
| 브라우저 설치       | `pnpm e2e:install`          | 최초 1회 또는 브라우저 갱신 시 |
| 스모크 검증         | `pnpm e2e:smoke`            | 가장 빠른 핵심 검증            |
| 전체 E2E            | `pnpm e2e`                  | 기본 회귀 검증                 |
| 크로스 브라우저     | `pnpm e2e:cross-browser`    | WebKit 포함                    |
| 실제 API 통합       | `pnpm e2e:integration`      | 테스트 DB 기반 취미 경로       |
| 헤디드 디버깅       | `pnpm e2e:headed`           | 로컬 재현용                    |
| UI 모드             | `pnpm e2e:ui`               | 선택 실행 및 디버깅            |
| 코드 생성기         | `pnpm e2e:codegen`          | 셀렉터 탐색용                  |
| 리포트 확인         | `pnpm e2e:report`           | 실패 분석                      |
| 비주얼 기준선 갱신  | `pnpm e2e:update-snapshots` | Chromium 기준선만 갱신         |
| 반복 검증 서버 기동 | `pnpm e2e:server`           | 고정 포트 `37123` 사용         |

## 5. CLI 실행 정책

### 5-1. 기본 원칙

- 전체 테스트 실행은 반드시 `apps/web/scripts/playwright-runner.mjs`를 통해 수행한다.
- 래퍼는 테스트 실행 전 Next 개발 서버를 자동 기동하고, 종료 시 서버를 정리한다.
- 기본 `baseURL`은 격리 포트 기반으로 자동 계산한다.
- 기본 worker 수는 1로 유지한다.
- 다른 작업의 포트가 점유되어도 해당 Node 프로세스를 종료하지 않는다. 자동 격리 포트 또는
  소유권이 확인된 별도 포트를 사용하고 자신이 시작한 서버만 정리한다.
- 일반 `e2e`는 `pnpm --filter @vscoke/web e2e <spec> --project=chromium`으로 실행한다.
  중간에 독립된 `--`를 넣으면 이후 옵션이 파일 필터로 해석될 수 있으므로 넣지 않는다.
- `--list`로 선택된 프로젝트·테스트를 점검할 수 있다. 자동 회귀는 `pnpm test:tooling`이 담당한다.

### 5-2. 직접 CLI 실행 허용 조건

아래 조건일 때만 `pnpm exec playwright ...` 직접 실행을 공식 허용한다.

- `pnpm e2e:server`로 이미 서버를 띄운 상태
- 또는 `PLAYWRIGHT_BASE_URL`을 명시적으로 전달한 상태

예시:

```bash
pnpm e2e:server
PLAYWRIGHT_BASE_URL=http://127.0.0.1:37123 pnpm --filter @vscoke/web exec playwright test tests/e2e/history-tabs.spec.ts --project=chromium
```

직접 CLI 실행은 빠른 반복 확인용이며, 전체 회귀의 기본 경로로 사용하지 않는다.

## 6. 테스트 매트릭스 정책

### 6-1. 기본 매트릭스

- `chromium`
- `chromium-mobile-sm`
- `chromium-mobile-md`
- `chromium-mobile-lg`

### 6-2. 확장 매트릭스

환경 변수 `PLAYWRIGHT_ENABLE_CROSS_BROWSER=1`일 때 아래를 추가한다.

- `webkit`
- `webkit-mobile-*`

### 6-3. 운영 원칙

- 기본 회귀는 Chromium 계열만 돈다.
- 크로스 브라우저 검증은 릴리즈 전 확인 또는 수동 회귀에 사용한다.
- 비주얼 스냅샷은 Chromium 프로젝트만 기준선으로 사용한다.

## 7. 시나리오 분류 기준

현재 테스트는 아래 범주로 관리한다.

| 범주                 | 현재 파일                                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 스모크/i18n          | `i18n-integrity.spec.ts`                                                                                         |
| 핵심 라우트/CTA      | `core-routes.spec.ts`, `deep-link.spec.ts`, `share-result.spec.ts`                                               |
| 장애 복구/fallback   | `error-fallback.spec.ts`, `capability-fallback.spec.ts`, `not-found-recovery.spec.ts`, `resume-error.spec.ts`    |
| API/client 계약      | `api-read-error.spec.ts`, `auth-token.spec.ts`, `server-route-fallback.spec.ts`                                  |
| 상태 유지            | `history-tabs.spec.ts`, `state-persistence.spec.ts`                                                              |
| 접근성/키보드        | `keyboard-only.spec.ts`                                                                                          |
| 모바일 동작          | `mobile-behavior.spec.ts`                                                                                        |
| 레이아웃/비주얼 회귀 | `layout-shift.spec.ts`, `visual-regression.spec.ts`, `resume-print.spec.ts`                                      |
| 취미/게임 진입       | `hobby-games.spec.ts`, `sky-drop.spec.ts`, `beat-jev.spec.ts`, `hobby-recipes.spec.ts`, `hobby-espresso.spec.ts` |
| 블로그 상세          | `blog-detail.spec.ts`                                                                                            |
| 이력서 조회          | `resume-content.spec.ts`                                                                                         |
| Resume RAG           | `resume-rag-chat-public.spec.ts`, `resume-conversation-persistence.spec.ts`                                      |
| Analytics            | `google-analytics.spec.ts`, `google-tag-manager.spec.ts`, `usage-analytics.spec.ts`, `user-flow-log.spec.ts`     |

신규 테스트는 반드시 위 범주 중 하나에 속해야 하며, 성격이 다르면 새 범주를 문서에 추가한 뒤 도입한다.

`hobby-recipes.spec.ts`와 `hobby-espresso.spec.ts`는 기본 실행에서 로컬 API fixture의
목록·상세·사이드바 검색과 530 장애 fallback·복구를 모두 검증한다. API 의존 시나리오를
skip하지 않으며, 원두의 여러 라운드와 레시피 재료 검색 데이터는
`apps/web/tests/fixtures/hobby-api.ts`에서 고정한다. 이 데이터는 생성 API 타입으로 검사한다.

## 8. 테스트 파일 작성 규칙

### 8-1. 파일 규칙

- 위치: `tests/e2e/<behavior>.spec.ts`
- 일반 파일명 규칙은 [VSCoke 코딩 컨벤션](./coding-convention.md)을 따른다.
- 하나의 파일은 하나의 사용자 흐름 축을 담당한다.

### 8-2. 구현 규칙

- 라우트 진입은 `gotoWithRetry` 또는 `visit`을 우선 사용한다.
- 로케일 의존 텍스트는 `resolveLocaleAndMessages`와 메시지 JSON을 통해 가져온다.
- 셀렉터는 `getByRole`, `getByTestId`, 의미 있는 locator를 우선 사용한다.
- 상태 공유가 큰 시나리오는 `test.describe.configure({ mode: "serial" })`를 사용한다.
- 테스트 내부에서 외부 API 의존성을 새로 늘리지 않는다.
- 실패 재현을 위해 필요한 mocking은 `page.route` 또는 `page.addInitScript` 수준에서 국소적으로 처리한다.
- Server Component의 서버 측 fetch는 브라우저 route로 가로채지 않고 로컬 fixture API로
  제어한다. 취미 장애 테스트는 `POST /__test__/hobby-availability?available=false`로
  취미 API만 530으로 바꾸고, 각 테스트 종료 시 `available=true`로 복구한다. 이 제어는
  fixture에서만 제공하며 공유 상태이므로 worker 1개로 실행한다. 기존 서비스는 503을 오류로
  전파하고 530·연결 실패를 빈 상태로 복구하므로 fixture도 530을 사용한다.
- 게임 결과 공유 화면의 장애 테스트는 `POST /__test__/game-result-availability?available=false`로
  `/game/result/:id`만 530으로 바꾸고 테스트 종료 시 복구한다. 같은 공유 상태이므로 worker 1개로
  실행한다.
- 취미 spec은 `Cache-Control: no-cache`로 요청한다. Next 개발 서버의 hard refresh는
  `next.revalidate: 60`인 서버 fetch 캐시도 우회하므로 런타임 캐시 정책을 바꾸지 않고
  정상→장애→복구 응답을 같은 URL에서 검증한다.

### 8-3. 금지 규칙

- 임의 `waitForTimeout` 남발 금지
- 화면 문구 하드코딩 금지
- 여러 제품 요구사항을 한 테스트에 과도하게 묶는 방식 금지

## 9. 서버 및 환경 변수 규칙

공식적으로 사용하는 환경 변수는 아래와 같다.

- `PLAYWRIGHT_BASE_URL`
- `PLAYWRIGHT_PORT`
- `PLAYWRIGHT_WORKERS`
- `PLAYWRIGHT_ENABLE_CROSS_BROWSER`
- `PLAYWRIGHT_REUSE_EXISTING_SERVER`
- `NEXT_PUBLIC_API_URL` (명시하면 해당 API를 사용하는 별도 연동 실행)
- `PLAYWRIGHT_RESUME_FIXTURE` (러너가 로컬 이력서·취미 fixture 사용 시 `1`로 주입)
- `NEXT_DIST_DIR`
- `TEST_DATABASE_URL` (`_test` suffix가 있는 통합 테스트 DB)

운영 규칙:

- 자동 실행 시 포트와 dist 디렉토리는 프로세스 단위로 격리한다.
- 반복 검증 서버는 고정 포트 `37123`, 고정 산출물 `.next-e2e`를 사용한다.
- 러너와 `e2e:server`가 띄우는 서버(`NEXT_DIST_DIR` 지정)는 컴파일한 화면을 버리지 않고 webpack 캐시를
  메모리에만 둔다. 일반 개발 서버의 기본값은 테스트 도중 화면을 다시 컴파일하거나 디스크 캐시를 쓰느라
  몇 초씩 응답을 막는다.
- CI에서는 러너가 테스트 전에 `src/app`의 모든 화면과 API를 한 번씩 순서대로 열어 컴파일을 끝낸다.
  로컬에서 같은 조건을 재현하려면 `CI=1`을 붙인다. `PLAYWRIGHT_BASE_URL`로 지정한 외부 서버는 예열하지 않는다.
- 인증 및 API 주소는 E2E 안전 기본값으로 주입한다.
- 자동 서버 실행에서 API 주소가 없거나 `http://127.0.0.1:65535`이면
  `apps/web/scripts/playwright-resume-fixture.mjs`를 loopback 임의 포트에 시작한다.
  이력서와 원두 목록·상세, 레시피 목록·상세를 `{ success, data }` 계약으로 응답하며,
  그 주소를 Next와 Playwright의 `NEXT_PUBLIC_API_URL`에 함께 전달한다. 종료 시 fixture도 정리한다.
  기본 취미 검증에는 외부 네트워크·DB가 필요하지 않다.
- `PLAYWRIGHT_BASE_URL`로 외부 서버를 재사용하면 fixture를 자동 기동하지 않는다.
  해당 서버의 API 환경을 별도로 준비해야 한다.
- `e2e:integration <spec> <Playwright args>`는 전달받은 spec과 인자를 그대로 실행한다.
- 실제 API 검증은 기본 스위트와 분리된 `e2e:integration`에서 로컬 테스트 DB의 seed로
  수행한다. 이 모드에서는 fixture 전용 장애 제어 시나리오만 skip하고 목록·상세·검색을
  실행한다. 운영 공개 API smoke가 필요하면 아래처럼 API URL을 명시하고 정상 시나리오만
  선택해 별도로 실행한다. 운영 API는 기본 E2E에 사용하지 않는다.
- 통합 실행의 DB 이름은 반드시 `_test`로 끝나야 하며 process group 종료 시 API와 Web child를 함께 정리한다.
- `migration:run:test`는 테스트 전용 migration runner에서 역사적 이력서 seed migration을
  같은 이름의 빈 legacy DDL로 치환한다. 운영 `migration:run`과 migration history는 바꾸지 않는다.
- 통합 runner는 기존 취미 fixture를 유지하고 일회성 관리 키로 로컬 실제 API를 시작한 뒤
  관리 API로 합성 경력 원본·한국어 PE/FE/대상 회사용 문서·연결 상세를 등록한다.
  관리 키와 DB 설정은 Playwright 프로세스에 전달하지 않으며 운영 데이터나 resume 저장소를 읽지 않는다.
- 합성 문서 버전은 불변이므로 같은 테스트 DB의 재실행은 새 합성 버전을 추가한다.
  검증 종료 후 폐기용 테스트 DB 수명주기에서 제거한다.

예시:

```bash
TEST_DATABASE_URL="$TEST_DATABASE_URL" PLAYWRIGHT_WORKERS=1 \
  pnpm --filter @vscoke/web e2e:integration \
  tests/e2e/hobby-espresso.spec.ts \
  --project=chromium

# 선택적 공개 API 읽기 smoke: 고정 데이터 기대값은 운영 데이터 변경의 영향을 받는다.
NEXT_PUBLIC_API_URL=https://api.icecoke.kr PLAYWRIGHT_PORT=37203 \
  pnpm --filter @vscoke/web e2e \
  tests/e2e/hobby-espresso.spec.ts tests/e2e/hobby-recipes.spec.ts \
  --project=chromium --grep-invert 'API 장애'
```

## 10. 비주얼 회귀 규칙

- 비주얼 테스트는 `visual-regression.spec.ts` 한 곳에서 관리한다.
- 스냅샷 기준선은 Chromium만 유지한다.
- 스냅샷 갱신은 `pnpm e2e:update-snapshots`로만 수행한다.
- 레이아웃이 변하는 UI 변경은 코드 변경과 기준선 갱신을 한 세트로 취급한다.

### 이력서 인쇄 회귀

`resume-print.spec.ts`는 UI에서 이력서만/경력 포함을 선택하고 native A4 PDF를 테스트
산출물로 저장한다. PDF 파서 의존성을 추가하지 않고 print 미디어에서 A4 본문 크기
186×281mm(`@page`의 좌우 12mm, 상하 8mm 여백 제외)의 고정 높이 CSS 단으로 분할을
측정한다. `floor((요소의 x - 첫 단의 x) / 단 너비)`를 페이지 번호로 사용하며,
경력기술서의 명시적 `break-before: page`만 측정 중 `column`으로 대응시킨다.

전체 본문의 회사 제목/첫 설명 페이지 일치와 빈 단 부재를 확인하고, 회사 제목만 남는
경계를 각 회사의 복제본으로 재현한다. 긴 회사는 다음 단으로 이어질 수 있어야 한다.
인쇄 전용 `?resume=print` fixture는 기존 이력서의 경력 본문을 유지하고 상세 연결만
`print-figure`와 `print-markdown`으로 바꾼다. 로컬 fixture API가 고정된 문단, 내장 SVG 이미지와
캡션을 MDX 원문으로 응답하므로, 일반 `MDXRemote` 렌더링을 거친 두 상세가 생성 PDF에도
포함된다. 이미지 로딩을 기다린 뒤 PDF를 만들며, DOM에 합성 이미지 HTML을 삽입하지 않는다.

경력 포함 모드에서는 전체 문서 안의 `figure`와 Markdown 이미지 문단+캡션 문단의 페이지
일치를 검사한다. 같은 MDX 노드의 보호 CSS만 일시적으로 해제했을 때는 두 캡션이 각각 이미지의
다음 페이지로 분리되는지도 확인해, 실제 경계가 없는 fixture가 통과하는 것을 막는다. 정상
문서의 빈 페이지 검사와 회사 제목 경계 검사도 유지한다. 제품 화면과 시각 스냅샷은 바꾸지 않는다.

단 분할 검사는 OS 인쇄 창의 실제 페이지 분할과 동일하다고 보장하지 않는다. 저장된
`resume.pdf`는 로컬 Poppler가 있으면 `pdfinfo <파일>`과 `pdftotext -layout <파일> -`로
A4 크기, 텍스트 추출, 페이지별 본문과 빈 페이지를 추가 확인할 수 있다. 실제 OS 인쇄 창의
대표 설정과 프린터별 출력은 별도 수동 확인 대상이다.

2026-11-12 수정 라운드 2에서는 위 spec의 Chromium 2건이 통과했다. 생성한 A4 PDF는
이력서만 5쪽, 경력 포함 9쪽이며, `pdfinfo`·`pdftotext -layout`으로 모든 쪽의 텍스트 추출과
빈 페이지 부재를 확인했다. 경력 포함본의 이미지·캡션 경계 페이지도 PNG로 렌더링해 함께
다음 페이지로 이동하는 것을 확인했다. `Tagged: no`는 이 `page.pdf` 생성 옵션의 결과이며
제품의 태그 결함 판정으로 사용하지 않는다.

같은 라운드의 OS 창 확인은 미완료다. 이 실행 환경에서 native UI 도구의 Chrome과
ego lite 창 조회가 모두 `cgWindowNotFound`로 실패했다. 로컬 fixture 페이지를 열어 사용자에게
제어를 넘겼으며, 실제 OS 인쇄 창에서 두 모드의 A4·세로·100% 결과를 확인하도록 요청했다.
자동 PDF·단 분할 검사를 OS 창 확인 완료로 간주하지 않는다.

## 11. 로컬 완료 기준

기능 변경 후 최소 완료 기준은 아래와 같다.

1. 관련 단일 spec 직접 실행 또는 `pnpm e2e:headed`로 로컬 재현이 가능해야 한다.
2. 변경이 핵심 라우트, 상태, i18n, 공유, 게임 UI에 영향을 주면 `pnpm e2e`를 통과해야 한다.
3. 비주얼 영향이 있으면 `pnpm e2e:update-snapshots` 후 변경분을 검토해야 한다.
4. 테스트 실패 시 `playwright-report` 또는 `test-results` 산출물로 원인 확인이 가능해야 한다.

## 12. CI 확장 기준

현재 저장소에는 PR용 focused Playwright 검증이 있다.

`.github/workflows/pull-request-check.yml`의 Web job은 아래 흐름을 따른다.

1. `pnpm install`
2. Chromium 설치
3. `pnpm check:api-contract`
4. `pnpm type:check:web`
5. `pnpm test:tooling`, `pnpm test:web`, `pnpm lint:web`
6. `pnpm knip`
7. `pnpm build:web`
8. `.github/workflows/pull-request-check.yml`에 정의된 focused E2E

기본 PR job은 Chromium 기반 focused 회귀만 책임진다. 전체 E2E, visual regression, cross-browser는 로컬 검증 또는 별도 수동 job 후보로 분리한다.

## 13. 수용 기준

이 스펙이 충족되었다고 판단하는 조건은 아래와 같다.

- 팀원이 `README` 없이도 이 문서만 보고 Playwright CLI 실행 방식을 이해할 수 있다.
- 서버 자동 기동 흐름과 직접 CLI 흐름의 차이가 문서상 명확하다.
- 신규 E2E 추가 시 파일 위치, 작성 규칙, 실행 명령을 일관되게 결정할 수 있다.
- 기본 회귀, 디버깅, 비주얼 갱신, 크로스 브라우저 실행 경로가 각각 구분되어 있다.
