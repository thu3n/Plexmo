import { useEffect, useState } from "react";
import { withBase } from "@/lib/base-path";

// A stopped card normally disappears on the next poll. If the client ignores
// the stop (some TVs do), re-enable the button after this so it can be retried.
const STOPPED_GRACE_MS = 30_000;

/**
 * Stop a stream with an optional message Plex shows the viewer. Errors are
 * returned for inline display (a blocking alert() looked broken in the iOS
 * PWA), and `stopped` keeps the card from being re-confirmed while the next
 * poll removes it.
 */
export const useSessionActions = () => {
    const [isTerminating, setIsTerminating] = useState(false);
    const [stopped, setStopped] = useState(false);
    const [stopError, setStopError] = useState<string | null>(null);

    useEffect(() => {
        if (!stopped) return;
        const timer = setTimeout(() => setStopped(false), STOPPED_GRACE_MS);
        return () => clearTimeout(timer);
    }, [stopped]);

    const stopStream = async (sessionId: string, serverId: string | undefined, reason: string): Promise<boolean> => {
        setStopError(null);
        setIsTerminating(true);
        try {
            const res = await fetch(withBase("/api/session/terminate"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sessionId, serverId, reason }),
            });
            if (!res.ok) {
                const body = (await res.json().catch(() => null)) as { error?: string } | null;
                throw new Error(body?.error || `Request failed (${res.status})`);
            }
            setStopped(true);
            return true;
        } catch (error) {
            console.error("Stop stream error:", error);
            setStopError(error instanceof Error ? error.message : "Failed to stop stream");
            return false;
        } finally {
            setIsTerminating(false);
        }
    };

    return { stopStream, isTerminating, stopped, stopError, clearStopError: () => setStopError(null) };
};
