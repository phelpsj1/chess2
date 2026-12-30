"use client";

/** Shown if a page breaks. Online games are safe on the server, so loading again brings them back. */
export default function ErrorPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Something went wrong</h1>
      <p className="mt-2 text-muted">Online games are saved, so loading the page again brings yours back.</p>
      <button className="btn-primary mt-6" onClick={() => window.location.reload()}>Load again</button>
    </main>
  );
}
