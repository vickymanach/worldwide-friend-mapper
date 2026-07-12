"use client";

import dynamic from "next/dynamic";

/* MapLibre needs the browser — skip server rendering entirely */
const FriendMap = dynamic(() => import("@/components/FriendMap"), { ssr: false });

export default function Page() {
  return <FriendMap />;
}
