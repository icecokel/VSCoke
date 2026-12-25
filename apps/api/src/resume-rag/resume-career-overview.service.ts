import { Injectable, Logger } from '@nestjs/common';
import { ResumeService } from '../resume/resume.service';
import { buildResumeCareerOverview } from './resume-career-overview';
import type { RetrievedResumeChunk } from './resume-rag-retriever.service';

@Injectable()
export class ResumeCareerOverviewService {
  private readonly logger = new Logger(ResumeCareerOverviewService.name);

  constructor(private readonly resumeService: ResumeService) {}

  // 개요는 답변을 돕는 보조 자료다. 이력서를 읽지 못해도 검색된 문서로 답할 수 있으므로 요청을
  // 실패시키지 않는다. 이력서는 한국어로만 발행한다.
  async load(resumeKey = 'pe'): Promise<RetrievedResumeChunk | undefined> {
    try {
      return buildResumeCareerOverview(
        await this.resumeService.getDocument('ko-KR', resumeKey),
        new Date(),
      );
    } catch {
      this.logger.warn({ event: 'chat.career-overview', outcome: 'failed' });
      return undefined;
    }
  }
}
