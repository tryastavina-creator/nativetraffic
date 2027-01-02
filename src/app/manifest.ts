import type { MetadataRoute } from "next";

/** Lets the phone add the panel to the home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Preven Hub",
    short_name: "Preven Hub",
    start_url: "/",
    display: "standalone",
    background_color: "#04090a",
    theme_color: "#04090a",
    icons: [192, 512].map((n) => ({ src: `/icons/app-${n}.png`, sizes: `${n}x${n}`, type: "image/png" })),
  };
}
