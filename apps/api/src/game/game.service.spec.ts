import { Test, TestingModule } from '@nestjs/testing';
import { GameService } from './game.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { GameHistory } from './entities/game-history.entity';
import { User } from '../auth/entities/user.entity';
import { CreateGameHistoryDto } from './dto/create-game-history.dto';
import { GameType } from './enums/game-type.enum';
import { Logger } from '@nestjs/common';

const numberMatcher: unknown = expect.any(Number);
let logSpy: jest.SpiedFunction<Logger['log']>;
let warnSpy: jest.SpiedFunction<Logger['warn']>;
let errorSpy: jest.SpiedFunction<Logger['error']>;

const mockQueryBuilder = {
  select: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  groupBy: jest.fn().mockReturnThis(),
  innerJoin: jest.fn().mockReturnThis(),
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  addOrderBy: jest.fn().mockReturnThis(),
  take: jest.fn().mockReturnThis(),
  getQuery: jest.fn().mockReturnValue('SELECT * FROM game_history'),
  getParameters: jest.fn().mockReturnValue({}),
  setParameters: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
  getRawOne: jest.fn(),
  andWhere: jest.fn().mockReturnThis(),
  subQuery: jest.fn().mockReturnThis(),
  from: jest.fn().mockReturnThis(),
};

const mockGameHistoryRepository = () => ({
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQueryBuilder),
  query: jest.fn(), // Raw query 지원
});

describe('GameService', () => {
  let service: GameService;
  let repository: ReturnType<typeof mockGameHistoryRepository>;

  beforeEach(async () => {
    // 각 테스트 전에 모든 모킹 초기화
    jest.clearAllMocks();
    logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'debug').mockImplementation();
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GameService,
        {
          provide: getRepositoryToken(GameHistory),
          useFactory: mockGameHistoryRepository,
        },
      ],
    }).compile();

    service = module.get<GameService>(GameService);
    repository = module.get(getRepositoryToken(GameHistory));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createHistory', () => {
    it('should create and save a game history with gameType', async () => {
      const user = new User();
      user.id = 'test-id';
      const createDto: CreateGameHistoryDto = {
        score: 100,
        gameType: GameType.SKY_DROP,
        playTime: 30,
      };
      const savedHistory = { id: 1, ...createDto, user };

      repository.create.mockReturnValue(savedHistory);
      repository.save.mockResolvedValue(savedHistory);

      const result = await service.createHistory(user, createDto);

      expect(repository.create).toHaveBeenCalledWith({
        ...createDto,
        user,
      });
      expect(repository.save).toHaveBeenCalledWith(savedHistory);
      expect(result).toEqual(savedHistory);
      expect(logSpy).toHaveBeenCalledWith({
        event: 'game.history',
        outcome: 'created',
        gameType: GameType.SKY_DROP,
        score: 100,
        playTimeSeconds: 30,
        durationMs: numberMatcher,
      });
      expect(JSON.stringify(logSpy.mock.calls)).not.toContain('test-id');
    });

    it('저장 실패 단계만 기록하고 원래 오류와 사용자 정보는 로그에 포함하지 않는다', async () => {
      const user = new User();
      user.id = 'private-user-id';
      const error = new Error('private database credential');
      repository.save.mockRejectedValue(error);

      await expect(
        service.createHistory(user, {
          score: 100,
          gameType: GameType.SKY_DROP,
          playTime: 30,
        }),
      ).rejects.toBe(error);

      expect(errorSpy).toHaveBeenCalledWith({
        event: 'game.history',
        outcome: 'failed',
        stage: 'persistence',
        gameType: GameType.SKY_DROP,
        durationMs: numberMatcher,
      });
      expect(JSON.stringify(errorSpy.mock.calls)).not.toMatch(
        /private-user-id|private database credential/,
      );
    });

    it('비정상적으로 큰 점수는 저장 전에 거절해야 함', async () => {
      const user = new User();
      user.id = 'test-id';
      const createDto: CreateGameHistoryDto = {
        score: 999999999,
        gameType: GameType.SKY_DROP,
        playTime: 1,
      };

      await expect(service.createHistory(user, createDto)).rejects.toThrow(
        'SKY_DROP score must be between 1 and 100000',
      );
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          event: 'game.history',
          outcome: 'rejected',
          stage: 'validation',
          gameType: GameType.SKY_DROP,
        }),
      );
    });

    it('플레이 시간 대비 불가능한 점수는 저장 전에 거절해야 함', async () => {
      const user = new User();
      user.id = 'test-id';
      const createDto: CreateGameHistoryDto = {
        score: 10000,
        gameType: GameType.SKY_DROP,
        playTime: 1,
      };

      await expect(service.createHistory(user, createDto)).rejects.toThrow(
        'SKY_DROP score exceeds allowed score rate',
      );
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('소수점 점수는 저장 전에 거절해야 함', async () => {
      const user = new User();
      user.id = 'test-id';
      const createDto: CreateGameHistoryDto = {
        score: 100.5,
        gameType: GameType.SKY_DROP,
        playTime: 30,
      };

      await expect(service.createHistory(user, createDto)).rejects.toThrow(
        'SKY_DROP score must be an integer',
      );
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('유효한 점수와 플레이 시간은 저장해야 함', async () => {
      const user = new User();
      user.id = 'test-id';
      const createDto: CreateGameHistoryDto = {
        score: 12000,
        gameType: GameType.SKY_DROP,
        playTime: 30,
      };
      const savedHistory = { id: 1, ...createDto, user };

      repository.create.mockReturnValue(savedHistory);
      repository.save.mockResolvedValue(savedHistory);

      const result = await service.createHistory(user, createDto);

      expect(repository.create).toHaveBeenCalledWith({
        ...createDto,
        user,
      });
      expect(repository.save).toHaveBeenCalledWith(savedHistory);
      expect(result).toEqual(savedHistory);
    });
  });

  describe('getRanking', () => {
    it('유저별 최고 점수만 반환해야 함 (gameType 필터 있음)', async () => {
      repository.query.mockResolvedValue([
        {
          score: 200,
          firstName: '홍길',
          lastName: '동',
          createdAt: new Date('2024-01-01'),
        },
        {
          score: 150,
          firstName: '김철',
          lastName: '수',
          createdAt: new Date('2024-01-02'),
        },
      ]);

      const result = await service.getRanking(GameType.SKY_DROP);

      expect(repository.query).toHaveBeenCalledWith(
        expect.stringContaining('gh.score BETWEEN $2 AND $3'),
        [GameType.SKY_DROP, 1, 100000, 1, 86400, 2000],
      );
      expect(result).toEqual([
        {
          score: 200,
          rank: 1,
          createdAt: new Date('2024-01-01'),
          user: { displayName: '홍길 동' },
        },
        {
          score: 150,
          rank: 2,
          createdAt: new Date('2024-01-02'),
          user: { displayName: '김철 수' },
        },
      ]);
      expect(repository.find).not.toHaveBeenCalled();
    });

    it('게임 타입별 유저 최고 점수만 필터링해야 함', async () => {
      const rows = [
        {
          score: 200,
          firstName: '홍길',
          lastName: '동',
          createdAt: new Date('2024-01-01'),
        },
      ];

      repository.query.mockResolvedValue(rows);

      const result = await service.getRanking(GameType.SKY_DROP);

      expect(repository.query).toHaveBeenCalledWith(
        expect.stringContaining('gh.score BETWEEN $2 AND $3'),
        [GameType.SKY_DROP, 1, 100000, 1, 86400, 2000],
      );
      expect(result).toEqual([
        {
          score: 200,
          rank: 1,
          createdAt: new Date('2024-01-01'),
          user: { displayName: '홍길 동' },
        },
      ]);
    });

    it('랭킹 대상이 없으면 빈 배열을 반환해야 함', async () => {
      repository.query.mockResolvedValue([]);

      const result = await service.getRanking(GameType.SKY_DROP);

      expect(result).toEqual([]);
      expect(repository.find).not.toHaveBeenCalled();
    });
  });

  describe('getUserBestScore', () => {
    it('should return user best score', async () => {
      mockQueryBuilder.getRawOne.mockResolvedValue({ maxScore: '100' });

      const result = await service.getUserBestScore('user1', GameType.SKY_DROP);

      expect(repository.createQueryBuilder).toHaveBeenCalled();
      expect(mockQueryBuilder.select).toHaveBeenCalledWith(
        'MAX(gh.score)',
        'maxScore',
      );
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'gh.userId = :userId',
        { userId: 'user1' },
      );
      expect(result).toBe(100);
    });

    it('should return 0 if no score found', async () => {
      mockQueryBuilder.getRawOne.mockResolvedValue({});

      const result = await service.getUserBestScore('user1', GameType.SKY_DROP);

      expect(result).toBe(0);
    });

    it('should apply date range filter', async () => {
      mockQueryBuilder.getRawOne.mockResolvedValue({ maxScore: '100' });
      const dateRange = {
        start: new Date('2024-01-01'),
        end: new Date('2024-01-07'),
      };

      await service.getUserBestScore('user1', GameType.SKY_DROP, dateRange);

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'gh.createdAt BETWEEN :start AND :end',
        dateRange,
      );
    });

    it('저장된 비정상 점수를 최고 점수 산정에서 제외해야 함', async () => {
      mockQueryBuilder.getRawOne.mockResolvedValue({ maxScore: '100' });

      await service.getUserBestScore('user1', GameType.SKY_DROP);

      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('gh.score BETWEEN :minScore AND :maxScore'),
        {
          minScore: 1,
          maxScore: 100000,
          minPlayTimeSeconds: 1,
          maxPlayTimeSeconds: 86400,
          maxScorePerSecond: 2000,
        },
      );
    });
  });

  describe('getUserRank', () => {
    it('Top 10 밖의 이번 판도 null 대신 숫자 등수를 반환한다', async () => {
      repository.query.mockResolvedValue([{ count: '25' }]);
      expect(await service.getUserRank('user1', 100, GameType.SKY_DROP)).toBe(
        26,
      );
    });

    it('should return user rank', async () => {
      repository.query.mockResolvedValue([{ count: '5' }]);

      const result = await service.getUserRank('user1', 100, GameType.SKY_DROP);

      expect(repository.query).toHaveBeenCalled();
      expect(result).toBe(6); // 5명보다 낮으면 6등
    });

    it('should apply date range filter to rank calculation', async () => {
      repository.query.mockResolvedValue([{ count: '2' }]);
      const dateRange = {
        start: new Date('2024-01-01'),
        end: new Date('2024-01-07'),
      };

      const result = await service.getUserRank(
        'user1',
        100,
        GameType.SKY_DROP,
        dateRange,
      );

      // Raw query에 dateRange 파라미터가 전달되어야 함
      expect(repository.query).toHaveBeenCalledWith(
        expect.stringContaining('BETWEEN'),
        [
          GameType.SKY_DROP,
          100,
          1,
          100000,
          1,
          86400,
          2000,
          dateRange.start,
          dateRange.end,
        ],
      );
      expect(result).toBe(3); // 2명보다 낮으면 3등
    });

    it('저장된 비정상 점수를 등수 산정에서 제외해야 함', async () => {
      repository.query.mockResolvedValue([{ count: '5' }]);

      await service.getUserRank('user1', 100, GameType.SKY_DROP);

      expect(repository.query).toHaveBeenCalledWith(
        expect.stringContaining('score BETWEEN $3 AND $4'),
        [GameType.SKY_DROP, 100, 1, 100000, 1, 86400, 2000],
      );
    });
  });
});
