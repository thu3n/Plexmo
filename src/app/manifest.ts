import type { MetadataRoute } from "next";

import { getSetting } from "@/lib/settings";
// Used for the splash/background and the themed status bar so the standalone app
// doesn't flash white on launch.
import { APP_BACKGROUND_COLOR } from "@/lib/theme";
import { APP_ROOT, withBase } from "@/lib/base-path";

export const dynamic = "force-dynamic";

export default function manifest(): MetadataRoute.Manifest {
  let appName = "Plexmo";
  try {
    appName = getSetting("APP_NAME") || "Plexmo";
  } catch {
    // Settings DB may be unavailable during build/cold start — fall back to the default name.
  }

  return {
    name: appName,
    short_name: appName,
    description: "Live monitoring and analytics for your Plex servers",
    start_url: APP_ROOT,
    scope: APP_ROOT,
    display: "standalone",
    background_color: APP_BACKGROUND_COLOR,
    theme_color: APP_BACKGROUND_COLOR,
    icons: [
      {
        src: withBase("/icons/icon-192.png"),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: withBase("/icons/icon-512.png"),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: withBase("/icons/icon-maskable-512.png"),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
