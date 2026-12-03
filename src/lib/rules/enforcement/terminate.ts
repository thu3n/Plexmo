import { terminateSession } from "../../plex";
import { sendRuleViolationNotification } from "../../discord";
import { Logger } from "../../logger";
import type { PlexSession, PlexServerConfig } from "../../plex";
import type { PersistedRuleInstance } from "../types";
import { updateRuleEventDetails } from "../rules-assignments";
import type { OpenRuleEvent } from "./context";

/**
 * Plex can accept a terminate (200, or 404 which we treat as "already gone")
 * while the client keeps the session alive — seen with TV apps and casting.
 * A session still present this long after an enforced terminate is
 * terminated again, a bounded number of times. Shared by every rule type that
 * terminates.
 */
export const TERMINATE_RETRY_AFTER_MS = 5 * 60 * 1000;
export const MAX_TERMINATE_ATTEMPTS = 3;

/** Details an enforced rule event carries for the retry bookkeeping. */
export const firstAttemptDetails = (now: number = Date.now()) => ({ enforced: true, enforcedAt: now, terminateAttempts: 1 });

/**
 * Attempt number of the NEXT retry, or null when none is due yet / the budget
 * is spent. Events enforced before enforcedAt existed count as one attempt made
 * long ago, so a zombie left over from an older version is retried promptly.
 */
export const dueRetryAttempt = (details: Record<string, unknown>, now: number = Date.now()): number | null => {
  const attempts = typeof details.terminateAttempts === "number" ? details.terminateAttempts : 1;
  const enforcedAt = typeof details.enforcedAt === "number" ? details.enforcedAt : 0;
  if (attempts >= MAX_TERMINATE_ATTEMPTS || now - enforcedAt < TERMINATE_RETRY_AFTER_MS) return null;
  return attempts + 1;
};

/** Record a retry on the event. */
export const recordRetryAttempt = (event: OpenRuleEvent, attempt: number): void => {
  const next = { ...event.details, enforcedAt: Date.now(), terminateAttempts: attempt };
  updateRuleEventDetails(event.id, JSON.stringify(next));
  event.details = next;
};

/**
 * The violation outlived the LAST attempt by a full retry interval: the
 * client ignores Plex's terminate. Tell the owner once, through the rule's
 * own webhooks, so a rule that cannot bite is not silently "working".
 */
export const reportSurvivedTermination = async (
  event: OpenRuleEvent,
  session: PlexSession,
  instance: PersistedRuleInstance,
  target: string,
  now: number = Date.now()
): Promise<void> => {
  const d = event.details;
  if (d.survivalReported === true) return;
  const attempts = typeof d.terminateAttempts === "number" ? d.terminateAttempts : 1;
  const enforcedAt = typeof d.enforcedAt === "number" ? d.enforcedAt : 0;
  if (attempts < MAX_TERMINATE_ATTEMPTS || now - enforcedAt < TERMINATE_RETRY_AFTER_MS) return;

  event.details = { ...d, survivalReported: true };
  updateRuleEventDetails(event.id, JSON.stringify(event.details));
  Logger.warn(
    `[Enforcement] Rule "${instance.name}": giving up on ${target} — ` +
      `Plex accepted ${MAX_TERMINATE_ATTEMPTS} terminate calls but the client keeps the session alive`
  );
  await notifyRuleViolation(
    session,
    instance,
    `Could not stop this stream: the client ignored ${MAX_TERMINATE_ATTEMPTS} terminate attempts. Stop it on the device.`
  );
};

/** The rule's own webhook selection; the single-id field predates the multi-select. */
const ruleWebhookIds = (instance: PersistedRuleInstance): string[] =>
  instance.discordWebhookIds?.length
    ? instance.discordWebhookIds
    : instance.discordWebhookId
      ? [instance.discordWebhookId]
      : [];

/** Send the "rule_violation" notification; never throws into enforcement. */
export const notifyRuleViolation = async (
  session: PlexSession,
  instance: PersistedRuleInstance,
  reason: string
): Promise<void> => {
  try {
    await sendRuleViolationNotification(session, instance.name, reason, ruleWebhookIds(instance));
  } catch (err) {
    Logger.error(`[Enforcement] Failed to send rule violation notification for "${instance.name}"`, err);
  }
};

/**
 * Flag-only rules (enforce off) notify once per rule event. The marker lives in
 * the event's details JSON so a restart does not re-announce open events.
 */
export const notifyRuleFlagOnce = async (
  session: PlexSession | undefined,
  instance: PersistedRuleInstance,
  event: OpenRuleEvent | undefined,
  reason: string
): Promise<void> => {
  if (instance.settings.enforce || !session || !event || event.details.flagNotified === true) return;
  event.details = { ...event.details, flagNotified: true };
  updateRuleEventDetails(event.id, JSON.stringify(event.details));
  await notifyRuleViolation(session, instance, reason);
};

/**
 * Terminate one session and fan out the rule's Discord notifications.
 * Returns true only when the Plex terminate call succeeded. `notify: false`
 * is for retries of a termination that was already announced.
 */
export const terminateWithNotify = async (
  session: PlexSession,
  serverConfigMap: Map<string, PlexServerConfig>,
  instance: PersistedRuleInstance,
  reason: string,
  { notify = true }: { notify?: boolean } = {}
): Promise<boolean> => {
  const serverConfig = session.serverId ? serverConfigMap.get(session.serverId) : undefined;
  // Plex's terminate endpoint takes the Session.id (or sessionKey) — never a media key.
  const targetId = session.sessionId || session.sessionKey;

  if (!serverConfig || !targetId) {
    Logger.error(
      `[Enforcement] Cannot terminate session ${session.id}: missing ${serverConfig ? "sessionId/sessionKey" : "server config"}.`
    );
    return false;
  }

  if (!session.sessionId) {
    // Plex's terminate endpoint is keyed on Session.id; companion/Cast clients
    // report none, and Plex may ignore the sessionKey fallback.
    Logger.warn(`[Enforcement] Session ${session.id} (${session.player ?? "unknown player"}) has no Plex Session.id — terminating by sessionKey, which Plex may ignore.`);
  }

  try {
    await terminateSession(targetId, serverConfig, reason);
  } catch (err) {
    Logger.error(`[Enforcement] Failed to terminate session ${targetId}`, err);
    return false;
  }

  if (notify) await notifyRuleViolation(session, instance, reason);

  return true;
};
