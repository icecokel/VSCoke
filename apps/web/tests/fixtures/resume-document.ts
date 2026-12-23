import type { components } from "@/types/api";

export const resumeDocument: components["schemas"]["ResumeContentDto"] & { locale: "ko-KR" } = {
  locale: "ko-KR",
  name: "이상민",
  title: "비즈니스 가치를 만들고, 팀의 고통을 줄이는 개발자",
  contact: {
    email: "resume@example.com",
    phone: "+821000000000",
  },
  introduction: [
    "안녕하세요. 프론트엔드를 중심으로 제품과 운영에 필요한 기능을 개발해 온 이상민입니다.",
    "커머스, 모바일 WebView, 보험, 웹게임 등 다양한 경험을 했고, 최근에는 의료·임상 분석 제품을 개발하며 화면의 반응형·접근성·성능뿐 아니라 배포와 로그 저장·요청 추적까지 제품에 필요한 작업을 직접 맡고 있습니다.",
    "AI 개발 보조 도구는 코드 생성에만 사용하지 않습니다.",
    "운영팀에 필요한 기능을 시스템화하며, 프로젝트별 지침·Skill·Hook·PR 검증 기준을 두고, LLM Wiki와 MCP를 통해 Codex·Claude가 참고하게 했습니다.",
    "기술 자체보다 그 선택이 사용자와 팀의 다음 작업을 어떻게 바꾸는지를 중요하게 생각합니다.",
  ],
  totalExperience: "7년 5개월",
  lastUpdated: "2026.09",
  careers: [
    {
      id: "oprimed",
      company: "주식회사오프리메드",
      period: "2026.02 - 재직 중",
      employmentType: "정규직",
      role: "풀스택 개발자",
      projects: [
        {
          id: "medicalFrontendProductization",
          title: "의료·임상 분석 제품",
          descriptions: [
            {
              subtitle: "의료·임상 분석 화면 개발",
              detail:
                "의료·임상 분석 제품의 화면 개발과 접근성·성능 개선, 개발 환경 개선과 백엔드 작업을 함께 맡고 있습니다.",
              tasks: [
                "긴 분석 과정에서 조건 설정부터 결과 확인까지 이어지도록 입력·실행·결과·리포트 화면과 ECharts·Plotly 기반 비교 차트를 개발했습니다.",
                "화면 크기가 달라지거나 오류 후 재진입해도 사용자가 작업을 이어갈 수 있도록, 기획서에 없던 반응형·오류·재진입 동작을 제안하고 기획·디자인·백엔드 담당자와 정해 적용했습니다.",
                "입력 항목이 많은 화면에서 반복 입력과 마우스 이동의 피로를 줄이기 위해 키보드 탭 이동과 import 기능을 추가했습니다.",
                "이미지 요청과 UI 수정 범위를 줄이기 위해 이미지 기반 UI를 공통 컴포넌트로 바꾸고, 정적 이미지를 화면 크기별 WebP로 변환하는 빌드 작업을 추가했습니다. 빌드 기준 이미지 전송 용량은 계산상 약 95% 줄었고, 별도 Lighthouse 비교에서 LCP는 1.3초에서 1.0초, Speed Index는 3.4초에서 0.7초로 줄었습니다.",
                "같은 질병 목록을 화면마다 다시 요청하지 않도록 직접 조회 코드를 공통 TanStack Query hook으로 바꾸고, 캐시와 재요청 기준을 한곳에서 관리했습니다.",
              ],
            },
            {
              subtitle: "AI 개발 도구 활용 경험",
              tasks: [
                "AI가 의료·임상 용어와 화면 동작을 임의로 해석하지 않도록 프로젝트 지침, 작업별 Skill, 실행 Hook, PR 규칙을 저장소에 두고 Codex와 Claude가 참고하게 했습니다.",
                "비개발 직군도 도메인 자료를 쉽게 이해할 수 있도록 기획·히스토리 문서를 Markdown으로 옮기고, Codex·Claude에서 검색할 수 있는 로컬 LLM Wiki 기반으로 MCP 서버를 만들어 배포했습니다.",
              ],
            },
            {
              subtitle: "개발 환경과 백엔드 운영",
              skills:
                "Next.js, React, TypeScript, Tailwind CSS, Radix UI, TanStack Query, Zustand, React Hook Form, ECharts, Plotly, Vitest, Playwright, axe-core, GitHub Actions, Husky, Docker, Python, Django, Django REST Framework, PostgreSQL, Codex, Claude, MCP",
              tasks: [
                "Vite·Next.js Pages Router 기반으로 나뉘어 구조와 코드 작성 방식이 달랐던 프론트엔드 프로젝트 4개의 구조와 배포 흐름을 통일하고, 기존 코드를 공통 코딩 컨벤션에 맞춰 수정했습니다.",
                "수동 Docker 배포를 GitHub Actions로 전환하는 작업을 주도했으며, 배포 후 백엔드 HTTP 응답과 컨테이너 상태에 이상이 있으면 Actions Summary와 로그를 남기게 했습니다.",
                "타입·테스트·빌드 오류가 원격 브랜치에 올라가지 않도록 Husky pre-commit·pre-push에 typecheck·test·build를 연결했습니다.",
                "서비스 오류를 제품·환경·요청 단위로 추적하기 위해 세 백엔드의 로그를 업무 DB와 분리해 환경·서비스·요청 ID별로 저장했습니다. Admin에는 로그 조회와 프론트엔드 오류 보고 API를 추가하고, 프론트엔드 오류 유형을 서버 로그와 연결할 수 있게 매핑했습니다.",
              ],
            },
          ],
          fileRef: "oprimed-medical-frontend-productization",
        },
      ],
    },
    {
      id: "codecrayon",
      company: "주식회사 코드크레용",
      period: "2023.05 - 2025.07 (2년 3개월)",
      employmentType: "정규직",
      role: "프론트엔드 개발",
      projects: [
        {
          id: "shortimePlayground",
          title: "WebView 제품과 웹게임",
          descriptions: [
            {
              subtitle: "WebView 제품과 웹게임",
              tasks: [
                "영상 플랫폼에 반복해서 방문할 콘텐츠가 필요했지만 이벤트·게임을 앱에 넣으면 변경할 때마다 앱 배포를 기다려야 했습니다. WebView Playground를 제안해 프로토타입으로 시연했고, 채택 후에는 전용 프론트엔드 프로젝트 구축을 주도했습니다. 이후 운세·이벤트를 옮기고 기프트 코드·럭키드로우·설문으로 확장했습니다.",
                "사용자가 영상 시청 외에도 앱에서 가볍게 즐기고 다시 방문할 콘텐츠가 필요했습니다. Phaser 기반 플라잉팝과 보너스를 사용하는 열려라 참깨를 개발했습니다. 당시 DB 확인에 대한 본인 회고 기준 두 게임의 주간 고유 이용자는 약 2,000~3,000명이었습니다.",
                "앱·백엔드 담당자와 Flutter bridge·게임 API를 연동하고, 광고 완료·딥링크·Safari 오디오·중복 진행·timeout 문제를 처리했습니다.",
              ],
            },
          ],
          fileRef: "shortime-playground",
        },
        {
          id: "subtitleSystem",
          title: "AI 활용과 콘텐츠 운영 도구",
          descriptions: [
            {
              subtitle: "AI 활용과 콘텐츠 운영 도구",
              tasks: [
                "운영팀이 에피소드별 자막을 8개 언어로 반복 번역하는 부담을 줄이기 위해 CLI를 웹 도구로 옮기고 숏타임 백오피스에 편입했습니다. 본인 회고 기준 1명이 에피소드 1편에 약 3일 쓰던 작업을 하루 6~8편 처리하는 수준으로 바꿨습니다.",
                "사용자 리텐션을 높일 콘텐츠를 확보하고 백링크를 활용한 SEO 유입 전략을 검증하기 위해, 셀렉터스 상품 블로그 초안을 AI로 생성하는 프로토타입을 제작했습니다.",
                "운영팀이 세 영상 플랫폼을 반복 검색하는 시간을 줄이기 위해 후보 영상을 한 화면에 모았습니다. 비슷한 키워드 수에서 약 50분 걸리던 확인이 10분 이내가 됐다는 운영자 피드백을 받았습니다.",
              ],
            },
          ],
          fileRef: "translate",
        },
        {
          id: "commerceBackoffice",
          title: "고객용 커머스",
          descriptions: [
            {
              subtitle: "고객용 커머스",
              detail:
                "초기 멤버로 고객용 커머스와 판매자·운영자 화면, 모바일 WebView·웹게임, 콘텐츠 운영 도구를 프론트엔드 중심으로 개발했습니다.",
              tasks: [
                "국내외 사용자가 각자의 언어와 결제 환경에서 주문할 수 있도록 한국어·일본어·영어·번체 중국어를 제공하고, 해외 사용자 여부에 따라 국내 결제수단과 해외 카드·PayPal을 나눴습니다. 국가별 주소 입력과 해외 배송비도 주문 흐름에 연결했습니다.",
                "결제 이후에도 선물 수령부터 구매 확정, 클레임, 리뷰까지 이어지는 전체 흐름이 필요했습니다. 선물 수령·취소와 구매 확정, 반품·교환·환불과 부분 반품 금액 처리, 리뷰 목록·작성·수정과 사진 리뷰를 개발하고, 구매 확정 여부·동일 상품 주문 항목·반품 상태에 따라 리뷰 작성 조건을 나눴습니다.",
                "주 이용 환경이 모바일이었고 PC·모바일 화면을 각각 개발하는 공수가 다른 제품 작업에 영향을 주고 있었습니다. 고객 화면은 PC에서도 같은 App-like 모바일 UI를 사용하도록 구성했습니다.",
                "라이브 판매 참여자가 판매 흐름을 놓치지 않고 새로운 참여를 빠르게 인지할 수 있도록 상품·참여 상태를 5초마다 갱신했습니다. 신규 참여에는 confetti와 직접 제안한 AWS Polly 음성 안내를 연결했습니다.",
                "카테고리와 셀러샵의 무한 스크롤·목록 상태 복원을 함께 설계·구현했습니다.",
              ],
            },
            {
              subtitle: "판매자 화면과 운영자 백오피스",
              skills:
                "Next.js, React, TypeScript, MUI, Tailwind CSS, Jotai, SWR, React Hook Form, Toss Payments, PayPal, Phaser, Flutter InAppWebView, Branch.io, Airbridge, Node.js, Express, AWS Bedrock, OpenAI API, Google Cloud Translation, Axios, Cheerio",
              tasks: [
                "판매자가 상품과 여러 주문 정보를 넓은 화면에서 확인하고 직접 처리할 수 있도록 데스크톱 레이아웃의 상품·배송 설정과 주문·취소·교환·환불 화면을 개발했습니다.",
                "기존 담당자의 앱 개발 이동과 운영 요청 대응을 위해 Flutter Web 백오피스를 Next.js로 한 번에 교체하고 프론트엔드 구현을 단독으로 맡았습니다.",
                "운영팀이 상품·셀러 승인과 주문·클레임·정산·문의, 배너·검색 키워드를 직접 관리하도록 화면을 이관·개발하고 검색 초기화·Excel 내보내기·드래그 정렬을 추가했습니다.",
              ],
            },
          ],
          fileRef: "commerce-backoffice-product",
        },
      ],
    },
    {
      id: "allofthem",
      company: "all of them Co., Ltd. · Japan",
      period: "2021.07 - 2023.04 (1년 10개월)",
      employmentType: "정규직",
      role: "프론트엔드 개발자",
      projects: [
        {
          id: "insuranceSubscription",
          title: "공통 가입 진입과 성능 개선",
          descriptions: [
            {
              subtitle: "공통 가입 진입과 성능 개선",
              tasks: [
                "여러 고객사 페이지에서 같은 보험 가입 모달을 재사용할 수 있도록 공통 CDN SDK를 만들었습니다. API key와 노출 옵션은 설정으로 받고, 상품별 화면 자산은 planId 경로로 분리했습니다.",
                "가입 화면에서 흰 화면과 로더가 약 5초간 보여 초기 조회를 Promise.all로 묶고 고객 정보 조회를 앞당겼습니다. 추가 개선을 위해 담당 흐름을 Next.js로 옮겨 초기 데이터를 SSR에서 처리했으며, Lighthouse LCP 1.2초와 일본 현지 진입 시간 1.2~1.5초를 확인한 뒤 배포했습니다.",
              ],
            },
          ],
          fileRef: "allofthem-insurance-platform",
        },
        {
          id: "insuranceResponsive",
          title: "가입·운영 시스템",
          descriptions: [
            {
              subtitle: "가입·운영 시스템",
              skills:
                "React, Next.js, TypeScript, Redux, Context API, Java, Spring Boot, Doma2, MySQL, Redis, GraphQL, DynamoDB, S3, Sass, GitLab CI/CD",
              tasks: [
                "사용자가 보험료 확인부터 신청 완료까지 온라인에서 이어서 진행할 수 있도록 직업 기반 보험료 산정, 가입자 정보·고지, 카드 결제를 연결했습니다. 가입 단계가 긴 별도 암·입원보험에는 중도 저장·복원을 적용하고, 복원 시 카드 정보는 초기화했습니다.",
                "운영자가 보험 고객·거래·가입 이력과 계약·대리점 정보를 조회하고 파일 업무를 처리할 수 있도록 관리자 시스템과 별도 백오피스를 개발했습니다. 검색·상세 화면과 Spring 백엔드, CSV 파일 S3 저장 모듈, 지점·모집인·계약·결제·보험료 청구서 조회와 파일 업로드를 맡았습니다.",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "datalogics",
      company: "데이터로직스",
      period: "2020.08 - 2021.07 (1년)",
      employmentType: "정규직",
      role: "운영/유지보수 및 개발",
      projects: [
        {
          id: "consularCallCenter",
          title: "외교부 영사콜센터 유지보수",
          descriptions: [
            {
              subtitle: "외교부 영사콜센터 유지보수",
              tasks: [
                "영사콜센터의 운영 요구와 장애에 대응하기 위해 상담 애플리케이션의 기능 개선·버그 수정과 무료전화 앱 트러블슈팅을 맡았습니다. 설문 조사용 JSP 화면과 DB 배치 서버 연계 API도 개발했습니다.",
              ],
            },
          ],
        },
        {
          id: "smartDis",
          title: "Smart-DIS 데이터 마이그레이션과 실행 환경 전환",
          period: "2020.08 - 2020.09",
          descriptions: [
            {
              subtitle: "Smart-DIS 데이터 마이그레이션과 실행 환경 전환",
              skills:
                "Java, JavaScript, JSP, eGovFrame, MyBatis, MariaDB, Oracle, Linux, HTML, CSS",
              tasks: [
                "Smart-DIS를 데이터베이스·운영체제·네트워크 환경이 다른 기관에도 배포할 수 있도록 데이터 마이그레이션 기능을 개발하고 Oracle 쿼리를 MariaDB에서도 동작하게 했습니다. Linux 전용 기능은 Windows로 옮기고, 폐쇄망에서는 온라인 라이브러리를 대체한 뒤 운영 매뉴얼을 작성했습니다.",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "datalogicsInfra",
      company: "데이터로직스",
      period: "2017.08 - 2019.05 (1년 10개월)",
      employmentType: "정규직",
      role: "인프라 엔지니어",
      projects: [
        {
          id: "policyCoordination",
          title: "공공기관 인프라 구축과 운영",
          descriptions: [
            {
              subtitle: "공공기관 인프라 구축과 운영",
              skills: "Linux, Server, Network, L2/L3, Firewall, IPS, TMS, Backup",
              tasks: [
                "공공기관 시스템의 장애와 감사에 대응할 수 있도록 국무조정실의 세종·서울 서버와 네트워크·보안·백업 장비를 운영하고, 장애 복구·보안 감사·국정감사 준비를 맡았습니다.",
              ],
            },
          ],
        },
        {
          id: "socialSecurity",
          title: "사회보장정보원 고도화 사업",
          period: "2018.01 - 2018.02",
          descriptions: [
            {
              subtitle: "사회보장정보원 고도화 사업",
              tasks: [
                "신규 장비와 기관을 운영 일정에 맞춰 개통하기 위해 사회보장정보원 고도화 사업에서 장비 검수·마운팅·설치 테스트를 맡았습니다.",
              ],
            },
          ],
        },
        {
          id: "childProtection",
          title: "아동보호전문기관 구축 및 유지보수",
          period: "2017.08 - 2017.12",
          descriptions: [
            {
              subtitle: "아동보호전문기관 구축 및 유지보수",
              tasks: [
                "아동보호전문기관의 콜센터 이전과 신규 기관 개소에서는 장비 이전과 인프라 구축을 진행했습니다.",
              ],
            },
          ],
        },
      ],
    },
  ],
  education: [
    {
      school: "서일대학교",
      period: "2010.03 - 2017.02",
      status: "졸업",
      major: "정보통신학과",
    },
  ],
  skills: [
    "React",
    "CSS",
    "JavaScript",
    "TypeScript",
    "HTML5",
    "Java",
    "Spring Boot",
    "Spring Framework",
    "AWS",
    "Git",
    "GitLab",
    "MySQL",
    "Figma",
    "GraphQL",
  ],
  certifications: [
    {
      name: "하이브리드 앱 및 웹 개발자 양성과정",
      date: "2020.03",
      type: "기타",
      details: [
        "인프라에서 개발 직무로 전환하기 위해 Java·Spring 기반 웹과 REST API, Android·iOS 앱 개발 기초를 학습했습니다.",
      ],
    },
  ],
  links: [
    "https://vscoke.icecoke.kr/ko-KR",
    "https://github.com/icecokel",
    "https://vscoke.icecoke.kr/ko-KR/blog/dashboard",
  ],
  personalProjects: [
    {
      id: "worxphere",
      title: "웍스피어 채용 파이프라인 보드",
      description:
        "2026.08 · 가상 지원자 1,000건을 다루는 개인 과제입니다. 단계 변경의 확인·실패 복구, 전체 검색과 성능 검증의 판단 근거를 기록했습니다.",
      fileRef: "worxphere-recruitment-board",
    },
  ],
};
