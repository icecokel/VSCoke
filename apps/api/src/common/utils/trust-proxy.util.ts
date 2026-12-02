const DEFAULT_TRUST_PROXY = 'loopback';

// Express `trust proxy` 설정값. OCI 운영은 cloudflared가 loopback으로 들어오므로 loopback을 신뢰한다.
export const getTrustProxySetting = (value: string | undefined): string => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : DEFAULT_TRUST_PROXY;
};
