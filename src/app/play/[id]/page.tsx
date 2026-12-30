import { OnlineGame } from "@/components/OnlineGame";
import { readCode } from "@/gameCode";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <OnlineGame id={readCode((await params).id)} />;
}
