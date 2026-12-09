# 갈무리 픽셀 폰트

JEV 게임에서 사용하는 Galmuri11 Regular/Bold WOFF2 원본은
[quiple/galmuri](https://github.com/quiple/galmuri)의 커밋
`71e1cacf1437a11220307120e63e30bc275312d4`에서 가져왔다.

원본 두 파일(약 660KiB)을 통째로 내려받지 않도록 글자 묶음별 WOFF2로 나눠
`apps/web/public/fonts/galmuri/`에 둔다. 글리프와 이름 정보는 바꾸지 않고 묶음별로 덜어내기만 했다.
원본을 받아 `scripts/split-galmuri-font.py`(fonttools, brotli 필요)를 실행하면 같은 파일과
`@font-face` 규칙을 다시 만들 수 있다.

저작권과 SIL Open Font License 1.1 원문은 [galmuri.txt](./galmuri.txt)를 따른다.
