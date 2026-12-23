import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { resumeDetailSnapshot } from './resume-content-snapshot';

const webRoot = resolve(__dirname, '../../../../web');

describe('공개 이력서 초기 스냅샷', () => {
  it('모든 상세 slug·메타데이터·MDX 본문을 보존한다', () => {
    const files = readdirSync(resolve(webRoot, 'resume-detail'))
      .filter((file) => file.endsWith('.mdx'))
      .sort();
    expect(resumeDetailSnapshot.map((detail) => `${detail.slug}.mdx`)).toEqual(
      files,
    );
    expect(files).toHaveLength(10);
    for (const detail of resumeDetailSnapshot) {
      const source = readFileSync(
        resolve(webRoot, `resume-detail/${detail.slug}.mdx`),
        'utf8',
      );
      const frontmatter = source.match(/^---\n([\s\S]*?)\n---\n/);
      expect(frontmatter).not.toBeNull();
      if (!frontmatter) throw new Error('상세 frontmatter가 없음');
      const fields = Object.fromEntries(
        frontmatter[1].split('\n').map((line) => {
          const separator = line.indexOf(':');
          return [
            line.slice(0, separator),
            JSON.parse(line.slice(separator + 1).trim()) as string,
          ];
        }),
      );
      expect(detail).toEqual({
        slug: detail.slug,
        ...fields,
        content: source.slice(frontmatter[0].length),
      });
    }
  });
});
