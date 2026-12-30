import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">There is no page here</h1>
      <Link className="btn-primary mt-6" href="/">Go to Chess Two</Link>
    </main>
  );
}
