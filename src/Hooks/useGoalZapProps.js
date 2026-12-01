import { useState } from "react";
import { getGoalForZap, getGoalTag, getGoalZapProps } from "@/Helpers/ZapGoals";

const NO_GOAL = {};
const MAX_WAIT = 4000;

/**
 * Zapping a post that has a goal must reference the goal. `prepare` resolves
 * the extra payment props; call it before opening the payment gateway.
 */
export default function useGoalZapProps(event) {
  const [goalZapProps, setGoalZapProps] = useState(NO_GOAL);

  const prepare = async () => {
    if (!getGoalTag(event)) return;
    const goal = await Promise.race([
      getGoalForZap(event),
      new Promise((resolve) => setTimeout(() => resolve(null), MAX_WAIT)),
    ]);
    setGoalZapProps(goal ? getGoalZapProps(goal) : NO_GOAL);
  };

  return { goalZapProps, prepare };
}
