import Link from "next/link";
import { CHANGELOG } from "./changes";

const DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

/** What changed in the game, for players. */
export function Changelog() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link className="text-accent underline underline-offset-4" href="/">Back to the start</Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">What’s new</h1>
      <p className="mt-2 text-muted">Changes to Chess Two, newest first.</p>
      {CHANGELOG.map(({ date, changes }) => (
        <section key={date} className="mt-8">
          <h2 className="text-lg font-medium"><time dateTime={date}>{DAY.format(new Date(date))}</time></h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {changes.map(({ kind, text }) => (
              <li key={text} className="flex gap-3 py-3">
                <span className={`w-14 shrink-0 font-medium ${kind === "Rules" ? "text-accent" : "text-muted"}`}>{kind}</span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
