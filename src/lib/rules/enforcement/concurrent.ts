import { Logger } from "../../logger";
import type { PlexServerConfig, PlexSession } from "../../plex";
import type { PersistedRuleInstance } from "../types";
import { logRuleEvent, closeRuleEvent, updateRuleEventDetails } from "../rules-assignments";
import { getActiveStreamRow, getOpenEvents, type RuleScope } from "./context";
import {
  MAX_TERMINATE_ATTEMPTS,
  dueRetryAttempt,
  firstAttemptDetails,
  notifyRuleFlagOnce,
  recordRetryAttempt,
  reportSurvivedTermination,
  terminateWithNotify,
} from "./terminate";

const DEFAULT_TERMINATION_REASON = "Stream Limit Exceeded";

const normalizeIp = (ip: string) => {
  if (ip === "::1") return "127.0.0.1";
  if (ip && ip.startsWith("::ffff:")) return ip.replace("::ffff:", "");
  return ip;
};

const countsAsSingleLocation = (sessions: PlexSession[], limit: number): boolean => {
  const uniqueIps = new Set(
    sessions
      .map((s) => s.ip)
      .filter(Boolean)
      .map((ip) => normalizeIp(ip as string))
  );
  return uniqueIps.size <= limit;
};

/**
 * Kill selection: everything, or the newest streams by actual wall-clock start
 * time from active_sessions. NEVER by sessionKey — those are per-server
 * counters and meaningless across servers.
 */
const selectSessionsToKill = (
  sessions: PlexSession[],
  limit: number,
  killAll: boolean
): PlexSession[] => {
  if (killAll) return [...sessions];
  const ordered = [...sessions].sort(
    (a, b) => (getActiveStreamRow(a)?.startTime ?? 0) - (getActiveStreamRow(b)?.startTime ?? 0)
  );
  const killCount = sessions.length - limit;
  return ordered.slice(-killCount);
};

export const enforceConcurrentStreams = async (
  instance: PersistedRuleInstance,
  scope: RuleScope,
  serverConfigMap: Map<string, PlexServerConfig>
): Promise<void> => {
  const { limit, enforce, kill_all, message, exclude_same_ip } = instance.settings;

  // Snapshot BEFORE creating new events, so the close-loop at the end only
  // touches pre-existing ones.
  const openEventsBefore = getOpenEvents(instance.id);
  const violating = new Set<string>();

  for (const user of scope.scopedUsers) {
    const count = user.sessions.length;
    const isViolating = count > limit;

    const isExcluded =
      isViolating && exclude_same_ip ? countsAsSingleLocation(user.sessions, limit) : false;

    if (!isViolating || isExcluded) continue;
    violating.add(user.accountId);

    let openEvent = openEventsBefore.find((e) => e.userId === user.accountId);
    if (!openEvent) {
      logRuleEvent(
        user.accountId,
        instance.id,
        JSON.stringify({
          count,
          limit,
          activeSessions: count,
          source: scope.source,
          instanceName: instance.name,
          details: "",
          enforced: false,
        }),
        scope.eventServerId
      );
      openEvent = getOpenEvents(instance.id).find((e) => e.userId === user.accountId);
    } else if (openEvent.details.enforced === true) {
      // Already enforced. Normally the excess streams die within a tick; if
      // they are still here once a retry is due, the client ignored Plex's
      // terminate — kill the excess again (already announced, no Discord).
      const attempt = enforce ? dueRetryAttempt(openEvent.details) : null;
      const target = `${count} streams for ${user.username}`;
      const excess = selectSessionsToKill(user.sessions, limit, kill_all);
      if (enforce && attempt === null && excess.length > 0) {
        await reportSurvivedTermination(openEvent, excess[excess.length - 1], instance, target);
      }
      if (attempt !== null) {
        Logger.warn(
          `[Enforcement] Rule "${instance.name}": ${target} survived termination — ` +
            `retrying (attempt ${attempt}/${MAX_TERMINATE_ATTEMPTS})`
        );
        for (const s of excess) {
          await terminateWithNotify(s, serverConfigMap, instance, message || DEFAULT_TERMINATION_REASON, { notify: false });
        }
        recordRetryAttempt(openEvent, attempt);
      }
      continue;
    }

    await notifyRuleFlagOnce(
      selectSessionsToKill(user.sessions, limit, false).at(-1),
      instance,
      openEvent,
      `${count} concurrent streams (limit ${limit})`
    );

    if (enforce) {
      const terminationReason = message || DEFAULT_TERMINATION_REASON;
      const sessionsToKill = selectSessionsToKill(user.sessions, limit, kill_all);

      let anyTerminated = false;
      for (const s of sessionsToKill) {
        Logger.info(
          `[Enforcement] Rule "${instance.name}" terminating ${s.sessionId || s.sessionKey} for ${user.username}`
        );
        if (await terminateWithNotify(s, serverConfigMap, instance, terminationReason)) {
          anyTerminated = true;
        }
      }

      if (anyTerminated && openEvent) {
        updateRuleEventDetails(
          openEvent.id,
          JSON.stringify({ ...openEvent.details, count, limit, ...firstAttemptDetails() })
        );
      }
    }
  }

  // Close events for users that are no longer violating — including users the
  // rule no longer applies to.
  for (const event of openEventsBefore) {
    if (!violating.has(event.userId)) {
      closeRuleEvent(event.id);
    }
  }
};
