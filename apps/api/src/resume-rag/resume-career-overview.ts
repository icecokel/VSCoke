import type { ResumeDocumentDto } from '../resume/resume.dto';
import type { RetrievedResumeChunk } from './resume-rag-retriever.service';

// 웹이 이 key를 보고 출처 링크를 README로 건다.
export const RESUME_CAREER_OVERVIEW_SOURCE_KEY = 'app:career-overview';

type CareerOverviewDocument = Pick<
  ResumeDocumentDto,
  'careers' | 'education' | 'totalExperience'
>;

// 연·월을 0부터 세는 달 번호로 바꿔 기간을 달 단위로 다룬다.
const toMonthIndex = (year: number, month: number): number =>
  year * 12 + month - 1;

const getSeoulDate = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);

// "2023.05 - 2025.07 (2년 3개월)", "2026.02 - 재직 중" 형식을 읽는다. 끝 날짜 자리에 날짜가
// 아닌 글자가 있으면 재직 중으로 보고 기준일의 달까지 센다.
const periodPattern =
  /^\s*(\d{4})\.(\d{1,2})\s*[-–~]\s*(?:(\d{4})\.(\d{1,2})|\S)/;

const toWorkedMonths = (
  period: string,
  currentMonth: number,
): number[] | undefined => {
  const match = periodPattern.exec(period);
  if (!match) return undefined;
  const start = toMonthIndex(Number(match[1]), Number(match[2]));
  const end = match[3]
    ? toMonthIndex(Number(match[3]), Number(match[4]))
    : currentMonth;
  if (end < start) return undefined;
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
};

// 이력서의 회사별 표기처럼 시작한 달과 끝난 달을 모두 센다. 이직한 달처럼 겹치는 달은 한 번만
// 세고, 읽지 못한 기간이 하나라도 있으면 틀린 합계를 내지 않도록 합계를 만들지 않는다.
const formatWorkedPeriodTotal = (
  periods: string[],
  currentMonth: number,
): string | undefined => {
  const workedMonths = new Set<number>();
  for (const period of periods) {
    const months = toWorkedMonths(period, currentMonth);
    if (!months) return undefined;
    months.forEach((month) => workedMonths.add(month));
  }
  if (workedMonths.size === 0) return undefined;
  const years = Math.floor(workedMonths.size / 12);
  const months = workedMonths.size % 12;
  return [years ? `${years}년` : '', months ? `${months}개월` : '']
    .filter(Boolean)
    .join(' ');
};

const formatEntry = (values: (string | undefined)[]): string =>
  `- ${values.filter((value) => value?.trim()).join(' | ')}`;

// 검색 결과는 순위 상위 문서 일부라 회사 목록·재직 기간·학력을 빠뜨릴 수 있다. 그런 질문에 틀린
// 답이 나가지 않도록 공개 이력서의 해당 항목만 모아 매번 함께 전달한다. 연락처는 넣지 않는다.
export const buildResumeCareerOverview = (
  document: CareerOverviewDocument,
  now: Date,
): RetrievedResumeChunk | undefined => {
  if (document.careers.length === 0) return undefined;
  const today = getSeoulDate(now);
  const [year, month] = today.split('-').map(Number);
  const statedTotal = document.totalExperience.trim();
  const workedTotal = formatWorkedPeriodTotal(
    document.careers.map((career) => career.period),
    toMonthIndex(year, month),
  );
  // 이력서에 총 경력이 적혀 있으면 그 표기를 따르고, 없을 때만 기간을 더한 값을 준다.
  const totalLine = statedTotal
    ? `총 경력: ${statedTotal}`
    : workedTotal &&
      `재직 기간 합계: 약 ${workedTotal} (이력서에 적힌 수치가 아니라 위 기간을 기준일까지 더한 값)`;
  const lines = [
    `공개 README 이력서에 실린 경력과 학력의 전체 목록이다. 기준일은 ${today}이다.`,
    '',
    '경력',
    ...document.careers.map((career) =>
      formatEntry([
        career.company,
        career.role,
        career.employmentType,
        career.period,
      ]),
    ),
    ...(totalLine ? [totalLine] : []),
    ...(document.education.length > 0
      ? [
          '',
          '학력·교육',
          ...document.education.map((education) =>
            formatEntry([
              education.school,
              education.major,
              education.period,
              education.status,
            ]),
          ),
        ]
      : []),
  ];
  return {
    id: 'career-overview',
    title: '경력 개요',
    content: lines.join('\n'),
    sourcePath: '/readme',
    sourceKey: RESUME_CAREER_OVERVIEW_SOURCE_KEY,
    citationMetadata: {},
    similarity: 1,
  };
};
