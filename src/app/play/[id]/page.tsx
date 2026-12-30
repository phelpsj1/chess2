import type { Metadata, ResolvingMetadata } from "next";
import { OnlineGame } from "@/components/OnlineGame";
import { readCode } from "@/gameCode";

const title = "You’re invited to a game of Chess Two";

/** Game links are only for the people they were sent to, so search engines should skip them. */
export async function generateMetadata(_: unknown, parent: ResolvingMetadata): Promise<Metadata> {
  const { openGraph } = await parent;
  return {
    title: { absolute: title },
    robots: { index: false },
    // Setting any of this replaces all of it, so keep the picture and the rest.
    openGraph: { ...openGraph, title } as Metadata["openGraph"],
  };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <OnlineGame id={readCode((await params).id)} />;
}
