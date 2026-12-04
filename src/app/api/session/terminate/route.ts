
import { NextResponse } from "next/server";
import { terminateSession, getDashboardSnapshot, type PlexSession } from "@/lib/plex";
import { listInternalServers, DbServer } from "@/lib/servers";
import { sendSessionTerminatedNotification } from "@/lib/discord";
import { requireOwner } from "@/lib/auth-guard";
import { Logger } from "@/lib/logger";
import { getServerSnapshot } from "@/lib/dashboard-cache";
import { normalizeTerminateReason } from "@/lib/terminate-reason";

export async function POST(request: Request) {
    // Killing someone else's stream is an administrative action.
    if (!(await requireOwner(request))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const body = await request.json();
        const { sessionId, serverId } = body;
        const reason = normalizeTerminateReason(body.reason);


        if (typeof sessionId !== "string" || !sessionId || typeof serverId !== "string" || !serverId) {
            return NextResponse.json(
                { error: "Missing sessionId or serverId" },
                { status: 400 }
            );
        }

        // Resolve server config
        // Use listInternalServers to get servers WITH tokens (PublicServer hides token)
        const servers = await listInternalServers();
        const server = servers.find((s: DbServer) => s.id === serverId);

        if (!server) {
            return NextResponse.json(
                { error: "Server not found" },
                { status: 404 }
            );
        }

        // Details for the "terminate" notification. The client sends Plex's
        // Session.id; matching only s.id (serverId:key) / sessionKey never hit,
        // so the notification silently never fired. Prefer the cached snapshot
        // — a live fetch here delayed the kill itself.
        const matches = (s: PlexSession) =>
            s.sessionId === sessionId || s.sessionKey === sessionId || s.id === sessionId;
        let sessionToNotify = getServerSnapshot(server.id)?.sessions.find(matches) ?? null;
        if (!sessionToNotify) {
            try {
                sessionToNotify = (await getDashboardSnapshot(server)).sessions.find(matches) ?? null;
            } catch (e) {
                Logger.error("Failed to fetch session details for notification", e);
            }
        }

        // Call the lib function
        await terminateSession(sessionId, server, reason);

        if (sessionToNotify) {
            // Send notification asynchronously
            sendSessionTerminatedNotification(sessionToNotify, reason).catch(e => Logger.error("Failed to send Discord notification", e));
        }

        return NextResponse.json({ success: true, message: "Session terminated" });
    } catch (error) {
        Logger.error("Terminate API Error:", error);
        return NextResponse.json(
            { error: (error as Error).message || "Failed to terminate session" },
            { status: 500 }
        );
    }
}
