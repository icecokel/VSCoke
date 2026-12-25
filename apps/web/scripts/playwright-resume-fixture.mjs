import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { gameResults } from "../tests/fixtures/game-result.ts";
import { espressoBeans, recipes } from "../tests/fixtures/hobby-api.ts";
import { resumeDocument } from "../tests/fixtures/resume-document.ts";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const baseDocument = {
  ...resumeDocument,
  careers: resumeDocument.careers.map(career =>
    career.id === "oprimed"
      ? {
          ...career,
          projects: [
            ...career.projects,
            ...["developmentTooling", "backendOperations"].map((id, index) => {
              const description = career.projects[0].descriptions[index + 1];
              return { id, title: description.subtitle, descriptions: [description] };
            }),
          ],
        }
      : career,
  ),
};
const resumeKeys = [
  "pe",
  "fe",
  "worxphere",
  "without-extras",
  "empty-title",
  "empty-name",
  "empty-headings",
  "anchor-collisions",
  "print",
  "inline-code",
  "career-skills",
];
// 기술 줄만 있는 성과, 요약 뒤에 기술 줄이 붙은 성과, 기술 줄이 없는 성과를 차례로 둔다.
const careerSkillAchievements = [
  "기술: Synthetic Alpha, Synthetic Beta, Synthetic Gamma",
  "Synthetic career summary line one\nSynthetic career summary line two\n기술: Synthetic Delta, Synthetic Epsilon",
  "Synthetic career result without a skill line",
];
const documents = resumeKeys.map((key, index) => {
  const documentId = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
  const content =
    key === "pe"
      ? baseDocument
      : {
          ...baseDocument,
          name: `Fixture ${key}`,
          title: `Fixture ${key} · ${baseDocument.locale} · v1`,
          introduction: [`Synthetic ${key} resume fixture`],
          personalProjects: key === "fe" ? [] : baseDocument.personalProjects,
          ...(key === "fe"
            ? {
                education: [
                  {
                    school: "Synthetic education-only course",
                    major: "Synthetic web and app development training",
                    period: "2020.03",
                    status: "Synthetic course",
                  },
                ],
                careers: baseDocument.careers.map((career, careerIndex) => ({
                  ...career,
                  achievement: `Synthetic career achievement ${careerIndex + 1}: ${"Validated delivery and product improvements. ".repeat(6)}\nReact · TypeScript`,
                  projects: career.projects.map((project, projectIndex) => ({
                    ...project,
                    descriptions: project.descriptions.map((description, descriptionIndex) => ({
                      ...description,
                      ...(careerIndex === 0 && projectIndex === 0 && descriptionIndex === 0
                        ? {
                            achievement:
                              "Synthetic description achievement\nPreserved result and technical context",
                          }
                        : {}),
                    })),
                  })),
                })),
                certifications: [],
                skills: [],
                links: [],
              }
            : {}),
          ...(key === "print"
            ? {
                careers: baseDocument.careers.map((career, careerIndex) => ({
                  ...career,
                  projects: career.projects.map(project => ({
                    ...project,
                    ...(project.fileRef
                      ? { fileRef: careerIndex === 0 ? "print-figure" : "print-markdown" }
                      : {}),
                  })),
                })),
              }
            : {}),
          ...(key === "inline-code"
            ? {
                careers: baseDocument.careers.slice(0, 1).map(career => ({
                  ...career,
                  projects: career.projects.slice(0, 1).map(project => ({
                    ...project,
                    descriptions: [
                      { subtitle: "Synthetic subtitle", tasks: ["Group with `Promise.all`."] },
                    ],
                  })),
                })),
              }
            : {}),
          ...(key === "career-skills"
            ? {
                careers: careerSkillAchievements.map((achievement, careerIndex) => ({
                  ...baseDocument.careers[careerIndex],
                  achievement,
                })),
              }
            : {}),
          ...(key === "without-extras" ? { education: [], certifications: [], links: [] } : {}),
          ...(key.startsWith("empty-")
            ? {
                title: key === "empty-name" ? baseDocument.title : "",
                name: key === "empty-title" ? baseDocument.name : "   ",
                careers: [
                  { company: "", title: "" },
                  { company: "   ", title: "Synthetic project" },
                  { company: "Synthetic company", title: "   " },
                  { company: "Synthetic company", title: "Synthetic project" },
                ].map((headings, careerIndex) => ({
                  ...baseDocument.careers[0],
                  id: `empty-career-${careerIndex}`,
                  company: headings.company,
                  projects: [
                    {
                      ...baseDocument.careers[0].projects[0],
                      title: headings.title,
                      descriptions: ["", "   ", "Synthetic subtitle"].map(
                        (subtitle, descriptionIndex) => ({
                          ...baseDocument.careers[0].projects[0].descriptions[0],
                          subtitle,
                          detail: `Synthetic detail ${careerIndex}-${descriptionIndex}`,
                        }),
                      ),
                    },
                  ],
                })),
              }
            : {}),
          ...(key === "anchor-collisions"
            ? {
                careers: baseDocument.careers
                  .filter(career => career.id === "oprimed")
                  .map(career => ({
                    ...career,
                    projects: ["", "duplicate"].flatMap(id =>
                      career.projects
                        .filter(project => !project.fileRef)
                        .map(project => ({ ...project, id })),
                    ),
                  })),
              }
            : {}),
        };
  return {
    ...content,
    key,
    documentId,
    versionId: documentId.replace("4000", "4001"),
    versionName: "v1",
    contentHash: createHash("sha256").update(JSON.stringify(content)).digest("hex"),
  };
});

const details = readdirSync(`${webRoot}/resume-detail`)
  .filter(file => file.endsWith(".mdx"))
  .sort()
  .map(file => {
    const { data, content } = matter(readFileSync(`${webRoot}/resume-detail/${file}`, "utf8"));
    return { slug: file.slice(0, -4), ...data, content };
  });

// API→MDX 정상 경로에서 이미지만 들어가고 캡션은 넘치는 인쇄 경계를 재현한다.
const printImage = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="160"><rect width="100" height="160" fill="steelblue"/></svg>',
).toString("base64")}`;
for (const format of ["figure", "markdown"]) {
  details.push({
    slug: `print-${format}`,
    title: `Print ${format} boundary`,
    content: `<div>

${Array.from(
  { length: 23 },
  (_, index) =>
    `<p>Print boundary context ${index + 1}.${format === "figure" && index === 0 ? "<br />Continued context." : ""}</p>`,
).join("\n\n")}

</div>

${
  format === "figure"
    ? `<figure><img src="${printImage}" alt="Print figure" width="100" height="160" /><figcaption>Figure boundary caption</figcaption></figure>`
    : `![Print markdown](${printImage})

Markdown boundary caption`
}

End of ${format} detail.`,
  });
}

export const startResumeFixture = async () => {
  let isAvailable = true;
  let isHobbyAvailable = true;
  let isGameResultAvailable = true;
  const currentDocuments = structuredClone(documents);
  const unavailableDetails = new Set();
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    let data;

    if (request.method === "POST" && url.pathname === "/__test__/hobby-availability") {
      isHobbyAvailable = url.searchParams.get("available") === "true";
      response.writeHead(204).end();
      return;
    }
    if (
      !isHobbyAvailable &&
      (url.pathname === "/recipes" ||
        url.pathname.startsWith("/recipes/") ||
        url.pathname.startsWith("/espresso-history/beans"))
    ) {
      // 취미 서비스가 복구 가능한 장애로 분류하는 기존 530 정책을 따른다.
      response.writeHead(530, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ success: false }));
      return;
    }
    if (request.method === "POST" && url.pathname === "/__test__/game-result-availability") {
      isGameResultAvailable = url.searchParams.get("available") === "true";
      response.writeHead(204).end();
      return;
    }
    if (!isGameResultAvailable && url.pathname.startsWith("/game/result/")) {
      // 공유 화면이 '없는 결과'(404)와 구분해 잠시 조회 불가로 다루는 530을 쓴다.
      response.writeHead(530, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ success: false }));
      return;
    }
    if (request.method === "POST" && url.pathname === "/__test__/resume-availability") {
      isAvailable = url.searchParams.get("available") === "true";
      response.writeHead(204).end();
      return;
    }
    if (request.method === "POST" && url.pathname === "/__test__/resume-version") {
      const document = currentDocuments.find(
        item =>
          item.key === url.searchParams.get("resume") &&
          item.locale === (url.searchParams.get("locale") ?? "ko-KR"),
      );
      if (!document) {
        response.writeHead(404).end();
        return;
      }
      const nextVersion = Number(document.versionName.slice(1)) + 1;
      document.versionName = `v${nextVersion}`;
      document.versionId = document.documentId.replace(
        "4000",
        `4${nextVersion.toString(16).padStart(3, "0")}`,
      );
      document.title = `Fixture ${document.key} · ${document.locale} · ${document.versionName}`;
      document.contentHash = createHash("sha256").update(document.title).digest("hex");
      response.writeHead(204).end();
      return;
    }
    if (request.method === "POST" && url.pathname === "/__test__/resume-detail-availability") {
      const slug = url.searchParams.get("slug");
      if (url.searchParams.get("available") === "true") unavailableDetails.delete(slug);
      else unavailableDetails.add(slug);
      response.writeHead(204).end();
      return;
    }
    if (!isAvailable && url.pathname.startsWith("/resume")) {
      response.writeHead(503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ success: false }));
      return;
    }
    if (url.pathname === "/recipes") {
      data = recipes;
    } else if (url.pathname.startsWith("/recipes/")) {
      data = recipes.find(recipe => recipe.id === url.pathname.slice("/recipes/".length));
    } else if (url.pathname === "/espresso-history/beans") {
      data = espressoBeans;
    } else if (url.pathname.startsWith("/espresso-history/beans/")) {
      data = espressoBeans.find(
        bean => bean.id === url.pathname.slice("/espresso-history/beans/".length),
      );
    } else if (url.pathname.startsWith("/game/result/")) {
      data = gameResults.find(result => result.id === url.pathname.slice("/game/result/".length));
    } else if (url.pathname === "/resume" || url.pathname === "/resume/preview") {
      const document = currentDocuments.find(
        item =>
          item.locale === (url.searchParams.get("locale") ?? "ko-KR") &&
          item.key === (url.searchParams.get("resume") ?? "pe"),
      );
      if (document && url.pathname === "/resume/preview") {
        const slugs = [
          ...new Set(
            document.careers.flatMap(career =>
              career.projects.flatMap(project => (project.fileRef ? [project.fileRef] : [])),
            ),
          ),
        ];
        if (
          slugs.some(
            slug => unavailableDetails.has(slug) || !details.some(detail => detail.slug === slug),
          )
        ) {
          response.writeHead(503, { "Content-Type": "application/json" });
          response.end(JSON.stringify({ success: false }));
          return;
        }
        data = {
          document,
          details: slugs.map(slug => details.find(detail => detail.slug === slug)),
        };
      } else data = document;
    } else if (url.pathname === "/resume/details") {
      data = details
        .filter(detail => !unavailableDetails.has(detail.slug))
        .map(detail => {
          const summary = { ...detail };
          delete summary.content;
          return summary;
        })
        .sort((first, second) => first.slug.localeCompare(second.slug));
    } else if (url.pathname.startsWith("/resume/details/")) {
      data = details.find(
        item =>
          item.slug === url.pathname.slice("/resume/details/".length) &&
          !unavailableDetails.has(item.slug),
      );
    }

    response.writeHead(data === undefined ? 404 : 200, { "Content-Type": "application/json" });
    response.end(JSON.stringify(data === undefined ? { success: false } : { success: true, data }));
  });

  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
};
