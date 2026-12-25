# Game Score Policy

확인 기준일: 2026-12-25

이 문서는 `POST /game/result`로 저장되는 공개 랭킹 점수의 서버 검증 기준을 정리한다. 게임 안의 점수 획득 공식을 정의하는 문서가 아니다. 현재 정책 원본은 [game-score-policy.ts](../apps/api/src/game/game-score-policy.ts)다.

## 현재 정책

현재 API에서 영속 랭킹으로 저장하는 게임 타입은 `SKY_DROP`과 `ARCADE_BASKETBALL`이다. Wordle은 현재 `POST /game/result` 랭킹 저장 타입에 포함되지 않는다.

Wordle은 서버 저장만 빠진 것이 아니라 점수 계산·누적·연승·랭킹 기능 자체가 없다. 성공·실패와 해당 판의 시도 횟수만 관리하며, 반복 플레이해도 점수는 쌓이지 않는다. 상세 동작은 [Wordle 게임 규칙](./wordle-game-rules.md)을 따른다.

| gameType          | score min | score max | playTime min | playTime max | max score/sec |
| ----------------- | --------- | --------- | ------------ | ------------ | ------------- |
| SKY_DROP          | 1         | 100000    | 1초          | 86400초      | 2000          |
| ARCADE_BASKETBALL | 1         | 124       | 30초         | 30초         | 5             |

서버는 다음 조건을 강제한다.

- `score`는 정수여야 한다.
- `score`는 게임별 최소/최대 범위 안에 있어야 한다.
- `playTime`은 필수값이다. 누락, `null`, 소수는 요청 검증에서 거절하므로 시간·속도 검사를 건너뛸 수 없다. 정수이면서 게임별 범위 안에 있어야 한다.
- `score / playTime`으로 계산한 전체 플레이의 평균 초당 점수가 상한을 넘을 수 없다. 실제 매초의 득점을 관찰하는 방식은 아니다.
- 정책이 등록되지 않은 `gameType`은 저장을 거부한다.
- 랭킹, 최고 점수, 등수 산정은 위 정책에 맞는 기존 기록만 사용한다. `playTime`이 필수가 되기 전에 저장되어 값이 비어 있는 기록은 점수 범위만 맞으면 산정에 포함한다.

농구는 플레이 시간 30초를 필수로 제출한다. 비행 680ms와 회수 780ms 동안 각 공은 다시 사용할
수 없으므로 두 공을 즉시 던져도 30초 안의 최대 슛은 42회다. 골은 1점이고 득점 구간 정중앙이면
1점, 3연속 골부터 골마다 1점을 더하므로 상한은 `2 × 2 + 40 × 3 = 124`점이다. 난이도 추첨값과
실제 플레이를 서버에서 재현하지 않으므로 이 정책은 점수 범위 검증이다.

2026-12-24 이전 기록은 보너스 없이 골마다 1점, 최대 42점이던 규칙으로 저장됐다. 새 정책 범위에
들어가므로 지우거나 환산하지 않고 같은 랭킹에 그대로 둔다.

## 제한값의 의미와 선정 근거

표의 100,000점과 평균 초당 2,000점은 서버에 설정된 고정 허용 상한이다. 현재 문서에는 이
수치를 선택한 별도의 계산식·측정 데이터가 기록되어 있지 않다. 게임 규칙으로 도출한 이론상
최대 득점, 실제 플레이의 달성 가능 점수 또는 외부 공식 표준으로 단정하지 않는다.

공통 [CreateGameHistoryDto](../apps/api/src/game/dto/create-game-history.dto.ts)는 점수를
1~1,000,000, 플레이 시간을 1~86,400초 범위로 먼저 검증한다. 이어서 게임별 정책이 적용되므로
Sky Drop의 최종 허용 상한은 100,000점이다. 이 차이는 검증 계층의 차이이며 Wordle 점수 지원을
뜻하지 않는다.

## 반복 플레이와 랭킹

[GameService](../apps/api/src/game/game.service.ts)는 정책에 맞는 기록 중 사용자별 최고 점수
한 건을 기준으로 랭킹을 조회한다. 여러 판의 점수를 합산하는 누적 랭킹이 아니다. 전체 랭킹은
사용자별 최고 기록을 추린 뒤 상위 10건을 표시하고, 최고 점수 조회도 합계가 아니라 최댓값을
사용한다. Wordle은 이 저장·랭킹 흐름에 참여하지 않는다.

## 점수 제출 응답의 등수

`rank`는 이번 판 점수보다 높은 **사용자별 최고 점수의 개수 + 1**이다. Top 10 밖도 숫자를
반환한다. 집계에 현재 사용자 자신의 과거 최고점도 포함되므로 이번 판이 자신의 최고점보다
낮으면 그 기록도 비교 대상이 된다. `allTimeRank`는 자신의 전체 최고점 기준,
`weeklyRank`는 KST 이번 주 최고점 기준이다. 동점은 높은 점수에 포함하지 않는다.
공개 `GET /game/result/:id`는 이 순위 필드를 생략하며 null로 변환하지 않는다.
서버의 점수·시간은 정수다. 제출에서는 둘 다 필수이고, DB의 `playTime` 열만 예전 기록을 위해
null을 허용한다.

## 운영 정리 기준

이미 저장된 비정상 기록은 즉시 삭제하기보다 먼저 랭킹 산정에서 제외한다. 실제 DB 정리는 사용자 영향과 공유 링크 영향을 확인한 뒤 운영자가 실행한다.

확인 쿼리:

```sql
WITH policy(game_type, min_score, max_score, min_play_time, max_play_time, max_score_per_second) AS (
  VALUES
    ('SKY_DROP', 1, 100000, 1, 86400, 2000),
    ('ARCADE_BASKETBALL', 1, 124, 30, 30, 5)
)
SELECT h.id, h.score, h."playTime", h."gameType", h."userId", h."createdAt"
FROM game_history h
LEFT JOIN policy p ON p.game_type = h."gameType"::text
WHERE p.game_type IS NULL
  OR h.score < p.min_score
  OR h.score > p.max_score
  OR (
    h."playTime" IS NOT NULL
    AND (
      h."playTime" < p.min_play_time
      OR h."playTime" > p.max_play_time
      OR h.score > h."playTime" * p.max_score_per_second
    )
  )
ORDER BY h."createdAt" DESC;
```

정리 방식은 삭제보다 별도 백업 후 삭제를 기본으로 한다.

```sql
CREATE TABLE IF NOT EXISTS game_history_invalid_backup AS
SELECT *
FROM game_history
WHERE false;

WITH policy(game_type, min_score, max_score, min_play_time, max_play_time, max_score_per_second) AS (
  VALUES
    ('SKY_DROP', 1, 100000, 1, 86400, 2000),
    ('ARCADE_BASKETBALL', 1, 124, 30, 30, 5)
)
INSERT INTO game_history_invalid_backup
SELECT h.*
FROM game_history h
LEFT JOIN policy p ON p.game_type = h."gameType"::text
WHERE p.game_type IS NULL
  OR h.score < p.min_score
  OR h.score > p.max_score
  OR (
    h."playTime" IS NOT NULL
    AND (
      h."playTime" < p.min_play_time
      OR h."playTime" > p.max_play_time
      OR h.score > h."playTime" * p.max_score_per_second
    )
  );
```

삭제는 백업 건수와 대상 건수를 대조한 뒤 별도 운영 작업으로 수행한다.

## 한계

일반 `POST /game/result`의 범위/속도 정책은 client-asserted 입력에 대한 1차 plausibility 방어선이며 경쟁 증명이 아니다.
