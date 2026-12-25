import type {
  ResumeCareerDto,
  ResumeContentDto,
  ResumeLocale,
  ResumeProjectDto,
} from './resume.dto';

// 조합(불렛 id)과 공통 정보, 현재 불렛 문장으로 공개 이력서 본문을 만든다. DB를 읽지 않는 순수 함수다.
type Section = {
  description: string;
  tech: string[];
  role: string;
};
type TemplateProject = {
  name: string;
  period: string;
  role: string;
  tech: string[];
  // career_experiences.project 값. 이 프로젝트의 불렛은 하나의 경력 항목으로 묶는다.
  dbProjects: string[];
};
type TemplateCompany = Section & {
  key: string;
  name: string;
  period: string;
  profiles: Record<string, Partial<Section>>;
  projects: TemplateProject[];
};
export type ResumeTemplate = {
  name: string;
  contact: { email: string; phone: string };
  intro: string;
  education: {
    school: string;
    major: string;
    degree: string;
    period: string;
    status: string;
  }[];
  portfolio: { url: string }[];
  activities: { name: string; period: string; lines: string[] }[];
  companies: TemplateCompany[];
  // 이력서 키별 제목. 없으면 조합의 제목을 쓴다(번역한 공통 정보에서 사용).
  titles: Record<string, string>;
};
export type CompositionBullet = {
  id: string;
  title: string;
  shortText: string;
  project: string | null;
  detailSlug: string | null;
};
export type ResumeComposition = {
  key: string;
  title: string;
  profile: string;
  roles: Record<string, string>;
  bullets: Record<string, string[]>;
};

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const string = (value: unknown): string =>
  typeof value === 'string' ? value : '';
const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
const records = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter(record) : [];
const stringMap = (value: unknown): Record<string, string> =>
  record(value)
    ? Object.fromEntries(
        Object.entries(value).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      )
    : {};
const section = (value: Record<string, unknown>): Partial<Section> => ({
  ...(typeof value.description === 'string'
    ? { description: value.description }
    : {}),
  ...(Array.isArray(value.tech) ? { tech: strings(value.tech) } : {}),
  ...(typeof value.role === 'string' ? { role: value.role } : {}),
});

// 저장된 JSON에서 본문 조립에 쓰는 칸만 읽는다. 이름·소개·회사 키가 없으면 공통 정보로 쓰지 않는다.
export const parseResumeTemplate = (value: unknown): ResumeTemplate | null => {
  if (!record(value) || !string(value.name).trim() || !string(value.intro))
    return null;
  const companies = records(value.companies);
  if (
    !Array.isArray(value.companies) ||
    companies.length !== value.companies.length ||
    companies.some(
      (company) => !string(company.key).trim() || !string(company.name).trim(),
    )
  )
    return null;
  const contact = record(value.contact) ? value.contact : {};
  return {
    name: string(value.name),
    contact: { email: string(contact.email), phone: string(contact.phone) },
    intro: string(value.intro),
    education: records(value.education).map((item) => ({
      school: string(item.school),
      major: string(item.major),
      degree: string(item.degree),
      period: string(item.period),
      status: string(item.status),
    })),
    portfolio: records(value.portfolio)
      .map((item) => ({ url: string(item.url) }))
      .filter((item) => item.url),
    activities: records(value.activities).map((item) => ({
      name: string(item.name),
      period: string(item.period),
      lines: strings(item.lines),
    })),
    companies: companies.map((company) => ({
      key: string(company.key),
      name: string(company.name),
      period: string(company.period),
      role: string(company.role),
      description: string(company.description),
      tech: strings(company.tech),
      profiles: record(company.profiles)
        ? Object.fromEntries(
            Object.entries(company.profiles)
              .filter((entry): entry is [string, Record<string, unknown>] =>
                record(entry[1]),
              )
              .map(([profile, fields]) => [profile, section(fields)]),
          )
        : {},
      projects: records(company.projects).map((project) => ({
        name: string(project.name),
        period: string(project.period),
        role: string(project.role),
        tech: strings(project.tech),
        dbProjects: strings(project.dbProjects),
      })),
    })),
    titles: stringMap(value.titles),
  };
};

// 웹이 경력 요약의 마지막 줄에서 기술 목록을 분리할 때 쓰는 머리말과 같아야 한다.
const labels: Record<ResumeLocale, { tech: string; activity: string }> = {
  'ko-KR': { tech: '기술', activity: '교육 과정' },
  'en-US': { tech: 'Tech', activity: 'Training' },
  'ja-JP': { tech: '技術', activity: '教育課程' },
};
export const shortTextLines = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
const summary = (description: string, tech: string[], label: string) => {
  const text = [
    description.trim(),
    tech.length ? `${label}: ${tech.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  return text ? { achievement: text } : {};
};

export const assembleResume = (input: {
  locale: ResumeLocale;
  composition: ResumeComposition;
  template: ResumeTemplate;
  // 지금 공개할 수 있는 불렛만 받는다. 여기에 없는 id는 본문에서 뺀다.
  bullets: CompositionBullet[];
  lastUpdated: string;
}): ResumeContentDto => {
  const { locale, composition, template } = input;
  const byId = new Map(input.bullets.map((bullet) => [bullet.id, bullet]));
  const label = labels[locale];
  const selected = (companyKey: string): CompositionBullet[] =>
    (composition.bullets[companyKey] ?? [])
      .map((id) => byId.get(id))
      .filter((bullet): bullet is CompositionBullet => Boolean(bullet));
  const careers: ResumeCareerDto[] = [];
  for (const company of template.companies) {
    const fields = { ...company, ...company.profiles[composition.profile] };
    const own: ResumeProjectDto[] = [];
    const grouped = new Map<TemplateProject, CompositionBullet[]>();
    const order: (TemplateProject | null)[] = [];
    for (const bullet of selected(company.key)) {
      const project =
        company.projects.find(
          ({ dbProjects }) =>
            bullet.project !== null && dbProjects.includes(bullet.project),
        ) ?? null;
      if (!order.includes(project)) order.push(project);
      if (project)
        grouped.set(project, [...(grouped.get(project) ?? []), bullet]);
      else
        own.push({
          id: bullet.id,
          title: bullet.title,
          ...(bullet.detailSlug ? { fileRef: bullet.detailSlug } : {}),
          descriptions: [
            { subtitle: '', tasks: shortTextLines(bullet.shortText) },
          ],
        });
    }
    for (const project of order) {
      if (!project) {
        careers.push({
          id: `${composition.key}-${company.key}`,
          company: fields.name,
          period: fields.period,
          employmentType: '',
          role: composition.roles[company.key] ?? fields.role,
          ...summary(fields.description, fields.tech, label.tech),
          projects: own,
        });
        continue;
      }
      const bullets = grouped.get(project) ?? [];
      careers.push({
        id: `${composition.key}-${company.key}-${company.projects.indexOf(project) + 1}`,
        company: fields.name,
        period: project.period,
        employmentType: '',
        role: project.role,
        ...summary('', project.tech, label.tech),
        projects: [
          {
            id: bullets[0].id,
            title: project.name,
            descriptions: [
              {
                subtitle: '',
                tasks: bullets.flatMap((bullet) =>
                  shortTextLines(bullet.shortText),
                ),
              },
            ],
          },
        ],
      });
    }
  }
  return {
    name: template.name,
    title: template.titles[composition.key] ?? composition.title,
    contact: template.contact,
    introduction: template.intro
      .split(/\n+/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean),
    totalExperience: '',
    lastUpdated: input.lastUpdated,
    careers,
    education: [
      ...template.education.map((item) => ({
        school: item.school,
        period: item.period,
        status: item.status,
        major: [item.major, item.degree].filter(Boolean).join(' · '),
      })),
      ...template.activities.map((item) => ({
        school: item.name,
        period: item.period,
        status: label.activity,
        major: item.lines.join(' '),
      })),
    ],
    skills: [],
    certifications: [],
    links: template.portfolio.map((item) => item.url),
    // 상세 문서가 공개된 개인 프로젝트만 싣는다(공개 계약상 fileRef가 필수다).
    personalProjects: selected('personal')
      .filter((bullet) => bullet.detailSlug)
      .map((bullet) => ({
        id: bullet.id,
        title: bullet.title,
        description: shortTextLines(bullet.shortText).join('\n'),
        fileRef: bullet.detailSlug as string,
      })),
  };
};
