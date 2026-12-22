import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ResumeRagSourceDto {
  @ApiProperty()
  title: string;

  @ApiProperty()
  sourcePath: string;

  @ApiProperty()
  sourceKey: string;

  @ApiPropertyOptional()
  sectionPath?: string;

  @ApiPropertyOptional()
  version?: string;

  // 이미 열려 있는 이전 화면은 문자열이 아니면 답변 전체를 버리므로 필드는 남긴다.
  @ApiProperty({
    deprecated: true,
    description: '항상 빈 문자열이다. 검색 원문은 브라우저로 보내지 않는다.',
  })
  excerpt: string;

  @ApiProperty()
  similarity: number;
}
