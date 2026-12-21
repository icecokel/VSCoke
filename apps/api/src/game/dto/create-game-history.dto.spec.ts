import { validate } from 'class-validator';
import { CreateGameHistoryDto } from './create-game-history.dto';
import { GameType } from '../enums/game-type.enum';

const validateDto = (payload: Partial<CreateGameHistoryDto>) => {
  const dto = Object.assign(new CreateGameHistoryDto(), payload);
  return validate(dto);
};

describe('CreateGameHistoryDto', () => {
  it.each([undefined, null])(
    '플레이 시간 %p은 속도 검증을 건너뛰지 못하게 거절한다',
    async (playTime) => {
      const errors = await validateDto({
        score: 100000,
        gameType: GameType.SKY_DROP,
        playTime: playTime as unknown as number,
      });
      expect(errors[0]?.property).toBe('playTime');
    },
  );
  it('플레이 시간 소수는 거절한다', async () => {
    const errors = await validateDto({
      score: 100,
      playTime: 1.5,
      gameType: GameType.SKY_DROP,
    });
    expect(errors[0]?.constraints).toHaveProperty('isInt');
  });
  it('유효한 Sky Drop 점수 payload를 허용해야 함', async () => {
    const errors = await validateDto({
      score: 8500,
      playTime: 120,
      gameType: GameType.SKY_DROP,
    });

    expect(errors).toHaveLength(0);
  });

  it('정수가 아닌 점수는 거절해야 함', async () => {
    const errors = await validateDto({
      score: 100.5,
      gameType: GameType.SKY_DROP,
    });

    expect(errors[0]?.constraints).toHaveProperty('isInt');
  });

  it('서버 정책보다 큰 점수는 거절해야 함', async () => {
    const errors = await validateDto({
      score: 999999999,
      gameType: GameType.SKY_DROP,
    });

    expect(errors[0]?.constraints).toHaveProperty('max');
  });

  it('비정상 플레이 시간은 거절해야 함', async () => {
    const errors = await validateDto({
      score: 1000,
      playTime: 0,
      gameType: GameType.SKY_DROP,
    });

    expect(errors[0]?.property).toBe('playTime');
    expect(errors[0]?.constraints).toHaveProperty('min');
  });
});
