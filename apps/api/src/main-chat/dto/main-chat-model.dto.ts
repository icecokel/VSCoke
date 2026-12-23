import { ApiProperty } from '@nestjs/swagger';

export class MainChatModelDto {
  @ApiProperty({
    description: '답변 생성에 사용하는 모델 ID',
    example: 'claude-sonnet-5-5',
  })
  model: string;
}
