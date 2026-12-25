import {
  assembleResume,
  parseResumeTemplate,
  type CompositionBullet,
} from './resume-composition';

const template = parseResumeTemplate({
  name: '홍길동',
  contact: { email: 'test@example.test', phone: '' },
  intro: '첫 문단\n\n둘째 문단',
  education: [
    {
      school: '가상대학교',
      major: '컴퓨터공학',
      degree: '학사',
      period: '2010 - 2014',
      status: '졸업',
    },
  ],
  portfolio: [{ label: 'Site', url: 'https://example.test' }],
  activities: [
    { name: '교육', period: '2020.03', lines: ['첫 줄', '둘째 줄'] },
  ],
  companies: [
    {
      key: 'alpha',
      name: '알파',
      period: '2024 - 재직 중',
      role: '프로덕트 엔지니어',
      description: '알파 설명',
      tech: ['React', 'NestJS'],
      profiles: { fe: { description: '알파 FE 설명', tech: ['React'] } },
    },
    {
      key: 'beta',
      name: '베타',
      period: '',
      role: '',
      description: '',
      tech: [],
      projects: [
        {
          name: '운영',
          dbProjects: ['운영 A', '운영 B'],
          period: '2020 - 2021',
          role: '개발',
          tech: ['Java'],
        },
        {
          name: '인프라',
          dbProjects: ['인프라 A'],
          period: '2017 - 2019',
          role: '인프라 엔지니어',
          tech: [],
        },
      ],
    },
  ],
  // 조립에 쓰지 않는 칸은 무시한다.
  personalProjects: { Side: { line: '2026', links: {} } },
})!;
const bullet = (
  id: string,
  project: string | null = null,
  detailSlug: string | null = null,
): CompositionBullet => ({
  id,
  title: `제목 ${id}`,
  shortText: `${id} 첫 줄\n${id} 둘째 줄`,
  project,
  detailSlug,
});
const assemble = (
  bullets: Record<string, string[]>,
  rows: CompositionBullet[],
  profile = 'pe',
  roles: Record<string, string> = {},
) =>
  assembleResume({
    locale: 'ko-KR',
    composition: { key: 'pe', title: '이력서 제목', profile, roles, bullets },
    template,
    bullets: rows,
    lastUpdated: '2026.12',
  });

describe('parseResumeTemplate', () => {
  it.each([
    null,
    [],
    { name: ' ', intro: '소개', companies: [] },
    { name: '홍길동', companies: [] },
    { name: '홍길동', intro: '소개', companies: [{ key: 'alpha' }] },
    { name: '홍길동', intro: '소개', companies: ['alpha'] },
    { name: '홍길동', intro: '소개' },
  ])('이름·소개·회사 키가 없으면 공통 정보로 쓰지 않는다: %j', (value) => {
    expect(parseResumeTemplate(value)).toBeNull();
  });
});

describe('assembleResume', () => {
  it('조합 순서대로 회사와 불렛을 싣고 공통 정보를 채운다', () => {
    const result = assemble({ alpha: ['b', 'a'] }, [
      bullet('a'),
      bullet('b', null, 'detail-b'),
    ]);
    expect(result).toMatchObject({
      name: '홍길동',
      title: '이력서 제목',
      introduction: ['첫 문단', '둘째 문단'],
      lastUpdated: '2026.12',
      links: ['https://example.test'],
      education: [
        { school: '가상대학교', major: '컴퓨터공학 · 학사', status: '졸업' },
        { school: '교육', status: '교육 과정', major: '첫 줄 둘째 줄' },
      ],
      personalProjects: [],
    });
    expect(result.careers).toEqual([
      {
        id: 'pe-alpha',
        company: '알파',
        period: '2024 - 재직 중',
        employmentType: '',
        role: '프로덕트 엔지니어',
        achievement: '알파 설명\n\n기술: React, NestJS',
        projects: [
          {
            id: 'b',
            title: '제목 b',
            fileRef: 'detail-b',
            descriptions: [{ subtitle: '', tasks: ['b 첫 줄', 'b 둘째 줄'] }],
          },
          {
            id: 'a',
            title: '제목 a',
            descriptions: [{ subtitle: '', tasks: ['a 첫 줄', 'a 둘째 줄'] }],
          },
        ],
      },
    ]);
  });

  it('프로필과 조합의 역할 표기로 회사 설명·기술·역할을 바꾼다', () => {
    const [career] = assemble({ alpha: ['a'] }, [bullet('a')], 'fe', {
      alpha: '프론트엔드 개발자',
    }).careers;
    expect(career).toMatchObject({
      role: '프론트엔드 개발자',
      achievement: '알파 FE 설명\n\n기술: React',
    });
  });

  it('공통 정보의 프로젝트에 속한 불렛은 프로젝트별 경력 항목 하나로 묶는다', () => {
    const { careers } = assemble({ beta: ['a', 'c', 'b'] }, [
      bullet('a', '운영 A'),
      bullet('b', '운영 B'),
      bullet('c', '인프라 A'),
    ]);
    expect(careers).toEqual([
      {
        id: 'pe-beta-1',
        company: '베타',
        period: '2020 - 2021',
        employmentType: '',
        role: '개발',
        achievement: '기술: Java',
        projects: [
          {
            id: 'a',
            title: '운영',
            descriptions: [
              {
                subtitle: '',
                tasks: ['a 첫 줄', 'a 둘째 줄', 'b 첫 줄', 'b 둘째 줄'],
              },
            ],
          },
        ],
      },
      {
        id: 'pe-beta-2',
        company: '베타',
        period: '2017 - 2019',
        employmentType: '',
        role: '인프라 엔지니어',
        projects: [
          {
            id: 'c',
            title: '인프라',
            descriptions: [{ subtitle: '', tasks: ['c 첫 줄', 'c 둘째 줄'] }],
          },
        ],
      },
    ]);
  });

  it('공개할 수 없어 빠진 불렛과 불렛이 없는 회사는 싣지 않는다', () => {
    const { careers } = assemble({ alpha: ['gone'], beta: ['a', 'gone-too'] }, [
      bullet('a', '운영 A'),
    ]);
    expect(careers.map((career) => career.id)).toEqual(['pe-beta-1']);
    expect(careers[0].projects[0].descriptions[0].tasks).toHaveLength(2);
  });

  it('개인 프로젝트는 상세 문서가 있는 불렛만 싣고 언어별 머리말을 쓴다', () => {
    const result = assembleResume({
      locale: 'en-US',
      composition: {
        key: 'pe',
        title: '이력서 제목',
        profile: 'pe',
        roles: {},
        bullets: { alpha: ['a'], personal: ['p', 'q'] },
      },
      template: { ...template, titles: { pe: 'Resume title' } },
      bullets: [bullet('a'), bullet('p', 'Side', 'side'), bullet('q', 'Side')],
      lastUpdated: '2026.12',
    });
    expect(result.title).toBe('Resume title');
    expect(result.careers[0].achievement).toBe(
      '알파 설명\n\nTech: React, NestJS',
    );
    expect(result.personalProjects).toEqual([
      {
        id: 'p',
        title: '제목 p',
        description: 'p 첫 줄\np 둘째 줄',
        fileRef: 'side',
      },
    ]);
  });
});
