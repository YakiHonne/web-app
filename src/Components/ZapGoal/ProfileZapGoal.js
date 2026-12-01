import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import RemoveZapGoal from "./RemoveZapGoal";
import ZapGoalCard from "./ZapGoalCard";
import { fetchProfileGoal } from "@/Helpers/ZapGoals";

/**
 * The zap goal shown on a profile. Goals are created only when publishing an
 * article; here the owner can only remove one.
 */
export default function ProfileZapGoal({ pubkey }) {
  const userKeys = useSelector((state) => state.userKeys);
  const [goal, setGoal] = useState(null);
  const [showRemove, setShowRemove] = useState(false);
  const isOwn =
    userKeys?.pub === pubkey &&
    Boolean(userKeys.sec || userKeys.ext || userKeys.bunker);

  useEffect(() => {
    let cancelled = false;
    setGoal(null);
    fetchProfileGoal(pubkey).then((data) => {
      if (!cancelled) setGoal(data);
    });
    return () => {
      cancelled = true;
    };
  }, [pubkey]);

  if (!goal) return null;
  return (
    <div className="fit-container box-pad-v-s">
      {showRemove && (
        <RemoveZapGoal
          goal={goal}
          exit={() => setShowRemove(false)}
          onRemoved={() => {
            setGoal(null);
            setShowRemove(false);
          }}
        />
      )}
      <ZapGoalCard
        goal={goal}
        onRemove={isOwn ? () => setShowRemove(true) : undefined}
      />
    </div>
  );
}
