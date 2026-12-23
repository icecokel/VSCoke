"use client";

import BaseText from "@/components/base-ui/text";
import Chip from "@/components/base-ui/chip";
import Icon from "@/components/base-ui/icon";
import { CustomLink } from "@/components/custom-link";
import type { PostMeta } from "@/types/blog";
import { getReadingMinutes } from "@/lib/blog-reading-time";
import { useTranslations } from "next-intl";
import { useId } from "react";

interface PostCardProps {
  post: PostMeta;
}

const PostCard = ({ post }: PostCardProps) => {
  const t = useTranslations("blog.detail");
  const minutes = getReadingMinutes(post.readingTime);
  const titleId = useId();
  return (
    // article은 내용으로 이름을 만들지 않는 역할이라 그대로 두면 링크 이름이 비므로 제목을 이름으로 잇는다.
    <CustomLink href={`/blog/${post.slug}`} title={post.title} aria-labelledby={titleId}>
      <article className="bg-gray-800/50 rounded-lg p-5 hover:bg-gray-700/50 transition-colors border border-gray-700/50 hover:border-yellow-200/30">
        <BaseText type="h5" id={titleId} className="text-yellow-200 mb-2 line-clamp-2">
          {post.title}
        </BaseText>
        <BaseText type="body2" className="text-gray-300 mb-3 line-clamp-2">
          {post.description}
        </BaseText>
        <div className="flex flex-wrap gap-1 mb-3">
          {post.tags.map(tag => (
            <Chip key={tag} label={tag} />
          ))}
        </div>
        <div className="flex items-center gap-4 text-gray-400 text-sm">
          <span className="flex items-center gap-1">
            <Icon kind="calendar_today" size={14} />
            {post.date}
          </span>
          <span className="flex items-center gap-1">
            <Icon kind="schedule" size={14} />
            {minutes ? t("readingTime", { minutes }) : post.readingTime}
          </span>
        </div>
      </article>
    </CustomLink>
  );
};

export default PostCard;
