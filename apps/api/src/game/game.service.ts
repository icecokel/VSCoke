import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameHistory } from './entities/game-history.entity';
import { User } from '../auth/entities/user.entity';
import { CreateGameHistoryDto } from './dto/create-game-history.dto';
import { GameRankingHistoryDto } from './dto/game-ranking-history.dto';
import { GameType } from './enums/game-type.enum';
import { formatGameDisplayName } from './game-display-name';
import {
  buildNamedValidScoreCondition,
  buildPositionalValidScoreCondition,
  getGameScorePolicy,
  getGameScorePolicyParams,
  getGameScorePolicyValues,
  validateGameScoreSubmission,
} from './game-score-policy';

type MaxScoreRow = {
  maxScore: string | number | null;
};

type RankingProjectionRow = {
  score: string | number;
  createdAt: Date | string;
  firstName: string;
  lastName: string;
};

type RankCountRow = {
  count: string | number;
};

/**
 * 게임 비즈니스 로직을 처리하는 서비스
 */
@Injectable()
export class GameService {
  private readonly logger = new Logger(GameService.name);

  constructor(
    @InjectRepository(GameHistory)
    private gameHistoryRepository: Repository<GameHistory>,
  ) {}

  /**
   * 유저의 최고 점수 조회 (기간 필터링 지원)
   */
  async getUserBestScore(
    userId: string,
    gameType: GameType,
    dateRange?: { start: Date; end: Date },
  ): Promise<number> {
    const startedAt = performance.now();
    const policy = getGameScorePolicy(gameType);
    const query = this.gameHistoryRepository
      .createQueryBuilder('gh')
      .select('MAX(gh.score)', 'maxScore')
      .where('gh.userId = :userId', { userId })
      .andWhere('gh.gameType = :gameType', { gameType })
      .andWhere(
        buildNamedValidScoreCondition('gh'),
        getGameScorePolicyParams(policy),
      );

    if (dateRange) {
      query.andWhere('gh.createdAt BETWEEN :start AND :end', {
        start: dateRange.start,
        end: dateRange.end,
      });
    }

    const result = await query.getRawOne<MaxScoreRow>();
    this.logger.debug({
      event: 'game.best-score',
      gameType,
      hasDateRange: Boolean(dateRange),
      hasScore: result?.maxScore != null,
      durationMs: performance.now() - startedAt,
    });
    return result?.maxScore ? Number.parseInt(String(result.maxScore), 10) : 0;
  }

  /**
   * 새로운 게임 기록을 생성하고 저장함
   */
  async createHistory(
    user: User,
    createGameHistoryDto: CreateGameHistoryDto,
  ): Promise<GameHistory> {
    const startedAt = performance.now();
    let stage = 'validation';
    try {
      validateGameScoreSubmission(createGameHistoryDto);

      stage = 'persistence';
      const history = this.gameHistoryRepository.create({
        ...createGameHistoryDto,
        user: user,
      });
      const savedHistory = await this.gameHistoryRepository.save(history);
      this.logger.log({
        event: 'game.history',
        outcome: 'created',
        gameType: createGameHistoryDto.gameType,
        score: createGameHistoryDto.score,
        playTimeSeconds: createGameHistoryDto.playTime,
        durationMs: performance.now() - startedAt,
      });
      return savedHistory;
    } catch (error) {
      const log = {
        event: 'game.history',
        outcome: error instanceof BadRequestException ? 'rejected' : 'failed',
        stage,
        gameType: createGameHistoryDto.gameType,
        durationMs: performance.now() - startedAt,
      };
      if (error instanceof BadRequestException) this.logger.warn(log);
      else this.logger.error(log);
      throw error;
    }
  }

  /**
   * 게임별 랭킹 목록을 조회함 (유저별 최고 점수 기준 Top 10)
   */
  async getRanking(gameType: GameType): Promise<GameRankingHistoryDto[]> {
    const startedAt = performance.now();
    const policy = getGameScorePolicy(gameType);
    const policyValues = getGameScorePolicyValues(policy);
    const queryValues: Array<string | number> = [gameType, ...policyValues];

    // 유저별 최고 점수 1건만 추린 뒤 전체 상위 10건을 구함
    const rows = await this.gameHistoryRepository.query<RankingProjectionRow[]>(
      `
      SELECT
        ranked.score,
        ranked."createdAt",
        ranked."firstName",
        ranked."lastName"
      FROM (
        SELECT
          gh.score,
          gh."createdAt",
          user_record."firstName",
          user_record."lastName",
          ROW_NUMBER() OVER (
            PARTITION BY gh."userId"
            ORDER BY gh.score DESC, gh."createdAt" ASC, gh.id ASC
          ) AS row_num
        FROM game_history gh
        INNER JOIN "user" user_record ON user_record.id = gh."userId"
        WHERE gh."gameType" = $1
          AND ${buildPositionalValidScoreCondition('gh', 2)}
      ) AS ranked
      WHERE ranked.row_num = 1
      ORDER BY ranked.score DESC, ranked."createdAt" ASC
      LIMIT 10
      `,
      queryValues,
    );

    this.logger.log({
      event: 'game.ranking',
      gameType,
      resultCount: rows.length,
      durationMs: performance.now() - startedAt,
    });
    return rows.map((row, index) => ({
      score: Number(row.score),
      rank: index + 1,
      createdAt:
        row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt),
      user: {
        displayName: formatGameDisplayName(row.firstName, row.lastName),
      },
    }));
  }

  /**
   * ID를 기준으로 특정 게임 기록을 조회함
   */
  async findHistoryById(id: string): Promise<GameHistory> {
    const startedAt = performance.now();
    const history = await this.gameHistoryRepository.findOne({
      where: { id },
      relations: ['user'],
    });

    this.logger.debug({
      event: 'game.history-lookup',
      found: Boolean(history),
      durationMs: performance.now() - startedAt,
    });
    if (!history) {
      throw new NotFoundException('Game history not found');
    }

    return history;
  }

  /**
   * 사용자의 특정 점수에 대한 현재 전체 등수를 계산함
   * @param userId 사용자 ID
   * @param score 현재 점수
   * @param gameType 게임 타입
   * @returns 등수 (1부터 시작)
   */
  async getUserRank(
    _userId: string,
    score: number,
    gameType: GameType,
    dateRange?: { start: Date; end: Date },
  ): Promise<number> {
    const startedAt = performance.now();
    const policy = getGameScorePolicy(gameType);
    const policyValues = getGameScorePolicyValues(policy);
    const queryValues: Array<string | number | Date> = [
      gameType,
      score,
      ...policyValues,
    ];
    let dateRangeCondition = '';
    if (dateRange) {
      const startIndex = queryValues.push(dateRange.start);
      const endIndex = queryValues.push(dateRange.end);
      dateRangeCondition = `AND "createdAt" BETWEEN $${startIndex} AND $${endIndex}`;
    }

    // 유저별 최고 점수가 현재 점수보다 높은 경우만 카운트
    // 서브쿼리로 각 유저의 최고 점수 계산 후 비교
    const result = await this.gameHistoryRepository.query<RankCountRow[]>(
      `
      SELECT COUNT(*) as count
      FROM (
        SELECT "userId", MAX(score) as max_score
        FROM game_history
        WHERE "gameType" = $1
        AND ${buildPositionalValidScoreCondition(undefined, 3)}
        ${dateRangeCondition}
        GROUP BY "userId"
      ) AS user_scores
      WHERE max_score > $2
      `,
      queryValues,
    );

    this.logger.debug({
      event: 'game.user-rank',
      gameType,
      hasDateRange: Boolean(dateRange),
      durationMs: performance.now() - startedAt,
    });
    // (나보다 높은 유저 수) + 1 = 현재 나의 등수
    return Number.parseInt(String(result[0]?.count ?? '0'), 10) + 1;
  }
}
