import {
  PostBlockquote,
  PostCodeBlock,
  PostEmphasis,
  PostHeading1,
  PostHeading2,
  PostHeading3,
  PostInlineCode,
  PostLink,
  PostListItem,
  PostOrderedList,
  PostParagraph,
  PostStrong,
  PostUnorderedList,
} from "@/components/blog/blog-post-elements";
import { MermaidDiagram } from "@/components/blog/mermaid-diagram";

const DevIntroducingSkillsToAntigravityPost = () => {
  return (
    <>
      <PostHeading1>드디어 안티그래비티에 스킬스가 추가되었습니다.</PostHeading1>
      <PostHeading2>1. 들어가며: 왜 스킬스(Skills)인가요?</PostHeading2>
      <PostParagraph>
        개발자 여러분, 혹시 AI 에이전트와 협업하면서 &quot;이 에이전트가 내 프로젝트의 특정
        컨텍스트나 복잡한 도구 사용법을 미리 알고 있다면 얼마나 좋을까?&quot;라고 생각해보신 적
        없으신가요?
      </PostParagraph>
      <PostParagraph>
        {
          "단순한 프롬프트 엔지니어링만으로는 반복적이고 정교한 작업을 매번 설명하기에 한계가 있습니다. 이를 해결하기 위해 "
        }
        <PostStrong>
          <PostLink href={"https://antigravity.google"}>Antigravity</PostLink>
        </PostStrong>
        {" 팀은 "}
        <PostStrong>Skills</PostStrong>라는 새로운 개념을 도입했습니다.
      </PostParagraph>
      <PostBlockquote>
        <PostParagraph>
          {'"Skills are an open standard designed to extend an agent\'s capabilities." - '}
          <PostEmphasis>Antigravity Official Docs</PostEmphasis>
        </PostParagraph>
      </PostBlockquote>
      <PostHeading2>2. 핵심 원리와 특징 (Deep Dive)</PostHeading2>
      <PostParagraph>
        {"공식 문서에 따르면, Skills는 단순한 명령어 모음이 아닌 에이전트의 능력을 확장하는 "}
        <PostStrong>개방형 표준(Open Standard)</PostStrong>입니다.
      </PostParagraph>
      <PostHeading3>2.1 파일 시스템 기반의 확장</PostHeading3>
      <PostParagraph>
        Antigravity의 스킬은 파일 시스템을 기반으로 동작하여 누구나 쉽게 만들고 공유할 수 있습니다.
      </PostParagraph>
      <PostUnorderedList>
        <PostListItem>
          <PostParagraph>
            <PostStrong>구조</PostStrong>
            {": 각 스킬은 하나의 디렉토리로 구성되며, 핵심인 "}
            <PostInlineCode>SKILL.md</PostInlineCode>
            {" 파일을 포함합니다."}
          </PostParagraph>
        </PostListItem>
        <PostListItem>
          <PostParagraph>
            <PostStrong>SKILL.md</PostStrong>: 스킬의 메타데이터(이름, 설명)를 담은 YAML
            Frontmatter와 상세한 작업 지침으로 구성된 마크다운 파일입니다.
          </PostParagraph>
        </PostListItem>
        <PostListItem>
          <PostParagraph>
            <PostStrong>리소스</PostStrong>: 스크립트, 템플릿 파일 등을 포함하여 에이전트가 단독으로
            복잡한 작업을 수행할 수 있도록 지원합니다.
          </PostParagraph>
        </PostListItem>
      </PostUnorderedList>
      <PostHeading3>2.2 점진적 공개 (Progressive Disclosure)</PostHeading3>
      <PostParagraph>
        {"Skills의 가장 강력한 특징 중 하나는 "}
        <PostStrong>점진적 공개 패턴</PostStrong>을 따른다는 점입니다.
      </PostParagraph>
      <PostParagraph>
        모든 지식을 한 번에 주입하면 에이전트의 컨텍스트 창이 포화 상태(Context Saturation)가 되어
        성능이 저하될 수 있습니다. Antigravity는 이를 방지하기 위해 다음과 같이 동작합니다:
      </PostParagraph>
      <PostOrderedList start={1}>
        <PostListItem>
          <PostParagraph>
            <PostStrong>Discovery</PostStrong>: 대화 시작 시 에이전트는 사용 가능한 스킬의
            목록(이름, 설명)만 확인합니다.
          </PostParagraph>
        </PostListItem>
        <PostListItem>
          <PostParagraph>
            <PostStrong>Activation</PostStrong>: 사용자의 요청과 관련된 스킬이 발견되면, 그제야 해당
            스킬의 전체 지침(<PostInlineCode>SKILL.md</PostInlineCode>)을 읽어들입니다.
          </PostParagraph>
        </PostListItem>
        <PostListItem>
          <PostParagraph>
            <PostStrong>Execution</PostStrong>: 로드된 지침을 바탕으로 작업을 수행합니다.
          </PostParagraph>
        </PostListItem>
      </PostOrderedList>
      <MermaidDiagram
        chart={
          'flowchart LR\n  discovery["Discovery: 이름·설명만 확인"] --> activation["Activation: 관련 SKILL.md 로드"] --> execution["Execution: 지침을 바탕으로 작업"]'
        }
        description="에이전트가 스킬 목록을 먼저 확인하고, 관련 SKILL.md만 읽은 뒤 작업하는 점진적 공개 흐름"
      />
      <PostHeading3>2.3 유연한 스코프 (Scope)</PostHeading3>
      <PostParagraph>스킬은 두 가지 레벨에서 관리될 수 있습니다.</PostParagraph>
      <PostUnorderedList>
        <PostListItem>
          <PostParagraph>
            <PostStrong>Workspace Skills</PostStrong>
            {": 프로젝트 루트의 "}
            <PostInlineCode>.agent/skills/</PostInlineCode>에 위치하며, 해당 프로젝트에 특화된
            워크플로우를 정의합니다.
          </PostParagraph>
        </PostListItem>
        <PostListItem>
          <PostParagraph>
            <PostStrong>Global Skills</PostStrong>
            {": "}
            <PostInlineCode>~/.gemini/antigravity/skills/</PostInlineCode>에 위치하며, 모든
            프로젝트에서 공통으로 사용할 수 있는 개인용 유틸리티를 정의합니다.
          </PostParagraph>
        </PostListItem>
      </PostUnorderedList>
      <PostHeading2>3. 실무 적용 가이드 (With Code)</PostHeading2>
      <PostParagraph>
        실제로 프로젝트에 스킬을 어떻게 적용하는지 살펴보겠습니다. 예를 들어, 복잡한 데이터
        마이그레이션 작업을 수행하는 스킬을 만든다고 가정해 봅시다.
      </PostParagraph>
      <PostHeading3>
        1단계: 스킬 정의 (<PostInlineCode>SKILL.md</PostInlineCode>)
      </PostHeading3>
      <PostParagraph>
        {"먼저 "}
        <PostInlineCode>.agent/skills/migration-helper/SKILL.md</PostInlineCode>
        {" 파일을 생성합니다."}
      </PostParagraph>
      <PostCodeBlock
        code={
          "---\nname: Migration Helper\ndescription: 레거시 데이터베이스 스키마를 새로운 포맷으로 마이그레이션하는 것을 돕습니다.\n---\n\n# Migration Helper Guide\n\n이 스킬은 데이터 마이그레이션 시 안전한 절차를 보장하기 위해 설계되었습니다.\n작업 시작 전 다음 체크리스트를 반드시 확인하세요.\n\n1. 백업 확인\n2. 스키마 유효성 검사\n..."
        }
        language={"markdown"}
      />
      <PostHeading3>2단계: 에이전트에게 지시</PostHeading3>
      <PostParagraph>이제 Antigravity에게 다음과 같이 말하기만 하면 됩니다.</PostParagraph>
      <PostBlockquote>
        <PostParagraph>
          {'"Migration Helper 스킬을 사용해서 '}
          <PostInlineCode>users</PostInlineCode>
          {' 테이블 마이그레이션을 진행해줘."'}
        </PostParagraph>
      </PostBlockquote>
      <PostParagraph>
        {"에이전트는 이 요청을 인식하고 "}
        <PostInlineCode>Migration Helper</PostInlineCode>
        {" 스킬을 "}
        <PostStrong>동적</PostStrong>으로 로드하여, 명시된 절차대로 작업을 수행합니다.
      </PostParagraph>
      <PostCodeBlock
        code={
          '// 에이전트가 스킬을 참고하여 생성한 마이그레이션 스크립트 예시\nimport { MigrationInterface, QueryRunner } from "typeorm";\n\nexport class UserMigration1234567890123 implements MigrationInterface {\n    name = \'UserMigration1234567890123\';\n\n    public async up(queryRunner: QueryRunner): Promise<void> {\n        // SKILL.md의 지침에 따라 안전하게 컬럼을 추가합니다.\n        await queryRunner.query(`ALTER TABLE "user" ADD "isActive" boolean NOT NULL DEFAULT true`);\n    }\n    // ...\n}'
        }
        language={"typescript"}
      />
      <PostHeading2>4. 주의사항 및 한계점</PostHeading2>
      <PostParagraph>Skills 도입 시 몇 가지 주의할 점이 있습니다.</PostParagraph>
      <PostOrderedList start={1}>
        <PostListItem>
          <PostParagraph>
            <PostStrong>지침의 명확성</PostStrong>
            {": "}
            <PostInlineCode>SKILL.md</PostInlineCode>의 지침이 모호하면 에이전트도 혼란스러워합니다.
            사람에게 인수인계 문서를 작성하듯 구체적이고 명확해야 합니다.
          </PostParagraph>
        </PostListItem>
        <PostListItem>
          <PostParagraph>
            <PostStrong>의존성 관리</PostStrong>: 스킬 내에서 사용하는 외부 스크립트나 도구가
            있다면, 실행 환경에 해당 의존성이 설치되어 있는지 확인해야 합니다.
          </PostParagraph>
        </PostListItem>
      </PostOrderedList>
      <PostHeading2>5. 마치며 (참고 자료)</PostHeading2>
      <PostParagraph>
        {"Antigravity Skills는 에이전트를 단순한 코딩 조수에서 "}
        <PostStrong>특화된 전문가</PostStrong>로 진화시키는 열쇠입니다. 더 자세한 내용은 공식 문서를
        참고해 보세요.
      </PostParagraph>
      <PostUnorderedList>
        <PostListItem>
          <PostParagraph>
            <PostLink href={"https://antigravity.google"}>Antigravity 공식 문서 (Skills)</PostLink>
          </PostParagraph>
        </PostListItem>
        <PostListItem>
          <PostParagraph>
            <PostLink href={"https://antigravity.codes"}>Antigravity 소개</PostLink>
          </PostParagraph>
        </PostListItem>
      </PostUnorderedList>
      <PostParagraph>
        이제 여러분만의 노하우를 스킬로 정의하고, 에이전트와 더 강력한 시너지를 내보세요!
      </PostParagraph>
    </>
  );
};

export default DevIntroducingSkillsToAntigravityPost;
