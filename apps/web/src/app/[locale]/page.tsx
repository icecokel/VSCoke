import { createShareMetadata } from "@/lib/share-metadata";
import { MainChat } from "@/features/main-chat/components/main-chat";

export const generateMetadata = async ({ params }: { params: Promise<{ locale: string }> }) =>
  createShareMetadata({ locale: (await params).locale, card: "home" });

const Home = () => <MainChat />;

export default Home;
