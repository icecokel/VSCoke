import { ResumeChatConversation } from './entities/resume-chat-conversation.entity';
import { ResumeChatTurn } from './entities/resume-chat-turn.entity';
import { ResumeConversationController } from './resume-conversation.controller';
import { ResumeConversationService } from './resume-conversation.service';
import { ResumeConversationRateLimitGuard } from './resume-conversation-rate-limit.guard';
import { Inject, Logger, Module, type OnModuleInit } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  RESUME_RAG_CHAT_PROVIDER,
  type ChatProvider,
} from './ai/chat-provider';
import {
  RESUME_RAG_EMBEDDING_PROVIDER,
  type EmbeddingProvider,
} from './ai/embedding-provider';
import {
  createChatProvider,
  createEmbeddingProvider,
} from './ai/resume-rag-ai-provider.factory';
import { ResumeImportBatch } from './entities/resume-import-batch.entity';
import { ResumeRagChatLog } from './entities/resume-rag-chat-log.entity';
import { ResumeRagKeywordGroupEntity } from './entities/resume-rag-keyword-group.entity';
import { ResumeRagKeywordTerm } from './entities/resume-rag-keyword-term.entity';
import { ResumeSourceItem } from './entities/resume-source-item.entity';
import { ResumeVectorChunk } from './entities/resume-vector-chunk.entity';
import { ResumeSourceItemImportService } from './import/resume-source-item-import.service';
import { ResumeSourceItemChunker } from './indexing/resume-source-item-chunker';
import { ResumeVectorIndexerService } from './indexing/resume-vector-indexer.service';
import {
  RESUME_RAG_CONFIG,
  type ResumeRagConfig,
  assertResumeRagSearchScope,
  describeResumeRagConfig,
  getResumeRagConfig,
} from './resume-rag.config';
import { ResumeModule } from '../resume/resume.module';
import { ResumeCareerOverviewService } from './resume-career-overview.service';
import { ResumeRagController } from './resume-rag.controller';
import { ResumeRagChatLogService } from './resume-rag-chat-log.service';
import { ResumeRagKeywordService } from './resume-rag-keyword.service';
import { ResumeRagOriginGuard } from './resume-rag-origin.guard';
import { ResumeRagRateLimitGuard } from './resume-rag-rate-limit.guard';
import { ResumeRagRetrieverService } from './resume-rag-retriever.service';
import { ResumeRagService } from './resume-rag.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ResumeImportBatch,
      ResumeChatConversation,
      ResumeChatTurn,
      ResumeRagChatLog,
      ResumeRagKeywordGroupEntity,
      ResumeRagKeywordTerm,
      ResumeSourceItem,
      ResumeVectorChunk,
    ]),
    ResumeModule,
  ],
  controllers: [ResumeRagController, ResumeConversationController],
  providers: [
    ResumeCareerOverviewService,
    ResumeConversationService,
    ResumeConversationRateLimitGuard,
    ResumeRagOriginGuard,
    ResumeRagRateLimitGuard,
    ResumeRagChatLogService,
    ResumeSourceItemImportService,
    ResumeSourceItemChunker,
    ResumeVectorIndexerService,
    ResumeRagKeywordService,
    ResumeRagRetrieverService,
    ResumeRagService,
    {
      provide: RESUME_RAG_CONFIG,
      useFactory: (): ResumeRagConfig => getResumeRagConfig(),
    },
    {
      provide: RESUME_RAG_EMBEDDING_PROVIDER,
      useFactory: (config: ResumeRagConfig): EmbeddingProvider =>
        createEmbeddingProvider(config),
      inject: [RESUME_RAG_CONFIG],
    },
    {
      provide: RESUME_RAG_CHAT_PROVIDER,
      useFactory: (config: ResumeRagConfig): ChatProvider =>
        createChatProvider(config),
      inject: [RESUME_RAG_CONFIG],
    },
  ],
  exports: [
    RESUME_RAG_CONFIG,
    ResumeConversationService,
    ResumeRagOriginGuard,
    ResumeRagService,
    ResumeSourceItemImportService,
    ResumeVectorIndexerService,
  ],
})
export class ResumeRagModule implements OnModuleInit {
  private readonly logger = new Logger(ResumeRagModule.name);

  constructor(
    @Inject(RESUME_RAG_CONFIG) private readonly config: ResumeRagConfig,
  ) {}

  // 검색 범위가 빈 설정은 기동을 실패시켜 배포 health 검사와 자동 복구가 동작하게 한다.
  onModuleInit(): void {
    assertResumeRagSearchScope(this.config);
    this.logger.log({
      event: 'rag.config',
      ...describeResumeRagConfig(this.config),
    });
    if (this.config.ignoredSettings?.length) {
      this.logger.warn({
        event: 'rag.config.ignored',
        settings: this.config.ignoredSettings,
      });
    }
  }
}
