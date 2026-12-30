import { ComputerGame } from "@/components/ComputerGame";

export const metadata = { title: "Play the computer" };
export const dynamicParams = false;
export const generateStaticParams = () => [{ color: "white" }, { color: "black" }];

export default async function Page({ params }: { params: Promise<{ color: string }> }) {
  return <ComputerGame color={(await params).color === "black" ? "b" : "w"} />;
}
