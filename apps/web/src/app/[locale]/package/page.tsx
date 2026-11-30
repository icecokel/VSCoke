import type { Metadata, NextPage } from "next";
import data from "../../../../package.json";

// 파일 이름 그대로인 화면이라 모든 언어에서 같은 제목을 쓴다.
export const metadata: Metadata = { title: "package.json" };

const PackagePage: NextPage = () => {
  return (
    <div className="p-5 bg-gray-700 rounded-sm">
      <pre className="overflow-x-auto whitespace-pre">
        <code>{JSON.stringify(data, null, 2)}</code>
      </pre>
    </div>
  );
};

export default PackagePage;
