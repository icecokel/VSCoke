import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
  registerDecorator,
} from 'class-validator';
import {
  ResumeContentDto,
  resumeLocales,
  type ResumeLocale,
} from '../resume/resume.dto';
import { parseResumeTemplate } from '../resume/resume-composition';

export const isBoundedJson = (value: unknown, depth = 0): boolean => {
  if (depth > 16) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= 100000;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value))
    return (
      value.length <= 500 &&
      value.every((entry: unknown) => isBoundedJson(entry, depth + 1))
    );
  if (
    typeof value !== 'object' ||
    Object.getPrototypeOf(value) !== Object.prototype
  )
    return false;
  return (
    Object.entries(value).length <= 100 &&
    Object.entries(value).every(
      ([key, entry]) =>
        key.length <= 160 &&
        !['__proto__', 'constructor', 'prototype'].includes(key) &&
        isBoundedJson(entry, depth + 1),
    )
  );
};
const text = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0;
const jsonRule =
  (name: string, check: (value: unknown) => boolean): PropertyDecorator =>
  (target, property) =>
    registerDecorator({
      name,
      target: target.constructor,
      propertyName: String(property),
      validator: {
        validate: (value: unknown) => isBoundedJson(value) && check(value),
        defaultMessage: () =>
          `${String(property)} has an invalid JSON structure`,
      },
    });
const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
export const validEvidence = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length <= 100 &&
  value.every((source: unknown) => {
    if (
      !object(source) ||
      ![
        'code',
        'git',
        'document',
        'user_statement',
        'external_report',
        'inference',
      ].includes(String(source.kind)) ||
      !text(source.locator) ||
      typeof source.as_of !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(source.as_of)
    )
      return false;
    const date = new Date(source.as_of);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === source.as_of
    );
  });
export const validMetric = (value: unknown): boolean =>
  value === null ||
  (object(value) &&
    ((typeof value.value === 'number' && Number.isFinite(value.value)) ||
      text(value.value)) &&
    text(value.unit) &&
    ['measured_by', 'environment', 'period', 'conditions'].every(
      (key) => value[key] === null || text(value[key]),
    ));

export class RevisionDto {
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedRevision: number;
}
export class CareerIdentityDto extends RevisionDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() id: string;
}
export class CareerExperienceDto extends CareerIdentityDto {
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(500) company: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(500) title: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  project: string | null = null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  publicTitle: string | null = null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  periodStart: string | null = null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  periodEnd: string | null = null;
}
export class CareerFactDto extends CareerIdentityDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() experienceId: string;
  @ApiProperty({
    enum: [
      'context',
      'decision',
      'action',
      'ownership',
      'collaboration',
      'validation',
      'result',
      'limitation',
    ],
  })
  @IsIn([
    'context',
    'decision',
    'action',
    'ownership',
    'collaboration',
    'validation',
    'result',
    'limitation',
  ])
  kind: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(20000) content: string;
  @ApiProperty({
    enum: ['confirmed', 'needs_confirmation', 'retracted'],
    default: 'needs_confirmation',
  })
  @IsIn(['confirmed', 'needs_confirmation', 'retracted'])
  verificationStatus: string = 'needs_confirmation';
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    description:
      'kind, locator, as_of(YYYY-MM-DD) 필수. 추가 내부 JSON 필드 보존',
  })
  @jsonRule('evidence', validEvidence)
  evidence: Record<string, unknown>[];
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description:
      'value, unit, measured_by, environment, period, conditions 필수. 미확인 측정 조건은 null',
  })
  @jsonRule('metric', validMetric)
  metric: Record<string, unknown> | null = null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(5000)
  claimBoundary: string | null = null;
  @ApiProperty({ enum: ['private', 'public'], default: 'private' })
  @IsIn(['private', 'public'])
  visibility: string = 'private';
}
export class CareerBulletFactDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() factId: string;
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  factRevision: number;
}
export class CareerBulletDto extends CareerIdentityDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() experienceId: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(20000) text: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  focus: string | null = null;
  @ApiProperty({
    enum: ['draft', 'ready', 'needs_review', 'retired'],
    default: 'draft',
  })
  @IsIn(['draft', 'ready', 'needs_review', 'retired'])
  status: string = 'draft';
  @ApiProperty({ enum: ['private', 'public'], default: 'private' })
  @IsIn(['private', 'public'])
  visibility: string = 'private';
  @ApiPropertyOptional({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  @jsonRule(
    'sourceRefs',
    (value) => Array.isArray(value) && value.every(object),
  )
  sourceRefs: Record<string, unknown>[] = [];
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  @Matches(/\S/)
  reviewNote: string | null = null;
  @ApiProperty({ type: [CareerBulletFactDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique((link: unknown) => (object(link) ? link.factId : link))
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerBulletFactDto)
  facts: CareerBulletFactDto[];
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  keywordIds: string[];
}
export class CareerKeywordDto extends CareerIdentityDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  key: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(500) label: string;
  @ApiProperty({ enum: ['technology', 'task', 'competency'] })
  @IsIn(['technology', 'task', 'competency'])
  kind: string;
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @Matches(/\S/, { each: true })
  @MaxLength(500, { each: true })
  aliases: string[];
}
export class CareerDataUpsertDto {
  @ApiProperty({ type: [CareerExperienceDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique((row: unknown) => (object(row) ? row.id : row))
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerExperienceDto)
  experiences: CareerExperienceDto[];
  @ApiProperty({ type: [CareerFactDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((row: unknown) => (object(row) ? row.id : row))
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerFactDto)
  facts: CareerFactDto[];
  @ApiProperty({ type: [CareerBulletDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((row: unknown) => (object(row) ? row.id : row))
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerBulletDto)
  bullets: CareerBulletDto[];
  @ApiProperty({ type: [CareerKeywordDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique((row: unknown) => (object(row) ? row.id : row))
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerKeywordDto)
  keywords: CareerKeywordDto[];
}
export class CareerDependencyDto {
  @ApiProperty({ enum: ['experience', 'fact', 'bullet', 'keyword'] })
  @IsIn(['experience', 'fact', 'bullet', 'keyword'])
  kind: 'experience' | 'fact' | 'bullet' | 'keyword';
  @ApiProperty({ format: 'uuid' }) @IsUUID() id: string;
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  revision: number;
}
export class ResumeVersionSaveDto extends RevisionDto {
  @ApiProperty()
  @IsString()
  @MaxLength(80)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  key: string;
  @ApiProperty({ enum: ['base', 'targeted'] })
  @IsIn(['base', 'targeted'])
  kind: string;
  @ApiProperty({ enum: ['front-end', 'product-engineer'] })
  @IsIn(['front-end', 'product-engineer'])
  track: string;
  @ApiProperty({ enum: resumeLocales })
  @IsIn(resumeLocales)
  locale: ResumeLocale;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  targetKey: string | null = null;
  @ApiProperty({ enum: ['private', 'public'], default: 'private' })
  @IsIn(['private', 'public'])
  visibility: string = 'private';
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  @ValidateIf((_object, value: unknown) => value !== null)
  @IsUUID()
  expectedCurrentVersionId: string | null;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(120) versionName: string;
  @ApiPropertyOptional({ type: String, nullable: true, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  parentVersionId: string | null = null;
  @ApiProperty({ type: ResumeContentDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => ResumeContentDto)
  content: ResumeContentDto;
  @ApiProperty({ type: [CareerDependencyDto] })
  @IsArray()
  @ArrayMaxSize(1000)
  @ArrayUnique((row: unknown) =>
    object(row) && typeof row.kind === 'string' && typeof row.id === 'string'
      ? `${row.kind}/${row.id}`
      : row,
  )
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerDependencyDto)
  dependencies: CareerDependencyDto[];
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    nullable: true,
  })
  @jsonRule('sourceRef', (value) => value === null || object(value))
  sourceRef: Record<string, unknown> | null = null;
}
export class ResumeVisibilityDto extends RevisionDto {
  @ApiProperty({ enum: ['private', 'public'] })
  @IsIn(['private', 'public'])
  visibility: 'private' | 'public';
}
export class ResumeDetailSaveDto extends RevisionDto {
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(500) title: string;
  @ApiProperty() @IsString() @MaxLength(100000) content: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  startDate: string | null = null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  endDate: string | null = null;
  @ApiProperty({ enum: ['private', 'public'], default: 'private' })
  @IsIn(['private', 'public'])
  visibility: string = 'private';
  @ApiProperty({ type: [CareerDependencyDto] })
  @IsArray()
  @ArrayMaxSize(1000)
  @ArrayUnique((row: unknown) =>
    object(row) && typeof row.kind === 'string' && typeof row.id === 'string'
      ? `${row.kind}/${row.id}`
      : row,
  )
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerDependencyDto)
  dependencies: CareerDependencyDto[];
}
export class ResumeSaveResultDto {
  @ApiProperty() documentId: string;
  @ApiProperty() key: string;
  @ApiProperty() locale: string;
  @ApiProperty() revision: number;
  @ApiProperty() versionId: string;
  @ApiProperty() versionName: string;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  currentVersionId: string | null;
  @ApiProperty() contentHash: string;
}
export class CareerDeleteResultDto {
  @ApiProperty({ description: '원본/문서/버전 ID 또는 상세 slug' }) id: string;
  @ApiProperty({
    description: '삭제 후 revision. 버전 삭제는 소유 문서 revision',
  })
  revision: number;
  @ApiProperty({ type: String, format: 'date-time' }) deletedAt: string;
}
export class ManagedResumeDto {
  @ApiProperty({ type: String, nullable: true, format: 'date-time' })
  deletedAt: string | null;
  @ApiProperty() id: string;
  @ApiProperty() key: string;
  @ApiProperty() locale: string;
  @ApiProperty() kind: string;
  @ApiProperty() track: string;
  @ApiProperty({ type: String, nullable: true }) targetKey: string | null;
  @ApiProperty() visibility: string;
  @ApiProperty() revision: number;
  @ApiProperty({ type: String, nullable: true, format: 'uuid' })
  currentVersionId: string | null;
}
export class CareerDataSnapshotDto {
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  experiences: Record<string, unknown>[];
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  facts: Record<string, unknown>[];
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  bullets: Record<string, unknown>[];
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  bulletFacts: Record<string, unknown>[];
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  keywords: Record<string, unknown>[];
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
  })
  bulletKeywords: Record<string, unknown>[];
}
export const careerBulletTracks = ['fe', 'pe'] as const;
export const careerBulletTiers = [
  'representative',
  'supporting',
  'hold',
] as const;
export const careerAiInvolvements = ['none', 'assisted', 'directed'] as const;
export const careerEvidenceLevels = [
  'source_verified',
  'document_reuse',
  'user_statement',
  'external_report',
] as const;
// 분류 값은 생략으로 지워지지 않도록 모든 필드를 필수로 받고, 미분류는 명시적 null로 표현한다.
const isPresent = (_object: object, value: unknown): boolean => value !== null;
const isGiven = (_object: object, value: unknown): boolean =>
  value !== null && value !== undefined;
export class CareerCurationIdentityDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() id: string;
  @ApiProperty({
    minimum: 0,
    description: '현재 curation_revision. 내용 revision과 별개',
  })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedCurationRevision: number;
}
export class CareerBulletCurationDto extends CareerCurationIdentityDto {
  @ApiProperty({
    type: [String],
    enum: careerBulletTracks,
    description: '빈 배열은 트랙 미분류. 저장 순서는 fe, pe로 정규화',
  })
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsIn(careerBulletTracks, { each: true })
  tracks: string[];
  @ApiProperty({
    type: String,
    enum: careerBulletTiers,
    nullable: true,
    description: 'null은 미분류',
  })
  @ValidateIf(isPresent)
  @IsIn(careerBulletTiers)
  tier: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: 80,
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
    description: '같은 사실의 변형 문장 묶음 키. 변형이 없으면 null',
  })
  @ValidateIf(isPresent)
  @IsString()
  @MaxLength(80)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  variantGroup: string | null;
  @ApiProperty({
    type: String,
    enum: careerAiInvolvements,
    nullable: true,
    description: 'null은 미확인',
  })
  @ValidateIf(isPresent)
  @IsIn(careerAiInvolvements)
  aiInvolvement: string | null;
  @ApiProperty({ type: String, nullable: true, maxLength: 2000 })
  @ValidateIf(isPresent)
  @IsString()
  @Matches(/\S/)
  @MaxLength(2000)
  curationNote: string | null;
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: 500,
    description:
      '이력서에 싣는 짧은 문장. 상세 원문 text와 별개이며 null은 미작성',
  })
  @ValidateIf(isPresent)
  @IsString()
  @Matches(/\S/)
  @MaxLength(500)
  shortText: string | null;
  // 아래 제목·번역·상세 연결은 생략하면 저장된 값을 유지한다. 한국어 제목·문장이 바뀌는데 그 번역을
  // 같이 보내지 않으면 서버가 번역을 비운다(옛 문장의 번역이 남지 않게 한다).
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 200,
    description: '이력서에 싣는 불렛 제목(한국어). 생략하면 유지',
  })
  @ValidateIf(isGiven)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @ValidateIf(isGiven)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  titleEn?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @ValidateIf(isGiven)
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  titleJa?: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 1500,
    description: 'shortText의 영어 번역. 줄 수가 shortText와 같아야 한다',
  })
  @ValidateIf(isGiven)
  @IsString()
  @Matches(/\S/)
  @MaxLength(1500)
  shortTextEn?: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 1500,
    description: 'shortText의 일본어 번역. 줄 수가 shortText와 같아야 한다',
  })
  @ValidateIf(isGiven)
  @IsString()
  @Matches(/\S/)
  @MaxLength(1500)
  shortTextJa?: string | null;
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 160,
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
    description: '이 불렛을 설명하는 상세 문서 slug. 생략하면 유지',
  })
  @ValidateIf(isGiven)
  @IsString()
  @MaxLength(160)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  detailSlug?: string | null;
}
export class CareerFactCurationDto extends CareerCurationIdentityDto {
  @ApiProperty({
    type: String,
    enum: careerEvidenceLevels,
    nullable: true,
    description: '여러 근거가 있으면 가장 강한 수준. null은 미분류',
  })
  @ValidateIf(isPresent)
  @IsIn(careerEvidenceLevels)
  evidenceLevel: string | null;
}
export class CareerCurationDto {
  @ApiProperty({ type: [CareerBulletCurationDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((row: unknown) => (object(row) ? row.id : row))
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerBulletCurationDto)
  bullets: CareerBulletCurationDto[];
  @ApiProperty({ type: [CareerFactCurationDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((row: unknown) => (object(row) ? row.id : row))
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => CareerFactCurationDto)
  facts: CareerFactCurationDto[];
}
export class CareerCurationRowResultDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ description: '갱신 후 curation_revision' })
  curationRevision: number;
  @ApiProperty({ type: String, format: 'date-time' }) curatedAt: string;
}
export class CareerCurationResultDto {
  @ApiProperty({ type: [CareerCurationRowResultDto] })
  bullets: CareerCurationRowResultDto[];
  @ApiProperty({ type: [CareerCurationRowResultDto] })
  facts: CareerCurationRowResultDto[];
}
export class CareerPublishResultDto {
  @ApiProperty() sourceItemId: string;
}
export class CareerDetailResultDto {
  @ApiProperty() slug: string;
  @ApiProperty() revision: number;
}
const keyPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const validCompositionBullets = (value: unknown): boolean => {
  if (!object(value)) return false;
  const ids = Object.values(value).flat();
  return (
    Object.keys(value).every((key) => keyPattern.test(key)) &&
    Object.values(value).every(Array.isArray) &&
    ids.length <= 200 &&
    ids.every((id) => typeof id === 'string' && uuidPattern.test(id)) &&
    new Set(ids).size === ids.length
  );
};
export const validCompositionRoles = (value: unknown): boolean =>
  object(value) &&
  Object.entries(value).every(
    ([key, role]) => keyPattern.test(key) && text(role),
  );
export class ResumeCompositionSaveDto extends RevisionDto {
  @ApiProperty({ description: '관리 화면에 보이는 이력서 이름' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  name: string;
  @ApiProperty({ description: '이력서 제목' })
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  title: string;
  @ApiProperty({
    enum: careerBulletTracks,
    description: '공통 정보에서 회사 설명·기술을 고르는 기준',
  })
  @IsIn(careerBulletTracks)
  profile: string;
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'string' },
    description: '회사 키별 역할 표기. 없으면 공통 정보의 역할',
  })
  @jsonRule('roles', validCompositionRoles)
  roles: Record<string, string> = {};
  @ApiProperty({
    type: 'object',
    additionalProperties: {
      type: 'array',
      items: { type: 'string', format: 'uuid' },
    },
    description: '회사 키별 불렛 id 배열. 배열 순서가 이력서의 순서',
  })
  @jsonRule('bullets', validCompositionBullets)
  bullets: Record<string, string[]>;
}
export class ResumeCompositionDto {
  @ApiProperty() key: string;
  @ApiProperty() name: string;
  @ApiProperty() title: string;
  @ApiProperty({ enum: careerBulletTracks }) profile: string;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' } })
  roles: Record<string, string>;
  @ApiProperty({
    type: 'object',
    additionalProperties: {
      type: 'array',
      items: { type: 'string', format: 'uuid' },
    },
  })
  bullets: Record<string, string[]>;
  @ApiProperty() revision: number;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt: string;
}
export class ResumeCompositionParamsDto {
  @ApiProperty({ maxLength: 80, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' })
  @IsString()
  @MaxLength(80)
  @Matches(keyPattern)
  key: string;
}
export class ResumeTemplateSaveDto extends RevisionDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      '모든 이력서가 같이 쓰는 정보. name, intro, companies[key,name]은 필수이고 그 밖의 칸은 보존',
  })
  @jsonRule(
    'content',
    (value) => object(value) && parseResumeTemplate(value) !== null,
  )
  content: Record<string, unknown>;
}
export class ResumeTemplateDto {
  @ApiProperty({ enum: resumeLocales }) locale: ResumeLocale;
  @ApiProperty({ type: 'object', additionalProperties: true })
  content: Record<string, unknown>;
  @ApiProperty() revision: number;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt: string;
}
export class ResumeTemplateParamsDto {
  @ApiProperty({ enum: resumeLocales })
  @IsIn(resumeLocales)
  locale: ResumeLocale;
}
