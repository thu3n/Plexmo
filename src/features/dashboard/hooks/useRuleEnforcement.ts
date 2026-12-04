import { useState, useEffect, useMemo } from "react";
import type { PlexSession } from "@/lib/plex";
import { withBase } from "@/lib/base-path";

export type StreamRule = {
    value: number;
    enabled: boolean;
    enforce: boolean;
    excludeSameIp: boolean;
};

/** Subset of a GET /api/rules/instances row this hook reads. */
type RuleInstanceSummary = {
    id: string;
    type: string;
    enabled: boolean;
    settings: { limit: number | string; enforce: boolean; exclude_same_ip?: boolean };
};

/** Subset of a rule-users row this hook reads. */
type RuleUserSummary = { username: string; enabled: boolean };

export const useRuleEnforcement = (sessions: PlexSession[]) => {
    const [maxStreamRule, setMaxStreamRule] = useState<StreamRule>({
        value: 0,
        enabled: false,
        enforce: false,
        excludeSameIp: false
    });
    const [ruleUsers, setRuleUsers] = useState<Set<string>>(new Set());

    useEffect(() => {
        const fetchRules = async () => {
            try {
                const rulesRes = await fetch(withBase("/api/rules/instances"));
                if (rulesRes.ok) {
                    const rules: RuleInstanceSummary[] = await rulesRes.json();
                    const limitRule = rules.find((r) => r.type === "max_concurrent_streams");

                    if (limitRule) {
                        setMaxStreamRule({
                            value: parseInt(String(limitRule.settings.limit), 10),
                            enabled: limitRule.enabled,
                            enforce: limitRule.settings.enforce,
                            excludeSameIp: limitRule.settings.exclude_same_ip || false
                        });

                        // Fetch users for this rule
                        const usersRes = await fetch(withBase(`/api/rules/${limitRule.id}/users`));
                        if (!usersRes.ok) {
                            const legacyUsersRes = await fetch(withBase("/api/rules/max_concurrent_streams/users"));
                            if (legacyUsersRes.ok) {
                                const users: RuleUserSummary[] = await legacyUsersRes.json();
                                const enabledUsernames = new Set<string>(users.filter((u) => u.enabled).map((u) => u.username));
                                setRuleUsers(enabledUsernames);
                            }
                        } else {
                            const users: RuleUserSummary[] = await usersRes.json();
                            const enabledUsernames = new Set<string>(users.filter((u) => u.enabled).map((u) => u.username));
                            setRuleUsers(enabledUsernames);
                        }
                    }
                }
            } catch (e) {
                console.error("Failed to fetch rules", e);
            }
        };
        fetchRules();
    }, []);

    // Calculate violations
    const userViolations = useMemo(() => {
        // Only show badge if rule is enabled, limit is set, and NO acting configs (enforce/exclude) are active.
        if (!maxStreamRule.enabled || maxStreamRule.value <= 0 || maxStreamRule.enforce || maxStreamRule.excludeSameIp) {
            return new Set<string>();
        }

        const counts = new Map<string, number>();
        // Count ALL active sessions per user (globally, not just filtered)
        sessions.forEach(s => {
            const u = s.user;
            counts.set(u, (counts.get(u) || 0) + 1);
        });

        const violators = new Set<string>();
        counts.forEach((count, user) => {
            // Check if user is subject to the rule
            if (ruleUsers.has(user) && count > maxStreamRule.value) {
                violators.add(user);
            }
        });

        return violators;
    }, [sessions, maxStreamRule.enabled, maxStreamRule.value, maxStreamRule.enforce, maxStreamRule.excludeSameIp, ruleUsers]);

    return {
        ruleViolations: userViolations,
        maxStreamRule,
        setMaxStreamRule
    };
};
