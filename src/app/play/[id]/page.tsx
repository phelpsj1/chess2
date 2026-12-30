import { OnlineGame } from "@/components/OnlineGame";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <OnlineGame id={(await params).id} />;
}
