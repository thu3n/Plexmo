import { Suspense } from "react";
import { WrappedClient } from "@/features/wrapped/components/WrappedClient";

export const metadata = {
    title: "Rewind",
};

// useSearchParams (the ?user=&year=&server= selection) needs a Suspense boundary.
export default function WrappedPage() {
    return (
        <Suspense>
            <WrappedClient />
        </Suspense>
    );
}
