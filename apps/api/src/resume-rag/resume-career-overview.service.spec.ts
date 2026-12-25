import { Logger, NotFoundException } from '@nestjs/common';
import type { ResumeService } from '../resume/resume.service';
import { ResumeCareerOverviewService } from './resume-career-overview.service';

afterEach(() => jest.restoreAllMocks());

describe('ResumeCareerOverviewService', () => {
  it('선택한 이력서의 한국어 문서로 경력 개요를 만든다', async () => {
    const getDocument = jest.fn().mockResolvedValue({
      careers: [
        {
          id: 'c1',
          company: '가나다',
          role: '개발',
          period: '2024.01 - 2024.12',
          employmentType: '',
          projects: [],
        },
      ],
      education: [],
      totalExperience: '',
      contact: { email: 'hidden', phone: 'hidden' },
    });
    const service = new ResumeCareerOverviewService({
      getDocument,
    } as unknown as ResumeService);

    const overview = await service.load('fe');

    expect(getDocument).toHaveBeenCalledWith('ko-KR', 'fe');
    expect(overview?.content).toContain('- 가나다 | 개발 | 2024.01 - 2024.12');
    expect(overview?.content).not.toContain('hidden');
  });

  it('이력서를 읽지 못하면 개요 없이 진행하도록 undefined를 돌려준다', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const service = new ResumeCareerOverviewService({
      getDocument: jest.fn().mockRejectedValue(new NotFoundException()),
    } as unknown as ResumeService);

    await expect(service.load()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith({
      event: 'chat.career-overview',
      outcome: 'failed',
    });
  });
});
