import React, { useMemo } from "react";
import ZapGoalCard from "./ZapGoalCard";
import { useGoalById } from "@/Hooks/useZapGoal";
import { getGoalTag } from "@/Helpers/ZapGoals";

export default function ArticleZapGoal({ post }) {
  const tag = useMemo(() => getGoalTag(post), [post]);
  const goal = useGoalById(tag?.[1], tag?.[2]);
  // Anyone can tag any goal, only the author's own goal belongs here.
  if (!goal || goal.pubkey !== post.pubkey) return null;
  return (
    <div className="fit-container box-pad-v-s">
      <ZapGoalCard goal={goal} />
    </div>
  );
}
