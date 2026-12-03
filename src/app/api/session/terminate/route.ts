
import { NextResponse } from "next/server";
import { terminateSession, getDashboardSnapshot } from "@/lib/plex";
import { listInternalServers, DbServer } from "@/lib/servers";
import { sendSessionTerminatedNotification } from "@/lib/discord";
import { requireOwner } from "@/lib/auth-guard";
import { Logger } from "@/lib/logger";

export async function POST(request: Request) {
    // Killing someone else's stream is an administrative action.
    if (!(await requireOwner(request))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const body = await request.json();
        const { sessionId, serverId, reason } = body;


        if (!sessionId || !serverId) {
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

        // Try to fetch the session info before we terminate to ensure we have details
        let sessionToNotify = null;
        try {
            const snapshot = await getDashboardSnapshot(server);
            sessionToNotify = snapshot.sessions.find(s => s.id === sessionId || s.sessionKey === sessionId);
        } catch (e) {
            Logger.error("Failed to fetch session details for notification", e);
        }

        // Call the lib function
        await terminateSession(sessionId, server, reason || "Terminated via Plexmo");

        if (sessionToNotify) {
            // Send notification asynchronously
            sendSessionTerminatedNotification(sessionToNotify, reason || "Terminated via Plexmo").catch(e => Logger.error("Failed to send Discord notification", e));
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
