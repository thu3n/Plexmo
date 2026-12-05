"use client";

import { Skeleton } from "@/components/Skeleton";
import { useAuthMe } from "@/lib/use-auth-me";
import { useWrapped } from "../hooks/useWrapped";
import { useRewindPlayback } from "../hooks/useRewindPlayback";
import { FEATURES_OFF } from "../lib/story-cards";
import { TasteSharingControl } from "./consent/TasteSharingControl";
import { WrappedControls } from "./WrappedControls";
import { RewindHero } from "./RewindHero";
import { SummaryCard } from "./cards/SummaryCard";
import { StoryPlayer } from "./player/StoryPlayer";

/** /wrapped ("Rewind" in the UI) — one user's year in review: a landing page and a full-screen story. */
export function WrappedClient() {
    const { data, error, select, selectedUser } = useWrapped();
    const { user: me } = useAuthMe();
    const { playing, play, close, playButtonRef } = useRewindPlayback();
    // Taste match and share links act on the caller's own Rewind; an owner browsing
    // someone else's gets neither (the APIs would answer with the owner's data).
    const own = !selectedUser || (!!me && selectedUser === me.id);
    const features = data && own ? data.features : FEATURES_OFF;

    return (
        <div className="relative min-h-dvh text-white">
            {/* Same radial-gradient orbs as the dashboard (no blur filters — iOS perf). */}
            <div className="pointer-events-none fixed inset-0 z-0">
                <div className="absolute left-[-10%] top-[-10%] h-[500px] w-[500px] rounded-full bg-[radial-gradient(closest-side,rgba(251,191,36,0.08),transparent)]" />
                <div className="absolute right-[-10%] top-0 h-[600px] w-[600px] rounded-full bg-[radial-gradient(closest-side,rgba(168,85,247,0.10),transparent)]" />
                <div className="absolute bottom-[-10%] left-[20%] h-[500px] w-[500px] rounded-full bg-[radial-gradient(closest-side,rgba(59,130,246,0.05),transparent)]" />
            </div>

            <main className="relative z-10 mx-auto max-w-[1600px] px-4 sm:px-6 main-safe-top pb-dock lg:pb-8">
                <header className="mb-8 flex flex-col items-center gap-3 pt-2 text-center">
                    {data && (
                        <WrappedControls
                            year={data.wrapped.year}
                            years={data.years}
                            userId={data.wrapped.userId}
                            people={data.canPickUser ? data.people : null}
                            scope={data.scope}
                            onSelect={select}
                            extra={features.tasteMatch && <TasteSharingControl year={data.wrapped.year} scope={data.scope} />}
                        />
                    )}
                </header>

                {error ? (
                    <p className="mx-auto max-w-sm rounded-2xl border border-white/5 bg-white/[0.03] p-6 text-center text-sm text-white/60">
                        {error.message}
                    </p>
                ) : data ? (
                    <>
                        <RewindHero
                            year={data.wrapped.year}
                            name={data.wrapped.userName}
                            own={own}
                            empty={data.wrapped.totals.seconds <= 0}
                            playButtonRef={playButtonRef}
                            onPlay={play}
                        />
                        <div className="mt-12">
                            <SummaryCard data={data.wrapped} sharing={features.sharing} serverId={data.scope?.serverId ?? null} />
                        </div>
                        {playing && (
                            <StoryPlayer
                                key={`${data.wrapped.userId}-${data.wrapped.year}-${data.scope?.serverId ?? "all"}`}
                                data={data.wrapped}
                                serverSummary={data.serverSummary ?? null}
                                features={features}
                                scope={data.scope}
                                onClose={close}
                            />
                        )}
                    </>
                ) : (
                    <div className="mx-auto flex max-w-[380px] flex-col items-center gap-4">
                        <Skeleton className="h-[280px] w-full rounded-3xl" />
                        <Skeleton className="h-12 w-56 rounded-full" />
                    </div>
                )}
            </main>
        </div>
    );
}
