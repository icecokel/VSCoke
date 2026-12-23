import type { ResumeChatHistoryMessage } from '../resume-rag/resume-chat-history';
import { Inject, Injectable } from '@nestjs/common';
import type { ResumeRagChatRequestDto } from '../resume-rag/dto/resume-rag-chat-request.dto';
import type { ResumeRagChatResponseDto } from '../resume-rag/dto/resume-rag-chat-response.dto';
import {
  RESUME_RAG_CONFIG,
  type ResumeRagConfig,
} from '../resume-rag/resume-rag.config';
import { ResumeRagService } from '../resume-rag/resume-rag.service';
import type { MainChatModelDto } from './dto/main-chat-model.dto';

@Injectable()
export class MainChatService {
  constructor(
    private readonly resumeRagService: ResumeRagService,
    @Inject(RESUME_RAG_CONFIG)
    private readonly config: Pick<ResumeRagConfig, 'chatModel'>,
  ) {}

  getModel(): MainChatModelDto {
    return { model: this.config.chatModel };
  }

  answer(
    request: ResumeRagChatRequestDto,
    history?: ResumeChatHistoryMessage[],
  ): Promise<ResumeRagChatResponseDto> {
    return this.resumeRagService.answer(request, {
      channel: 'main',
      recordQuestion: false,
      ...(history?.length ? { history } : {}),
    });
  }
}
