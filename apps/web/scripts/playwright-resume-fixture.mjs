import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { espressoBeans, recipes } from "../tests/fixtures/hobby-api.ts";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const readJson = path => JSON.parse(readFileSync(`${webRoot}/${path}`, "utf8"));
const careers = readJson("src/constants/resume-data.json");
const legacyDocuments = ["ko-KR", "en-US", "ja-JP"].map(locale => {
  const { resume, profile } = readJson(`messages/${locale}.json`);
  return {
    locale,
    name: resume.name,
    title: resume.title,
    contact: resume.contact,
    introduction: resume.introduction,
    totalExperience: resume.totalExperience,
    lastUpdated: "2026.09",
    careers: careers.map(career => {
      const { projects, ...content } = resume.careers[career.id];
      return {
        id: career.id,
        ...content,
        projects: [
          ...career.projects.map(project => ({
            id: project.id,
            ...projects[project.id],
            ...(project.fileRef ? { fileRef: project.fileRef } : {}),
          })),
          ...(career.id === "oprimed"
            ? ["developmentTooling", "backendOperations"].map((id, index) => {
                const description = projects.medicalFrontendProductization.descriptions[index + 1];
                return { id, title: description.subtitle, descriptions: [description] };
              })
            : []),
        ],
      };
    }),
    education: resume.education,
    skills: resume.skills,
    certifications: resume.certifications.map((certification, index) =>
      index === 0
        ? { ...certification, name: profile.hybridCourse, details: [profile.hybridDesc] }
        : certification,
    ),
    links: resume.links,
    personalProjects: [
      {
        id: "worxphere",
        ...resume.personalProjects.worxphere,
        fileRef: "worxphere-recruitment-board",
      },
    ],
  };
});
const resumeKeys = [
  "pe",
  "fe",
  "worxphere",
  "nexon",
  "ko-only",
  "empty-title",
  "empty-name",
  "empty-headings",
  "anchor-collisions",
  "print",
  "inline-code",
];
const documents = resumeKeys.flatMap((key, index) =>
  legacyDocuments
    .filter(document => key !== "ko-only" || document.locale === "ko-KR")
    .map(document => {
      const documentId = `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`;
      const content =
        key === "pe"
          ? document
          : {
              ...document,
              name: `Fixture ${key}`,
              title: `Fixture ${key} · ${document.locale} · v1`,
              introduction: [`Synthetic ${key} resume fixture`],
              personalProjects: key === "fe" ? [] : document.personalProjects,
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
                    careers: document.careers.map((career, careerIndex) => ({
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
                    careers: document.careers.map((career, careerIndex) => ({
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
                    careers: document.careers.slice(0, 1).map(career => ({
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
              ...(key === "ko-only" ? { education: [], certifications: [], links: [] } : {}),
              ...(key.startsWith("empty-")
                ? {
                    title: key === "empty-name" ? document.title : "",
                    name: key === "empty-title" ? document.name : "   ",
                    careers: [
                      { company: "", title: "" },
                      { company: "   ", title: "Synthetic project" },
                      { company: "Synthetic company", title: "   " },
                      { company: "Synthetic company", title: "Synthetic project" },
                    ].map((headings, careerIndex) => ({
                      ...document.careers[0],
                      id: `empty-career-${careerIndex}`,
                      company: headings.company,
                      projects: [
                        {
                          ...document.careers[0].projects[0],
                          title: headings.title,
                          descriptions: ["", "   ", "Synthetic subtitle"].map(
                            (subtitle, descriptionIndex) => ({
                              ...document.careers[0].projects[0].descriptions[0],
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
                    careers: document.careers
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
    }),
);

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
