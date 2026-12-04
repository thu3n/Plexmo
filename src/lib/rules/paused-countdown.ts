import type { PlexSession } from "../plex";
import { getRuleInstances } from "./rules-crud";
import { resolveRuleScope } from "./enforcement/context";

/**
 * For each paused session, the minutes after which an enforcing
 * kill-paused rule stops it (the strictest rule if several apply). Uses the
 * enforcement's own scope resolution, so the dashboard countdown can never
 * disagree with what the rule actually targets. Flag-only rules (enforce off)
 * never stop anything and are ignored.
 */
export function pausedStopAfterMinutes(sessions: PlexSession[]): Map<string, number> {
    const limits = new Map<string, number>();
    const paused = sessions.filter((s) => s.state === "paused");
    if (paused.length === 0) return limits;

    for (const instance of getRuleInstances()) {
        if (!instance.enabled || instance.type !== "kill_paused_streams" || !instance.settings.enforce) continue;
        const limit = Number(instance.settings.limit);
        if (!Number.isFinite(limit) || limit <= 0) continue;
        for (const user of resolveRuleScope(instance, paused).scopedUsers) {
            for (const session of user.sessions) {
                limits.set(session.id, Math.min(limits.get(session.id) ?? limit, limit));
            }
        }
    }
    return limits;
}
