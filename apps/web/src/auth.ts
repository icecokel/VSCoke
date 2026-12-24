import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { getJwtExpiresAt, isIdTokenUsable } from "@/lib/auth-token";

// 토큰 갱신 함수
async function refreshAccessToken(refreshToken: string) {
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.AUTH_GOOGLE_ID!,
        client_secret: process.env.AUTH_GOOGLE_SECRET!,
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    });

    const tokens = await response.json();

    if (!response.ok) {
      throw new Error(tokens.error || "Failed to refresh token");
    }

    return {
      idToken: tokens.id_token,
      idTokenExpiresAt: getJwtExpiresAt(tokens.id_token),
      expiresAt: Math.floor(Date.now() / 1000) + tokens.expires_in,
      refreshToken: tokens.refresh_token ?? refreshToken,
    };
  } catch {
    return { error: "RefreshAccessTokenError" };
  }
}

export const authConfig: NextAuthConfig = {
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: {
        params: {
          prompt: "consent",
          access_type: "offline",
          response_type: "code",
          scope: "openid email profile",
        },
      },
    }),
  ],
  // 로그인 취소·실패는 Auth.js 기본 영어 화면 대신 사이트의 안내 화면으로 보낸다. 언어 구간은 미들웨어가 붙인다.
  pages: { signIn: "/auth/error", error: "/auth/error" },
  callbacks: {
    async jwt({ token, account }) {
      // 최초 로그인 시 토큰 저장
      if (account) {
        return {
          ...token,
          idToken: account.id_token,
          idTokenExpiresAt: getJwtExpiresAt(account.id_token),
          refreshToken: account.refresh_token,
          expiresAt: account.expires_at,
        };
      }

      // API 인증에 필요한 ID 토큰의 만료 여유 시간까지 확인한다.
      if (
        typeof token.expiresAt === "number" &&
        Date.now() < token.expiresAt * 1000 &&
        isIdTokenUsable(token.idToken, token.idTokenExpiresAt)
      ) {
        return token;
      }

      // 토큰 만료 - 갱신 시도
      const refreshToken = token.refreshToken;
      if (typeof refreshToken !== "string" || !refreshToken) {
        return { ...token, error: "RefreshAccessTokenError" };
      }

      const refreshed = await refreshAccessToken(refreshToken);

      if ("error" in refreshed) {
        return { ...token, error: refreshed.error };
      }

      return {
        ...token,
        expiresAt: refreshed.expiresAt,
        refreshToken: refreshed.refreshToken,
        ...(isIdTokenUsable(refreshed.idToken, refreshed.idTokenExpiresAt)
          ? {
              idToken: refreshed.idToken,
              idTokenExpiresAt: refreshed.idTokenExpiresAt,
              error: undefined,
            }
          : {
              idToken: undefined,
              idTokenExpiresAt: undefined,
              error: "IdTokenUnavailable",
            }),
      };
    },
    async session({ session, token }) {
      const idTokenExpiresAt =
        typeof token.idTokenExpiresAt === "number"
          ? token.idTokenExpiresAt
          : getJwtExpiresAt(token.idToken);
      const idToken = isIdTokenUsable(token.idToken, idTokenExpiresAt) ? token.idToken : undefined;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session as any).idToken = idToken;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session as any).idTokenExpiresAt = idToken ? idTokenExpiresAt : undefined;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (session as any).error = idToken ? token.error : (token.error ?? "IdTokenUnavailable");
      return session;
    },
  },
};

export const { handlers, signIn, signOut, auth } = NextAuth(authConfig);
