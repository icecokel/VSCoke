# Repository Agent Rules

코드, 테스트, 스크립트, 설정, API 계약, 파일명, 커밋, 브랜치 또는 worktree를 작성·수정·
리뷰·검증하는 작업에는 반드시 `$follow-vscoke-coding-convention` 스킬을 사용한다.

상세 규칙을 이 파일에 복제하지 않는다. 스킬이 읽는 `docs/coding-convention.md`를 코딩
컨벤션의 유일한 정책 원본으로 사용한다.

## 참고 문서

저장소에는 하네스(이 파일, 스킬, `docs/coding-convention.md`와 스킬이 읽는 문서)와 코드·배포가
직접 읽는 자료만 둔다. 로컬 실행, 배포, 운영, 채팅 지침, API 설계 계약 문서는 비공개 GitHub
Project `icecokel/projects/4`의 draft 항목으로 관리하며, 다른 문서에서는 「제목」으로 가리킨다.

- 목록:
  `gh project item-list 4 --owner icecokel --limit 100 --format json --jq '.items[].title'`
- 본문: 같은 명령의 `--jq`를
  `'.items[] | select(.title | contains("<제목 일부>")) | .content.body'`로 바꾼다.
- 문서를 고칠 때는 프로젝트 항목을 고치고 저장소에 사본을 다시 만들지 않는다.
- 새 계획, 설계, 검토 기록도 저장소가 아니라 프로젝트 항목으로 만든다.
