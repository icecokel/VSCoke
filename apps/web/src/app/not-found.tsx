import { GlobalNotFound } from "@/components/global-not-found";
import { RootDocument } from "@/components/root-document";
import { routing } from "@/i18n/routing";

// 최상위 레이아웃이 문서 뼈대를 그리지 않으므로 언어 경로 밖의 404는 여기서 그린다.
const NotFound = () => (
  <RootDocument locale={routing.defaultLocale}>
    <GlobalNotFound />
  </RootDocument>
);

export default NotFound;
