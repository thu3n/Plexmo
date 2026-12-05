import { cache } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { loadPublicShare } from "@/features/wrapped/server/load-public-share";
import { summaryFromShare } from "@/features/wrapped/lib/summary-model";
import { SummaryView } from "@/features/wrapped/components/summary/SummaryView";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }> };

// One resolve (and one counted view) per request, shared by metadata and page.
const load = cache(async (token: string) => loadPublicShare(token, { headers: await headers() }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const payload = await load((await params).token);
    return {
        title: payload ? `Plexmo Rewind ${payload.year}` : "Plexmo Rewind",
        description: null,
        referrer: "no-referrer",
        robots: { index: false, follow: false, noarchive: true },
    };
}

/**
 * PUBLIC page (middleware: PUBLIC_PAGE_SUBTREES). Renders the frozen,
 * sanitized snapshot of one Rewind; posters go through /api/share/image by
 * index. Privacy headers come from next.config.ts (SHARE_PAGE_HEADERS).
 */
export default async function SharePage({ params }: Props) {
    const { token } = await params;
    const payload = await load(token);
    if (!payload) notFound();
    const model = summaryFromShare(payload, token);

    return (
        <main className="relative z-10 mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(2rem+env(safe-area-inset-top))] text-white">
            <article className="glass-panel relative overflow-hidden rounded-3xl p-6">
                <div
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,rgba(251,191,36,0.22),transparent_60%)]"
                    aria-hidden
                />
                <div className="relative">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-300/90">Plexmo Rewind {model.year}</p>
                    <h1 className="mb-4 mt-3 text-2xl font-bold leading-tight">{model.userName}&apos;s year</h1>
                    <SummaryView model={model} />
                </div>
            </article>
            <p className="mt-4 text-center text-[11px] text-white/40">
                A snapshot shared from Plexmo. It was frozen when the link was created.
            </p>
        </main>
    );
}
