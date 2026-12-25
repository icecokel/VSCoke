import {
  RESUME_CAREER_OVERVIEW_SOURCE_KEY,
  buildResumeCareerOverview,
} from './resume-career-overview';

const career = (company: string, role: string, period: string) => ({
  id: company,
  company,
  role,
  period,
  employmentType: '',
  projects: [],
});

const document = {
  careers: [
    career('가나다', '프로덕트 엔지니어', '2026.02 - 재직 중'),
    career('라마바', '프론트엔드 개발', '2023.05 - 2025.07 (2년 3개월)'),
    career('사아자', '인프라 엔지니어', '2021.07 - 2023.05 (1년 11개월)'),
  ],
  education: [
    {
      school: '차카대학교',
      major: '정보통신학과',
      period: '2010.03 - 2014.02',
      status: '졸업',
    },
  ],
  totalExperience: '',
};

// 한국 시간으로는 이미 2026-12-25다.
const now = new Date('2026-12-24T16:00:00Z');

describe('buildResumeCareerOverview', () => {
  it('회사·직무·기간·학력과 한국 기준일을 한 문서로 만든다', () => {
    const overview = buildResumeCareerOverview(document, now);

    expect(overview).toMatchObject({
      title: '경력 개요',
      sourcePath: '/readme',
      sourceKey: RESUME_CAREER_OVERVIEW_SOURCE_KEY,
    });
    expect(overview?.content).toContain('기준일은 2026-12-25이다');
    expect(overview?.content).toContain(
      '- 가나다 | 프로덕트 엔지니어 | 2026.02 - 재직 중',
    );
    expect(overview?.content).toContain(
      '- 라마바 | 프론트엔드 개발 | 2023.05 - 2025.07 (2년 3개월)',
    );
    expect(overview?.content).toContain(
      '- 차카대학교 | 정보통신학과 | 2010.03 - 2014.02 | 졸업',
    );
  });

  it('재직 기간을 기준일까지 더하고 겹치는 달은 한 번만 센다', () => {
    // 2021.07~2025.07 49개월(2023.05는 한 번) + 2026.02~2026.12 11개월 = 60개월
    expect(buildResumeCareerOverview(document, now)?.content).toContain(
      '재직 기간 합계: 약 5년 (이력서에 적힌 수치가 아니라',
    );
  });

  it('이력서에 총 경력이 적혀 있으면 계산하지 않고 그 표기를 쓴다', () => {
    const content = buildResumeCareerOverview(
      { ...document, totalExperience: '7년' },
      now,
    )?.content;

    expect(content).toContain('총 경력: 7년');
    expect(content).not.toContain('재직 기간 합계');
  });

  it('읽지 못한 기간이 있으면 합계를 만들지 않는다', () => {
    const content = buildResumeCareerOverview(
      {
        ...document,
        careers: [...document.careers, career('타파하', '개발', '2019년 봄')],
      },
      now,
    )?.content;

    expect(content).toContain('- 타파하 | 개발 | 2019년 봄');
    expect(content).not.toContain('합계');
  });

  it('경력이 없으면 문서를 만들지 않는다', () => {
    expect(
      buildResumeCareerOverview({ ...document, careers: [] }, now),
    ).toBeUndefined();
  });
});
