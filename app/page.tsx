"use client";

import dynamic from "next/dynamic";

const JarvisOrb = dynamic(() => import("@/components/JarvisOrb"), {
  ssr: false,
  loading: () => (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh", color: "#ffaa30", fontFamily: "monospace", fontSize: "1.2rem" }}>
      INITIALIZING ULTRON...
    </div>
  ),
});

export default function Home() {
  return <JarvisOrb />;
}
