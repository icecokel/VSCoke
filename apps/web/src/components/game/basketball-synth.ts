import type { BasketballCue } from "./basketball-cues";

interface Tone {
  type: OscillatorType;
  from: number;
  to?: number;
  delay?: number;
  duration: number;
  volume: number;
}

interface Noise {
  frequency: number;
  duration: number;
  volume: number;
}

const masterVolume = 0.25;
const silence = 0.0001;
const scaleSteps = [0, 2, 4, 5, 7, 9, 11, 12];

const connectEnvelope = (
  context: AudioContext,
  source: AudioNode,
  { startAt, duration, volume }: { startAt: number; duration: number; volume: number },
) => {
  const gain = context.createGain();
  gain.gain.setValueAtTime(volume * masterVolume, startAt);
  gain.gain.exponentialRampToValueAtTime(silence, startAt + duration);
  source.connect(gain).connect(context.destination);
};

const playTone = (context: AudioContext, tone: Tone) => {
  const startAt = context.currentTime + (tone.delay ?? 0);
  const oscillator = context.createOscillator();
  oscillator.type = tone.type;
  oscillator.frequency.setValueAtTime(tone.from, startAt);
  oscillator.frequency.exponentialRampToValueAtTime(tone.to ?? tone.from, startAt + tone.duration);
  connectEnvelope(context, oscillator, { startAt, ...tone });
  oscillator.start(startAt);
  oscillator.stop(startAt + tone.duration);
};

const playNoise = (context: AudioContext, { frequency, duration, volume }: Noise) => {
  const startAt = context.currentTime;
  const buffer = context.createBuffer(
    1,
    Math.ceil(context.sampleRate * duration),
    context.sampleRate,
  );
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  source.connect(filter);
  connectEnvelope(context, filter, { startAt, duration, volume });
  source.start(startAt);
};

/** 신호 하나를 짧은 레트로 효과음으로 합성한다. */
export const playBasketballCue = (context: AudioContext, cue: BasketballCue): void => {
  switch (cue.kind) {
    case "countdown":
      playTone(context, { type: "square", from: 440, duration: 0.09, volume: 0.35 });
      break;
    case "start":
      playTone(context, { type: "square", from: 880, duration: 0.25, volume: 0.35 });
      break;
    case "pickup":
      playTone(context, { type: "triangle", from: 260, to: 420, duration: 0.08, volume: 0.6 });
      break;
    case "throw":
      playNoise(context, { frequency: 900, duration: 0.18, volume: 0.7 });
      break;
    case "rim":
      playTone(context, { type: "square", from: 620, to: 520, duration: 0.14, volume: 0.3 });
      playTone(context, { type: "triangle", from: 190, to: 120, duration: 0.12, volume: 0.8 });
      break;
    case "board":
      playNoise(context, { frequency: 260, duration: 0.12, volume: 1 });
      playTone(context, { type: "triangle", from: 150, to: 80, duration: 0.14, volume: 1 });
      break;
    case "score": {
      // 연속 골마다 한 음씩 올라가 한 옥타브에서 멈춘다.
      const step = scaleSteps[Math.min(cue.streak, scaleSteps.length) - 1] ?? 0;
      const root = 523.25 * 2 ** (step / 12);
      const ratios = cue.isPerfect ? [1, 1.25, 1.5, 2] : [1, 1.5];
      playNoise(context, { frequency: 2_600, duration: 0.2, volume: 0.6 });
      ratios.forEach((ratio, index) =>
        playTone(context, {
          type: "square",
          from: root * ratio,
          delay: index * 0.06,
          duration: 0.14,
          volume: 0.3,
        }),
      );
      break;
    }
    case "finish":
      playTone(context, { type: "sawtooth", from: 196, duration: 0.6, volume: 0.45 });
      break;
  }
};
