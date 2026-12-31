import { Games } from "@/components/Games";

export const metadata = { title: "Finished games", robots: { index: false } };

export default function Page() {
  return <Games />;
}
