import { redirect } from "next/navigation";
import { rewindRedirectPath } from "@/features/wrapped/lib/rewind-format";

// "Rewind" is the user-facing name; /wrapped stays the canonical route.
// next/navigation's redirect() applies the URL Base on its own.
export default async function RewindPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    redirect(rewindRedirectPath(await searchParams));
}
