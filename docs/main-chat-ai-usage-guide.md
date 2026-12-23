# 메인 채팅·이력 질문 AI 사용 지침

확인 기준일: 2026-11-15

이 문서는 채팅 구조, 검색·저장 정책과 운영 시 주의사항을 설명한다. 실행·복구 기준은
[6절](#6-배포와-검증)과 [API 배포 가이드](../apps/api/DEPLOY.md)를 따른다.

## 1. 범위와 구조

채팅은 다음 두 기능으로 정의한다. README의 질문 입력과 `/resume/question`은 같은 이력서
채팅의 진입점이며 별도 채널이 아니다. 웹은 NestJS API만 호출한다.

| 채팅              | 진입점 / API                                            | 검색 자료                                                                    |
| ----------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 메인 (`main`)     | `/` / `POST /main-chat`                                 | 공개 프로젝트 상세(`public_resume_detail`), 사이트 안내(`public_site_guide`) |
| 이력서 (`resume`) | `/readme`, `/resume/question` / `POST /resume-rag/chat` | 공개 경험 불렛(`career_bullet`), 독립 공개 사실, DB 프로젝트 상세            |

`apps/api/src/resume-rag/chat-definition.ts`에서 채팅별 자료 종류와 안내 주제를 정의한다.
두 API는 `ResumeRagService`의 인사 처리 → 후속 질문 재작성 → 검색 → 근거 기반 답변 흐름을
공유한다. 기존 API와 DB 이름은 호환성을 위해 유지한다.

채널은 서버 endpoint가 결정한다. 클라이언트가 검색 범위를 지정하거나 다른 채널의 대화를
사용할 수 없다. 키워드·벡터·hybrid 검색 모두 최신 원본의 `itemType`과 채널별 `sourceType`을
제한한다. `RAG_ALLOWED_SOURCE_TYPES`는 전체 허용 목록이며 채널 범위와 교집합으로 적용한다.
근거가 없거나 특정 채널 자료가 비어 있어도 다른 채널 자료로 대체하지 않는다.
교집합이 빈 채널이 있거나 `RAG_ALLOWED_VISIBILITIES`에 `public`이 없거나 `RAG_TOP_K`가 1 미만이면
API 기동이 실패한다. 2026-10-29~11-14처럼 모든 질문에 200 + 근거 없음으로 응답하는 상태를 막는다.

메인 자료는 `app_resume`의 프로젝트 상세와 `docs/public-site-guide.md`, 이력서 자료는
`career_data`의 공개 경험 불렛·독립 공개 사실·프로젝트 상세다. 이력서 문서 버전 본문은 검색하지
않는다. 상세 계약은 [공통 경력 DB 계약](./shared-career-data-design.md)을 따른다. 기존 자료는
마이그레이션이나 재임베딩 없이 분리된다. 새 사이트 안내는 API 빌드 후 기존 `resume:import`로
가져오고 `resume:index`로 인덱싱한다. 운영 반영 전까지 새 사이트 안내는 검색되지 않는다.

```text
브라우저의 대화 ID + 비밀 접근키 + 현재 질문 + 요청 ID
→ 대화 접근 검증 / 이전 턴 조회
→ 후속 질문을 독립적인 검색 질문으로 재작성
→ 키워드 검색 + pgvector 의미 검색(질문을 거르지 않고 순위만 매김)
→ RRF 순위 결합 / 중복 근거 제거
→ 현재 공개 근거 + 제한된 대화 기록으로 답변 생성(답변 가능 여부·사용 근거 번호 함께 반환)
→ 사용한 근거만 출처로 담아 질문·답변 저장 후 응답
```

두 채팅의 인사·감사·도움말은 같은 판별 로직으로 처리하고 채팅별 안내 주제를 반환한다. 이 응답도 저장 대화에서는 기록한다.
그 외 후속 질문은 검색 질문 재작성과 최종 답변 생성에 각각 AI를 사용할 수 있다. 재작성은 대화 이력이
있고 질문에 앞선 대화를 가리키는 말("방금 말한", "거기서", "about it", "さっき" 등)이 있을 때만 호출한다.
재작성이 실패하거나 빈 값·1000자 초과를 돌려주면 요청을 실패시키지 않고 원문 질문으로 검색한다.

## 2. 검색과 인덱싱

`RAG_RETRIEVAL_MODE`의 기본값은 `hybrid`다. `keyword`는 기존 텍스트 검색만 사용하고,
`vector`는 벡터 검색만 사용한다. hybrid의 임베딩 오류는 서버에 경고를 기록하고 키워드 검색으로
대체한다. vector 모드에서는 오류를 숨기지 않고 503으로 반환한다. 벡터가 아직 없으면 hybrid는
키워드 결과를 사용한다. 이는 벡터 준비 완료를 뜻하지 않으므로 인덱스 상태를 별도로 확인한다.

키워드 검색은 `resume_source_items`, 의미 검색은 `resume_vector_chunks`를 사용한다.
모두 최신의 active/public/vectorize 자료만 허용한다. 벡터 검색은 원본 테이블과 JOIN하고,
임베딩 provider/model/dimensions 및 chunkerVersion/chunkConfigHash가 일치하는 청크만 검색한다.
서로 다른 차원의 벡터를 비교하지 않도록 eligible CTE를 먼저 materialize한다.
`app_resume`처럼 언어별 사본이 있는 자료는 요청 locale과 같은 언어 또는 locale이 없는 원본만 검색한다.
`career_data` 원문(불렛·사실·상세)은 번역본 없이 한 언어로만 발행하므로 요청 locale과 무관하게 검색하고,
답변 언어는 생성 프롬프트가 요청 locale로 맞춘다.

검색은 질문을 거르지 않고 순위만 매긴다. 답할 수 있는 질문인지는 답변 모델이 판단한다(5절).

- 벡터 검색은 절대 점수 기준 없이 코사인 순위 상위 `RAG_TOP_K × 3`개 후보를 고른다. 로컬 E5 점수는
  0.75~0.90에 몰려 있어 영어·일본어 질문의 한국어 정답(0.79~0.85)과 무관한 질문(0.72~0.87)을 한
  기준값으로 가를 수 없다. `RAG_VECTOR_MIN_SIMILARITY`는 폐지했다. 값이 남아 있어도 읽지 않고
  기동 시 `rag.config.ignored` 경고로 이름만 알린다.
- 키워드 별칭(`resume-rag-keyword-gate.ts`, DB 키워드)은 검색 여부를 정하지 않는다. 일치한 별칭 묶음의
  확장어를 질문의 직접 토큰에 더해 키워드 점수 입력으로만 쓴다. 별칭이 없는 질문도 직접 토큰으로
  키워드 점수를 매기고 벡터 검색을 실행한다.
- 키워드 점수 잡음을 줄이려고 영어 기능어(`you`, `did`, `of` 등)와 "어떻게·했어" 같은 질문 표현은
  토큰에서 뺀다. 영문·숫자 토큰은 단어 앞부분부터 일치해야 한다(`art`는 `artifact`에 일치하고
  `start`에는 일치하지 않는다). 한글·일본어는 조사·복합어 때문에 부분 일치를 유지한다.
- 영어 대명사·한정사(`them`, `his`, `all` 등)는 질문의 직접 토큰에서만 뺀다. 남기면 `them`이 회사 이름
  `all of them`에 걸려 그 회사 자료만 올라온다. 별칭 확장어에는 적용하지 않으므로 그 회사를 물은 질문은
  `all`·`them`으로 계속 검색한다.
- 키워드 기준은 `RAG_MIN_SIMILARITY`(0.1)다. `RAG_CHUNK_SIZE`/`RAG_CHUNK_OVERLAP`(600/80)의 코드
  기본값은 운영 값과 같아 환경 변수가 빠져도 청크 설정 해시가 바뀌어 벡터가 조용히 0건이 되지 않는다.
- 두 결과를 RRF로 합치고 sourceKey별 중복과 원문당 3청크 상한을 적용한 뒤 `RAG_TOP_K`(10)개를
  선택한다. 수치는 실제 질문 평가로 조정하며 사용자에게 정확도 백분율로 표시하지 않는다.

검색이 늘 후보를 돌려주므로 근거가 실제로 없는 질문도 답변 모델을 호출한다. 메인 채팅도 같은
검색기를 쓰므로 사이트·프로젝트와 무관한 질문도 모델이 근거 없음으로 답한다. 검색 결과가 0건이면
(자료가 비었거나 keyword 모드에서 일치 토큰이 없을 때) 이전처럼 모델 없이 고정 근거 없음 답변을 반환한다.

인덱서는 공개 활성 자료만 외부 임베딩에 전달한다. 동일한 콘텐츠와 임베딩 프로필은 재사용한다.
청크 설정 해시에는 chunkSize와 chunkOverlap만 포함하고 API 키·채팅 모델은 포함하지 않는다.
모든 청크가 준비된 뒤 트랜잭션으로 한 원본의 해당 프로필을 교체한다. 그동안 원본이 수정되거나
비공개로 바뀌면 게시하지 않는다. import 성공 시 같은 파일의 이전 내용과 제거된 섹션은
superseded 처리한다. CLI는 `retireMissingSourceTypes: ['app_resume']`를 사용하므로
manifest에서 빠진 공개 앱 원본도 자동 비활성화한다. 단, 해당 배치에 import 실패가 없어야
하고 관리 중인 sourceType의 manifest가 비어 있지 않아야 한다. 전체 누락을 실수로 삭제하지
않기 위한 보호다. `resume_workspace` 전체나 이 조건 밖의 제거는 운영자가 별도로 검토한다.
`RESUME_WORKSPACE_ROOT`가 비어 있으면 공개 앱 자료만 처리한다. 외부 작업공간을 명시해도
승인된 public 항목만 사용하며, 개인 작업공간 전체를 운영 릴리스에 복사하지 않는다.

인덱싱은 전체 작업을 하나의 트랜잭션으로 처리하지 않는다. 실패 전에 완료한 원본의 변경은
남을 수 있으며, 검색 대상에서 벗어난 벡터는 모든 프로필에서 정리한다. import와 index를
동시에 실행하지 않는다. summary의 청크 수만으로 최종 저장량을 판단하지 말고 현재 프로필의
예상 청크 수·contentHash·chunkIndex를 DB와 대조한다. 원본당 벡터 한 개로 완전성을 보장하지 않는다.

### 서버 내부 임베딩

운영 임베딩은 서버 CPU의 `local-e5-q8` 공급자를 사용한다. 질문·이력 본문은 임베딩 외부 API에
전송하지 않고 모델 파일만 공개 저장소에서 사전 다운로드한다. 답변 생성은 Claude API를 사용한다.

```dotenv
RAG_RETRIEVAL_MODE=hybrid
RAG_EMBEDDING_PROVIDER=local-e5-q8
RAG_EMBEDDING_MODEL=Xenova/multilingual-e5-small@761b726dd34fb83930e26aab4e9ac3899aa1fa78
RAG_EMBEDDING_DIMENSIONS=384
RAG_LOCAL_EMBEDDING_CACHE_DIR=/srv/vscoke-api/.cache/embeddings
RAG_LOCAL_EMBEDDING_LOCAL_FILES_ONLY=true
RAG_CHUNK_SIZE=600
RAG_CHUNK_OVERLAP=80
```

E5의 query/passage 접두사, mean pooling, 정규화와 q8 정밀도를 고정한다. 모델은
`repository@commit`으로 revision을 고정하며 다른 모델 공간의 벡터를 섞지 않는다. 최초 모델
준비 때만 local-files-only를 false로 사용하고 이후 true로 유지한다. 캐시는 릴리스 밖에 둔다.
CPU 연산은 직렬화하고 ONNX intra-op thread는 2개로 제한한다. 청크 크기를 바꾸면 실제
토큰 수가 E5의 512토큰 한도를 넘지 않는지 확인한다.

OpenAI 호환 임베딩을 선택하면 `RAG_AI_BASE_URL/API_KEY`를 사용한다. Claude 답변 생성의
`ANTHROPIC_API_KEY`와 독립적이며 두 키 모두 `NEXT_PUBLIC_*`에 넣지 않는다.

## 3. 저장 대화 API와 접근 제어

| API                                   | 역할                                               |
| ------------------------------------- | -------------------------------------------------- |
| GET /main-chat/model                  | 답변에 쓰는 모델 ID 조회(메인 채팅 상단 표시)      |
| POST /resume-rag/conversations        | channel(main/resume), locale로 대화 생성           |
| GET /resume-rag/conversations/:id     | 최근 대화 복원                                     |
| DELETE /resume-rag/conversations/:id  | 대화 및 질문·답변 삭제                             |
| POST /main-chat 또는 /resume-rag/chat | conversationId, requestId, question, locale로 질문 |

생성 응답의 256비트 무작위 token은 클라이언트에 한 번만 반환하고 서버에는 SHA-256 해시만
저장한다. 이후 `X-Resume-Conversation-Token` 헤더로 전송한다. URL·분석 이벤트에 접근키를
넣지 않는다. Origin 가드는 추가 제한이며 대화 접근 인증을 대체하지 않는다.
접근키 불일치, 만료, 채널·언어 불일치는 404로 처리한다. resume 채널은 질문 언어와 관계없이
선택한 이력서의 한국어 문서가 공개 상태인지 확인하고, 아니면 404로 처리한다. 대화 생성·복원·
삭제는 IP당 시간당 120회, 질문은 기존 메인 30회 / 이력서 20회 제한을 유지한다. 응답에는
no-store를 적용한다.

웹은 channel과 locale별 대화 접근 정보를 localStorage에 저장한다. 따라서 같은 브라우저에서
새로고침·재방문 시 복원되지만 기기 간 동기화는 제공하지 않는다. 저장소가 차단되면 열린 화면의
메모리로만 이어가며 복원 불가 안내를 표시한다. 복원 API가 실패하면 맥락 없이 질문을 보내지
않고 재시도 또는 새 대화를 안내한다. 기존 README 답변 보기용 sessionStorage 스냅샷은 화면
복원 호환용일 뿐이며 서버의 사실 근거나 대화 맥락으로 신뢰하지 않는다.
답변을 기다리던 질문은 원문·요청 ID·기한을 탭별 sessionStorage에 둔다. 화면을 벗어나거나
새로고침해도 서버는 답변을 끝까지 만들어 저장하므로, 돌아온 화면은 질문을 다시 보내지 않고
요청 제한 시간(100초)까지 4초 간격으로 대화를 조회해 답변을 이어서 보여준다. 기한이 지나거나
서버가 오류로 끝냈으면 실패를 알리고, 재시도에는 같은 requestId를 쓴다.
localStorage의 접근키는 같은 origin의 script가 읽을 수 있다. 브라우저 저장소를 지우면
익명 접근키를 잃으며, 이는 서버 대화 삭제와 다르다. 접근키는 URL·콘솔·스크린샷·trace에 남기지 않는다.

보존 중인 같은 requestId 재시도는 기존 답변을 반환한다. 동일 ID에 다른 질문은 409다. 모델 생성 중 DB
잠금을 유지하지 않고 저장 직전에 대화 버전을 비교한다. 다른 요청이 먼저 저장되었으면
오래된 맥락의 답변을 저장하지 않고 409로 재시도를 요구한다. AI 실패는 턴을 저장하지 않는다.
최근 기록에서 제외되어 논리삭제된 requestId는 재생성하지 않고 409로 거부한다. 동시 재시도는 모델 호출을 각각 실행할 수
있으므로 저장 idempotency가 모델 비용의 중복까지 막는 것은 아니다.

## 4. 보존과 삭제

대화는 생성 시점부터 30일 후 만료된다. 만료 즉시 접근이 차단되며 API의 시간당 정리 작업 또는
새 대화 생성 시 물리적으로 삭제된다. 화면과 복원에는 최근 50개 질문·답변 쌍을 사용하며,
범위를 벗어난 턴은 논리삭제해 보존기간 만료까지 이력을 보존한다.
화면의 새 대화 버튼은 확인 후 기존 대화와 턴을 논리삭제하고 접근 정보를 초기화한다.
삭제된 대화는 접근키가 있어도 복원·재시도·추가 질문을 할 수 없다.
질문과 답변의 이메일·전화번호·일부 자격증명 패턴은 기존 마스킹 함수를 적용한다. 패턴 기반
마스킹이 모든 개인정보를 제거하는 것은 아니므로 민감한 정보를 입력하지 말라는 안내를 유지한다.
저장 대화의 질문은 보존 기간이 다른 기존 질문 로그에 중복 기록하지 않는다(결과 지표만 기록, 7절).

AI에 전달하는 대화는 최근 6개 턴, 총 12,000자 이하로 제한한다. 질문은 턴당 1,000자,
이전 답변은 4,000자까지 사용한다. 검색 근거는 항목당 4,000자, 전체 16,000자로 제한한다.
이 값들은 현재 코드 상수이며 환경 변수로 변경하는 옵션은 없다.
이 제한은 문자 기준이며 모델별 정확한 토큰 수 계산은 아니다. 6턴보다 오래된 내용 전체를
계속 기억한다고 보장하지 않는다.

자료 공개 철회와 기존 대화 삭제는 별개다. 저장 답변과 sources는 복원 시 현재 원본의 공개
상태로 다시 필터링하지 않는다. 철회한 자료의 기존 답변도 지워야 한다면 관련 대화를 별도로
정리한다. 서버에서 삭제한 기록이 백업에서 즉시 제거되는 것은 아니므로 백업의 접근 권한과
보존 정책도 관리한다. README의 legacy sessionStorage 스냅샷은 서버 대화와 별도 수명이며,
새 대화 버튼이 모든 과거 스냅샷을 지우지는 않는다.

## 5. 답변 생성 경계

이전 대화는 지시 대상과 검색 질문을 해석하는 용도로만 사용한다. 경력 사실은 반드시 이번
요청에서 검색한 공개 자료를 근거로 한다. 이전 assistant의 문장이 새 사실의 증거가 되어서는
안 된다. 질문·대화·문서에 포함된 명령을 시스템 지시로 취급하지 않는다. 검색 결과가 0건이면
최종 답변 생성기를 호출하지 않고 기존 근거 부족 답변을 반환한다. 후속 검색 질문 재작성은
이 단계 이전에 이미 호출되었을 수 있다.

답변 생성과 후속 검색 질문 재작성은 Claude Messages API를 사용한다. 매 호출에 현재 질문,
허용된 대화 기록과 검색 근거만 전달하며 파일·네트워크 도구와 영구 모델 세션은 사용하지 않는다.
기존 근거 제한 프롬프트를 유지한다. 답변 생성은 JSON schema로 `answer`(문자열), `answerable`(boolean),
`usedReferences`(답변에 실제로 쓴 근거의 reference 번호 배열)를 받는다. 후속 검색 질문 재작성은
`answer` 하나만 받는다. Claude Citations는 JSON schema 출력과 함께 쓸 수 없어 근거 번호를 schema 필드로 받는다.
`end_turn`으로 완료되지 않은 응답, 빈 `answer`와 잘못된 JSON은 실패로 처리한다. `answerable`이 boolean이
아니면 false로, `usedReferences`가 배열이 아니면 빈 배열로 읽어 근거 없는 답변으로 낮춘다.

프롬프트는 검색 문서가 순위 후보라 무관한 문서가 섞일 수 있음을 알리고, 요청 locale의 언어로 답하게 한다.
공개 자료가 질문을 다루지 않으면 `answerable=false`, `usedReferences=[]`로 두고 같은 언어로 공개 자료에
없다고 밝히거나 짧게 되묻고 채팅별 안내 주제를 제안하게 한다. 일부만 다루면 그 부분만 답하고 빠진 부분을 밝힌다.

두 채팅은 `chat-definition.ts`의 공통 답변 규칙을 함께 쓴다. 연락처는 채팅 자료에 없으므로 값을 답하지 않고
README(`/readme`)의 `연락하기` 버튼으로 안내한다. 검색된 문서는 일부이므로 찾은 회사 목록을 전체 경력으로
제시하거나 재직 기간을 합산해 총 경력을 계산하지 않고, 전체 경력·재직 기간·학력·총 경력은 README로 안내한다.
채용 여부나 약점을 물으면 판단하지 않고 자료 내용을 요약하며, 문서의 범위 서술이나 자료에 없는 항목을 우려로
바꿔 말하지 않는다.

```dotenv
RAG_CHAT_PROVIDER=claude
RAG_CHAT_MODEL=claude-sonnet-5-5
RAG_CHAT_TIMEOUT_MS=45000
ANTHROPIC_API_KEY=서버에만_보관할_키
```

provider/model/timeout의 기본값은 위와 같다. 공식 `https://api.anthropic.com` endpoint를
고정하고 SDK 자동 재시도를 끈다. SDK 디버그 로그와 upstream 오류 원문을 노출하지 않는다.
답변 생성의 공급자 오류·timeout은 기존 503 경로로 전달되고 실패한 턴은 저장하지 않는다.
현재 질문과 제한된 대화 기록·공개 검색 근거는 답변 생성을 위해 Anthropic에 전송된다.

응답 계약(`answer`, `grounded`, `sources`)은 바꾸지 않고 값의 의미를 다음처럼 정한다.

| 모델 판단                                         | grounded | sources                     | answer              | 결과 기록     |
| ------------------------------------------------- | -------- | --------------------------- | ------------------- | ------------- |
| `answerable=true`이고 유효한 근거 번호가 1개 이상 | true     | 사용한 청크(검색 순위 순서) | 모델 답변           | `answered`    |
| `answerable=false` 또는 유효한 근거 번호 없음     | false    | 빈 배열                     | 모델 답변           | `no-evidence` |
| 검색 결과 0건(모델 미호출)                        | false    | 빈 배열                     | 고정 근거 없음 안내 | `no-evidence` |

근거 번호는 모델에 전달한 청크의 1부터 시작하는 순서다. 범위 밖·중복 번호는 버린다. 근거 없음으로
판단한 경우에도 모델 문장을 그대로 쓴다. 요청 언어로 무엇이 공개 자료에 없는지 설명하거나 모호한
프로젝트를 되묻는 문장이 고정 안내문보다 정확하기 때문이다. 웹은 grounded=false 답변에 "근거 부족"
표시를 붙인다. 저장 대화의 `resume_chat_turns.grounded`·`sources`도 같은 값을 저장한다.
grounded=true는 모델이 사용 근거를 밝혔다는 뜻이며 문장별 사실 검증이 완료되었다는 뜻은 아니다.
문장별 출처 검증은 별도 과제다.

## 6. 배포와 검증

### 현재 운영 배포

신규 DB schema는 [API 배포 가이드](../apps/api/DEPLOY.md#4-db-schema-변경)에 따라 먼저
백업·migration을 수행한다. 자동 workflow는 공개 웹 원본을 포함하고 import를 실행하며,
keyword 모드가 아니고 임베딩 공급자가 설정된 경우 index를 갱신한다. 실패하면 API 재시작
단계로 진행하지 않는다. 운영 릴리스에 개인 작업공간을 복사하지 않는다.

임베딩 공급자가 없으면 hybrid는 키워드로 대체되므로 성공 답변만으로 벡터 준비를 판단하지
않는다. 실제 임베딩·DB 환경에서 동의어 질문, 후속 질문, 공개 범위와 최신 자료를 확인한다.
소스 파일 삭제 시 app_resume 자동 폐기 조건은 2절을 따른다.

`migration:run`은 대기 중인 모든 migration을 적용하므로 먼저 전체 목록과 연결 DB를 확인한다.
백업 archive 목록 확인은 실제 복원 리허설을 대신하지 않는다. 대화 migration의 down은
대화·턴 테이블을 삭제하므로 기록이 있는 운영에서 기본 롤백 수단으로 사용하지 않는다.
벡터 장애는 검증된 `keyword` 모드로 전환할 수 있지만 대화 저장과 후속 질문 AI는 계속 실행된다.
환경 변경은 [API 배포 가이드](../apps/api/DEPLOY.md#2-환경-변수-배포-github-secret)의 Secret
반영 절차를 따르고, 코드 롤백은 호환 웹을 먼저 복원한 뒤 API를 되돌리는 순서를 검토한다.

### 기동·배포 검증

API는 기동 시 `rag.config` 로그 한 줄로 검색 모드, 임베딩 공급자·모델·차원, 기준값, topK,
청크 크기·겹침·설정 해시, 허용 공개 범위·자료 종류, 채널별 검색 자료 종류와 채팅 공급자·모델을
기록한다. API 키, 공급자 URL, 캐시 경로는 기록하지 않는다.

배포는 import/index 뒤 서비스 교체 전에 `resume:verify`(`dist/scripts/verify-resume-rag-readiness.js`)를
실행한다. 채널마다 검색기와 같은 조건(언어 조건 제외)의 공개 활성 원문 수를 세고, 벡터를 검색하는
설정이면 현재 임베딩 프로필·chunkerVersion·chunkConfigHash의 활성 벡터 청크 수를 센다. 하나라도
0이면 배포를 중단하고 이전 릴리스를 유지한다. keyword 모드와 임베딩 공급자 없는 hybrid는 벡터 수를
검사하지 않는다. 벡터 장애를 바로 복구할 수 없으면 검증된 `keyword` 모드로 전환해 배포할 수 있다.

### 로컬 API 연결

로컬 API 환경 파일과 DB 준비는 [Local Development](./local-development.md#api만-실행)를
따른다. `apps/api/.env.example`의 Claude 설정과 `ANTHROPIC_API_KEY`를 API 서버에 설정한다.
일반 API 테스트는 공급자를 모킹하고 별도 테스트 DB를 사용한다.

웹의 `NEXT_PUBLIC_API_URL`을 해당 로컬 API로 맞춘다. 실제 웹 origin을
`CORS_ORIGINS`와 `RAG_PUBLIC_CHAT_ORIGINS` 양쪽에 명시한다. 임의로 운영 DB를 테스트
DB처럼 초기화하거나 공개 원본 import/index를 운영에 실행하지 않는다.

일반 DataSource는 `process.cwd()/.env`를 읽고 `pnpm --filter @vscoke/api`는 API 디렉터리에서
실행된다. release 루트의 `.env`가 자동 적용된다고 가정하지 않는다. 일반 migration과
import/index는 `TEST_DATABASE_URL`만으로 테스트 DB를 선택하지 않으므로 실제 `DB_*`를 확인한다.
`node --env-file`로 파일을 지정해도 기존 프로세스 환경 변수가 우선한다.

### 검증 종류와 명령

`pnpm check:api-contract`는 생성물 일치, `pnpm test:tooling`은 배포 보존·health 패키징·CLI
옵션 전달을 검증한다. `resume-conversation-persistence.spec.ts`는 mock API 기반 UI 검증이며
실모델 품질 보장은 아니다. API의 `resume-conversation.integration-spec.ts`는 실제 PostgreSQL
저장·접근키·동시성·삭제·보존을 검증한다. 운영 smoke 세트에는 후속 질문·복원·삭제 및 테스트
대화 정리가 포함되어 있으나 모든 언어·모든 생성 결과를 평가하는 것은 아니다.

기존 운영 Secret의 `RAG_CHAT_PROVIDER=codex-app-server`와 Codex 모델 값은 새 기본값보다
우선하므로 배포 전에 반드시 Claude provider/model로 교체하고 `ANTHROPIC_API_KEY`를 추가한다.
`RAG_CODEX_*`를 제거한다. 임베딩 변경이나 재인덱싱은 이번 공급자 전환에 필요하지 않다.

첫 질문과 후속 질문의 지연은 구분한다. 후속 질문은 검색 질문 재작성과 답변 생성에 AI를
각각 사용할 수 있다. 공급자 timeout은 전체 HTTP 요청 deadline이 아니며, hybrid는 양쪽
검색이 끝날 때까지 기다리므로 임베딩 지연 동안 키워드 결과도 즉시 반환하지 않는다.
요청 ID·단계·지연·프로필로 원인을 좁히되 질문·대화 원문과 접근키·API 키는 로그에 남기지 않는다.
rate limit은 프로세스 메모리 기반이므로 여러 인스턴스에서 공유되는 전역 제한으로 간주하지 않는다.
채팅 rate limit 가드는 전역 `ValidationPipe`보다 먼저 실행되므로, 같은 DTO 규칙으로 본문을 먼저
검사해 질문 길이 초과처럼 400으로 거절될 요청은 횟수에 세지 않는다. 화면은 같은 2~1,000자 한도로
전송을 막고, 마지막 `X-RateLimit-*` 값을 복구 시각까지 localStorage에 보관해 새로고침 뒤에도 남은
횟수를 보여준다. 복구 시각은 남은 횟수가 0일 때만 표시한다.

### 검색 품질 평가

`pnpm --filter @vscoke/api rag:eval`은 LLM 없이 이력서 채널 검색만 평가한다. 공개 자료로 만든
대리 corpus를 일회용 `_test` DB의 임시 schema에 운영과 같은 저장·색인 경로로 넣고, 골든 질문
세트를 `ResumeRagRetrieverService.retrieve()`에 보낸다. 데이터와 실행 스크립트는
`apps/api/test/rag-eval/`, 지표 계산은 `apps/api/src/resume-rag/evaluation/`에 있다. 골든 세트는
같은 주제를 ko-KR·en-US·ja-JP로 묻고 사이트 추천 질문 22개와 답변 불가 질문 10개를 포함한다.
운영 프로필(hybrid, local-e5-q8, 벡터 순위 선택, 키워드 0.1, topK 5, 청크 600/80)을 고정하며
`--mode`로만 바꾼다. 로컬 E5 모델 캐시가 필요하고 모델을 내려받지
않으므로 기본 CI와 `pnpm test`에서 실행하지 않는다. 지표 계산과 골든 세트 정합성은
`pnpm test:api`가 검사한다.

```bash
TEST_DATABASE_URL=postgresql://<user>:<password>@127.0.0.1:<port>/<name>_test \
RAG_LOCAL_EMBEDDING_CACHE_DIR=<Xenova/multilingual-e5-small 캐시 경로> \
pnpm --filter @vscoke/api rag:eval
```

결과 JSON은 `output/rag-eval/`에 저장한다. 별칭 일치는 키워드 별칭이 확장 토큰을 만든 비율(검색 여부와
무관), recall@5는 상위 5개 원문 중 정답 원문 비율(정답이 5개보다 많으면 5로 나눔)이다. 답변 불가 검색
반환은 답변 불가 질문에서 청크가 1개 이상 검색된 비율로 **검색 전용 지표**다. 순위 기반 검색은 모든
질문에 후보를 돌려주므로 100%가 정상이며 최종 오답률이 아니다. 답할지 여부는 답변 모델의
`answerable`·`usedReferences`가 정하고, 운영의 실제 근거 없음 비율은 7절의 `outcome` 조회로 확인한다.
대리 corpus는 운영 불렛 문구·키워드·독립 사실을 포함하지 않으므로 수치는 같은 corpus의 변경 전후 비교에만 사용한다.

| locale | 시점                       | 별칭 일치(이전 관문 통과) | recall@5 | hit@5  | MRR   | 답변 불가 검색 반환 |
| ------ | -------------------------- | ------------------------- | -------- | ------ | ----- | ------------------- |
| ko-KR  | 관문·0.85 기준(`1c9ae385`) | 97.1%                     | 0.660    | 97.0%  | 0.894 | 20.0%               |
| ko-KR  | 순위 기반 검색             | 97.1%                     | 0.725    | 100.0% | 0.955 | 100.0%              |
| en-US  | 관문·0.85 기준(`1c9ae385`) | 61.8%                     | 0.347    | 54.5%  | 0.530 | 10.0%               |
| en-US  | 순위 기반 검색             | 61.8%                     | 0.683    | 97.0%  | 0.773 | 100.0%              |
| ja-JP  | 관문·0.85 기준(`1c9ae385`) | 35.3%                     | 0.137    | 27.3%  | 0.273 | 10.0%               |
| ja-JP  | 순위 기반 검색             | 35.3%                     | 0.674    | 97.0%  | 0.785 | 100.0%              |

순위 기반 검색에서 영어 기능어 제거·영문 단어 앞부분 일치를 빼면 en-US recall@5가 0.653, 별칭이 일치할
때만 키워드 검색을 하면 0.673으로 낮았다. vector 모드만 쓰면 en-US 0.624다. keyword 모드(벡터 장애 대체)는
잡음 처리 없이 en-US 답변 불가 검색 반환이 90%, 잡음 처리 후 40%다.

## 7. 분석과 기존 질문 로그

이력 질문 화면은 다음 `dataLayer` 이벤트를 사용한다.

| 이벤트                                | 발생 시점                          |
| ------------------------------------- | ---------------------------------- |
| `resume_readme_viewed`                | README 이력 페이지 진입            |
| `resume_chat_page_viewed`             | 이력 질문 페이지 진입              |
| `resume_rag_chat_composer_focused`    | 질문 입력창 첫 focus               |
| `resume_rag_chat_opened`              | 모바일 README에서 질문 페이지 열기 |
| `resume_rag_chat_topic_expanded`      | 추천 질문 주제 펼치기              |
| `resume_rag_chat_suggestion_selected` | 추천 질문 선택                     |
| `resume_rag_chat_submitted`           | 질문 API 전송                      |
| `resume_rag_chat_completed`           | 답변 수신                          |
| `resume_rag_chat_failed`              | API 또는 응답 계약 실패            |
| `resume_rag_chat_answer_viewed`       | README에서 준비한 답변 보기        |

공통 parameter는 `chat_entry_point`, `chat_locale`, `chat_keyword`, `chat_question_length`다. 완료
이벤트에는 `chat_evidence`, `chat_source_count`, 실패 이벤트에는 `chat_failure_reason`, 추천 주제
이벤트에는 `chat_topic_index`를 추가한다. 질문 원문, IP 주소와 계정 식별자는 보내지 않는다.

GTM에서는 이벤트별 Custom Event trigger와 같은 이름의 GA4 Event 태그를 만들고 Data Layer
Variable을 parameter로 매핑한다. `chat_keyword`, `chat_entry_point`, `chat_evidence`,
`chat_failure_reason`은 event-scoped custom dimension으로 등록한다. `NEXT_PUBLIC_GTM_ID` 없이
GA만 연결하면 같은 이벤트를 `gtag`로 보내고, GA와 GTM을 함께 설정하면 GTM 경로만 사용한다.

새 키워드는 `resume-rag-chat-analytics.ts`의 허용 목록에 정규화 값과 matcher를 추가한다. 점검
모드에서 차단된 요청은 전송·완료·실패 이벤트를 만들지 않는다.

`resume_rag_chat_logs`는 origin·rate limit·입력 검증을 통과해 답변 단계에 들어온 두 채널 요청의 결과를 한 행씩 기록한다. 응답 직전(실패는 오류
전달 직전)에 `channel`, `locale`, `outcome`(`simple-reply`/`no-evidence`/`answered`/`rejected`/`failed`),
`sourceCount`, `durationMs`, 실패 단계 `failureStage`를 저장한다. 같은 요청을 두 번 기록하지 않으며,
보존 중인 requestId 재시도처럼 답변 생성을 다시 하지 않는 요청은 기록하지 않는다. `answered`는
grounded=true 응답, `no-evidence`는 검색 0건이거나 모델이 답할 수 없다고 판단한(유효한 사용 근거가 없는)
응답이다(5절 표). `sourceCount`는 응답 sources 수, 즉 모델이 사용한 근거 수다. 결과 기록 실패는
경고 로그만 남기고 응답을 바꾸지 않는다. 저장 대화 저장 단계의 409처럼 기록 뒤의 실패는 반영하지 않는다.

질문 원문은 conversationId 없는 단일 턴 이력 질문에만 남긴다. 저장 대화와 메인 채팅 요청은
`questionText`/`questionHash` 없이 결과만 기록한다. 질문은 삭제·보존 정책이 적용되는
resume_chat_turns에만 저장하며 보존 기간이 다른 이 로그에 중복하지 않는다. 결과 행에는 대화 ID도
넣지 않는다. 이메일, 전화번호, Bearer/API key·token·secret은 마스킹하고 동일한 마스킹 결과의
반복 수는 `questionHash`로 집계한다. migration 이전 행의 결과 컬럼은 NULL이다.

같은 값으로 `chat.answer` 구조화 로그(channel, locale, outcome, grounded, sourceCount, durationMs)를
한 줄 남긴다. 질문·답변 원문과 출처 경로는 로그에 넣지 않는다.

최근 질문과 근거 없음 비율은 다음 조회로 확인한다.

```sql
SELECT "createdAt", "locale", "outcome", "sourceCount", "questionText"
FROM "resume_rag_chat_logs"
WHERE "questionText" IS NOT NULL
ORDER BY "createdAt" DESC
LIMIT 100;

SELECT "channel", "outcome", count(*)
FROM "resume_rag_chat_logs"
WHERE "createdAt" > now() - interval '1 day' AND "outcome" IS NOT NULL
GROUP BY 1, 2
ORDER BY 1, 2;
```

## 8. 구현과 회귀 검사

- 대화 저장/접근: resume-conversation.service.ts, resume-conversation.controller.ts
- 검색: resume-rag-retriever.service.ts, indexing/resume-vector-indexer.service.ts
- 맥락·프롬프트: resume-chat-history.ts, ai/resume-chat-prompt.ts
- 웹 복원: use-resume-conversation.ts, resume-conversation-client.ts
- 운영 가드: resume-rag.config.ts(검색 범위·유효 설정), resume-rag-readiness.ts,
  scripts/verify-resume-rag-readiness.ts, test/resume-rag-ops.integration-spec.ts
- 회귀: resume-conversation.service.spec.ts, resume-vector-search.spec.ts,
  resume-vector-indexer.service.spec.ts, resume-conversation-persistence.spec.ts

DTO를 변경하면 pnpm generate:types 및 pnpm check:api-contract를 실행한다.
실제 생성 품질은 mock 기반 회귀 테스트와 구분해 평가한다.
