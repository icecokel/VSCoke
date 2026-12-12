# Local Development

이 문서는 VSCoke monorepo를 로컬에서 실행하고 검증하는 기준을 정리한다.

## 기본 전제

- `.nvmrc`에 지정된 Node.js 24.22.1 이상 24.x를 사용한다 (`nvm install && nvm use`).
- 패키지 매니저는 루트 `package.json`의 `packageManager`에 맞춰 `pnpm@9.12.0`을 사용한다.
- 모든 명령은 별도 안내가 없으면 저장소 루트에서 실행한다.

```bash
corepack enable
corepack prepare pnpm@9.12.0 --activate
pnpm install
```

## 앱 구조

```txt
apps/web -> Next.js frontend
apps/api -> NestJS backend
```

루트 스크립트는 workspace 명령을 감싸는 진입점이다.

| 목적              | 명령                               |
| ----------------- | ---------------------------------- |
| 웹 개발           | `pnpm dev:web`                     |
| API 개발          | `pnpm dev:api`                     |
| 전체 빌드         | `pnpm build`                       |
| 웹 빌드           | `pnpm build:web`                   |
| API 빌드          | `pnpm build:api`                   |
| 웹 lint           | `pnpm lint:web`                    |
| 웹 디자인 검사    | `pnpm check:design`                |
| 웹 디자인 ESLint  | `pnpm lint:design`                 |
| PR 디자인 검사    | `pnpm check:design:pr origin/main` |
| 전체 lint         | `pnpm lint`                        |
| 웹 타입 체크      | `pnpm type:check:web`              |
| API test          | `pnpm test:api`                    |
| API E2E test      | `pnpm test:api:e2e`                |
| OpenAPI 타입 생성 | `pnpm generate:types`              |
| API 계약 확인     | `pnpm check:api-contract`          |
| unused code check | `pnpm knip`                        |

Web E2E 명령과 선택 기준은 [Playwright CLI 테스트 흐름 스펙](./playwright-cli-test-spec.md)을
따른다.

## 환경 변수 준비

환경 변수 파일은 Git에 커밋하지 않는다. 예시는 각 앱의 `.env.example`을 기준으로 한다.

```bash
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
```

웹에서 API를 호출하려면 `NEXT_PUBLIC_API_URL`이 필요하다.

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
```

운영 API를 바라보며 웹만 개발할 때는 다음 값을 사용할 수 있다.

```env
NEXT_PUBLIC_API_URL=https://api.icecoke.kr
```

API는 DB, Google OAuth, 알림 설정을 `apps/api/.env`에서 읽는다. 운영 값은 Repository Secret `API_ENV_PRODUCTION`에서 별도로 관리한다.

Resume RAG와 메인 채팅을 로컬 API에서 실제로 호출하는 설정은
[메인 채팅·이력 질문 AI 사용 지침](./main-chat-ai-usage-guide.md#로컬-api-연결)을 따른다.

## 웹만 실행

운영 API를 바라보며 웹을 확인할 때 사용한다.

```bash
pnpm dev:web
```

확인 주소:

```txt
http://localhost:3000
```

웹 빌드만 확인할 때:

```bash
pnpm build:web
```

API가 없어도 빌드만 확인해야 하면 `NEXT_PUBLIC_API_URL`에 임시 URL을 넣어 실행할 수 있다.

```bash
NEXT_PUBLIC_API_URL=http://127.0.0.1:65535 pnpm build:web
```

## API만 실행

API 개발 서버:

```bash
PORT=3001 pnpm dev:api
```

루트 명령은 Nest 개발 서버를 watch 모드로 실행한다.

Swagger 확인:

```txt
http://localhost:3001/api
http://localhost:3001/api-json
```

현재 module과 endpoint 목록은 [VSCoke API README](../apps/api/README.md#주요-모듈)를 확인한다.

API 빌드:

```bash
pnpm build:api
```

API 테스트:

```bash
pnpm test:api
```

레거시 migration integration과 API E2E의 테스트 계정에는 별도 test DB가 필요하다.
`migration:run:test`는 역사적 이력서 업무 seed를 빈 legacy DDL로 치환한 테스트 전용
migration runner를 사용한다. 운영 migration 명령은 그대로 유지한다. 이름이 `_test`로 끝나지 않거나 regular DB 환경 변수와 같은 대상을 가리키면 test data source가 실행 전에 실패한다.

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/vscoke_test \
  pnpm --filter @vscoke/api migration:run:test
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/vscoke_test \
  pnpm test:api:e2e
```

## 웹과 API 같이 실행

터미널을 두 개 사용한다.

터미널 1:

```bash
PORT=3001 pnpm dev:api
```

터미널 2:

```bash
NEXT_PUBLIC_API_URL=http://localhost:3001 pnpm dev:web
```

이 방식은 프론트가 로컬 NestJS API를 직접 호출한다.

## 운영 DB 확인

운영 DB는 OCI 서버의 네이티브 PostgreSQL이며 `127.0.0.1:5432`에서만 받는다. 조회 절차는
[운영 런북](./operations-runbook.md)을 따른다.

배포 보존·health 도구 패키징·테스트 옵션의 회귀 검사는 `pnpm test:tooling`으로 실행한다.
이 검사는 임시 파일·loopback HTTP·CLI 설정 조회를 사용하고 운영 배포를 실행하지 않는다.

## API 타입 갱신

프론트 타입은 현재 커밋의 API controller/DTO에서 생성한 로컬 OpenAPI JSON에서 생성한다. 운영 `https://api.icecoke.kr/api-json`은 배포된 API 확인용이며, 개발/CI 타입 생성 기준으로 사용하지 않는다.

```bash
pnpm generate:types
```

API DTO나 controller 응답이 바뀌면 다음 순서로 확인한다.

1. `pnpm generate:types`를 실행해 `apps/api/openapi.json`과 `apps/web/src/types/api.d.ts`를 갱신한다.
2. 생성된 OpenAPI 계약과 타입 diff를 확인한다.
3. 프론트 서비스와 화면 사용처를 함께 수정한다.
4. `pnpm check:api-contract`로 생성 파일 누락 갱신이 없는지 확인한다.

## 검증 명령

작업 종류에 따라 필요한 검증만 선택한다.

```bash
pnpm lint
pnpm build
pnpm test:api
pnpm e2e:smoke
```

API 배포 후 공개 endpoint를 확인할 때:

```bash
pnpm smoke:api:remote
```

### 디자인 시스템 검사

`pnpm check:design`은 `apps/web/src`의 CSS와 스크립트를 함께 검사한다. 한 파일만 확인할 때는
`pnpm exec designsnitch check apps/web/src/components/app-sidebar.tsx`처럼 경로를 지정한다.
`pnpm lint:design`은 웹 ESLint에 designsnitch 권장 규칙을 추가해 JS와 TS 파일을 검사한다.
두 명령은 기존 위반도 오류로 보고하며 `pnpm lint:web`과 별도로 실행한다.

PR의 필수 검사 `Web`은 `pnpm check:design:pr`에 PR 기준 커밋을 넘긴다. 같은 설정으로
기준 커밋과 PR 병합 결과의 웹 소스를 검사한다. Git이 감지한 파일명 변경과 줄 이동을 반영하고,
같은 변경 구간에서는 규칙과 위반 값이 같은 기존 오류 수만큼 허용한다.
새 오류가 있거나 기준 커밋과 검사 설정을 읽지 못하면 머지를 막는다. 경고는 개수만 표시한다.
로컬에서는 최신 `origin/main`을 반영한 뒤 `pnpm check:design:pr origin/main`으로
커밋 전 파일까지 비교할 수 있다.

두 검사 모두 루트의 [designsnitch.config.json](../designsnitch.config.json)을 읽는다.
색상은 `apps/web/src/app/globals.css`에서 가져오고, 일반 버튼과 입력란은
`apps/web/src/components/ui`의 `Button`, `Input`, `Textarea`와 대조한다.
게임판의 칸이나 가상 키보드는 크기와 키 입력 동작을 확인한 뒤 교체 여부를 결정한다.

Codex와 Claude Code의 프로젝트 훅은 세션 시작 시 기존 위반을 기록한다.
Codex는 `apply_patch` 직후, Claude Code는 `Edit`, `Write`, `MultiEdit` 직후 새 오류를 알린다.
Codex에서 프로젝트 훅을 처음 사용할 때는 승인이 필요하다.
두 도구 모두 종료할 때 셸로 수정한 파일까지 Git 변경 목록으로 확인한다.
자동 교체 가능한 새 오류와 구문 분석 오류가 남아 있으면 종료를 막는다.

## Git hook과 PR 검증

로컬 hook은 Husky로 관리한다.

| Hook         | 실행 내용                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------- |
| `pre-commit` | staged 파일에 `lint-staged` 실행                                                            |
| `commit-msg` | 한국어 커밋 메시지 규칙 검증                                                                |
| `pre-push`   | 원격 `main` 푸시 차단 후 `pnpm type:check:web`, `pnpm lint`, `pnpm build`, `pnpm e2e:smoke` |

작업 브랜치를 푸시하고 `main`을 대상으로 PR을 연다. GitHub의
[main-pr-and-ci 규칙](https://github.com/icecokel/VSCoke/rules/29349476)은 관리자 예외 없이
`main`에 직접 푸시하거나 강제 푸시하는 작업과 브랜치 삭제를 차단한다.

PR을 열거나 새 커밋을 푸시하면 `.github/workflows/pull-request-check.yml`이 실행된다.
최신 `main`을 반영한 상태에서 GitHub Actions의 `API`와 `Web` 검사를 모두 통과해야
머지할 수 있다. 다른 사람의 리뷰 승인은 필수가 아니다. 두 검사 이름을 변경할 때는
GitHub 규칙의 필수 검사 이름도 함께 갱신한다.

PR이 실제로 실행하는 job과 spec은 `.github/workflows/pull-request-check.yml`이 기준이다. 테스트
선택 정책과 전체 회귀 방법은 [Playwright CLI 테스트 흐름 스펙](./playwright-cli-test-spec.md)을
따른다.

## 자주 생기는 문제

`NEXT_PUBLIC_API_URL environment variable is not defined`가 나오면 웹 환경 변수 파일이나 실행 명령에 `NEXT_PUBLIC_API_URL`을 추가한다.

API가 DB에 붙지 못하면 `apps/api/.env`의 DB 값과 tunnel 실행 여부를 먼저 확인한다.

웹에서 CORS 에러가 나오면 API의 `CORS_ORIGINS`에 현재 웹 origin이 포함되어 있는지 확인한다.

Swagger 타입이 프론트 코드와 맞지 않으면 운영 Swagger가 아니라 현재 커밋의 controller/DTO에서 `pnpm generate:types`를 다시 실행했는지, `apps/api/openapi.json`과 `apps/web/src/types/api.d.ts` diff가 함께 반영됐는지 확인한다.
