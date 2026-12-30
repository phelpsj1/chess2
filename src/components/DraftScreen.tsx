import { type ReactNode, useState } from "react";
import { type Color, type Draft, draftOptions, type DraftType, getVariant } from "@/game";
import { useHoldRefresh } from "./hotRefresh";
import { COLOR_NAME, DRAFT_ORDER, draftedVariant, PIECE_NAME } from "./labels";
import { PieceIcon } from "./PieceIcon";
import { ExampleButton } from "./PowerDiagram";
import { useStartAtTop } from "./useStartAtTop";

export function DraftPicker({ color, busy = false, onDone }: {
  color: Color;
  busy?: boolean;
  onDone: (draft: Draft) => void;
}) {
  useStartAtTop();
  const [picks, setPicks] = useState<Partial<Draft>>({});
  useHoldRefresh(Object.keys(picks).length > 0);
  const left = DRAFT_ORDER.filter((type) => !picks[type]);

  return (
    <main className="mx-auto max-w-5xl px-4 pt-5 pb-28 sm:pt-8">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{COLOR_NAME[color]}, draft your army</h1>
      <p className="mt-2 text-muted">
        Pick one power for each piece type. Press ? to see one at work. Your opponent sees your picks once both of you are done.
      </p>
      <div className="mt-5 space-y-6 sm:mt-8 sm:space-y-7">
        {DRAFT_ORDER.map((type) => (
          <PowerGroup
            key={type}
            color={color}
            type={type}
            picked={picks[type]}
            onPick={(id) => setPicks((current) => ({ ...current, [type]: id }))}
          />
        ))}
      </div>
      <BottomBar>
        <span className="text-sm text-muted sm:text-base">
          {left.length ? `Left to pick: ${left.map((type) => PIECE_NAME[type]).join(", ")}` : "All picked"}
        </span>
        <button
          className="btn-primary shrink-0"
          disabled={left.length > 0 || busy}
          onClick={() => onDone(picks as Draft)}
        >
          Lock in picks
        </button>
      </BottomBar>
    </main>
  );
}

/** Keeps a screen's main button in reach however far the page is scrolled. */
function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 border-t border-line bg-page">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 short:py-1.5">
        {children}
      </div>
    </div>
  );
}

function PowerGroup({ color, type, picked, onPick }: {
  color: Color;
  type: DraftType;
  picked?: string;
  onPick: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 flex items-center gap-2 text-lg font-medium capitalize">
        <PieceIcon color={color} type={type} />
        {PIECE_NAME[type]}
      </legend>
      <div className="grid gap-2 sm:gap-3 md:grid-cols-3">
        {draftOptions(type).map((id) => {
          const { name, text } = getVariant(type, id);
          return (
            <div key={id} className="relative">
              <label className="power-card pr-10 sm:pr-11 md:h-full">
                <input
                  type="radio"
                  name={type}
                  className="sr-only"
                  checked={picked === id}
                  onChange={() => onPick(id)}
                />
                <span className="flex gap-3">
                  <PieceIcon color={color} type={type} power={id} className="size-12" />
                  <span>
                    <span className="block font-semibold">{name}</span>
                    <span className="mt-1 block text-sm text-muted">{text}</span>
                  </span>
                </span>
              </label>
              <ExampleButton color={color} type={type} power={id} name={name} />
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}

export function PassDevice({ onReady }: { onReady: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-4 text-center">
      <PieceIcon color="b" type="k" className="size-20" />
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Pass the device to Black</h1>
      <p className="mt-2 text-muted">White&rsquo;s picks are locked in and hidden.</p>
      <button className="btn-primary mt-6" onClick={onReady}>I&rsquo;m Black, start drafting</button>
    </main>
  );
}

export function Reveal({ drafts, onStart }: { drafts: Record<Color, Draft>; onStart: () => void }) {
  useStartAtTop();
  return (
    <main className="mx-auto max-w-5xl px-4 pt-5 pb-28 sm:pt-8">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">The armies</h1>
      <div className="mt-6 grid gap-8 md:grid-cols-2">
        {(["w", "b"] as const).map((color) => (
          <section key={color}>
            <h2 className="mb-3 text-xl font-medium">{COLOR_NAME[color]}</h2>
            <ArmyList color={color} draft={drafts[color]} />
          </section>
        ))}
      </div>
      <BottomBar>
        <span className="text-sm text-muted sm:text-base">You can check these during the game.</span>
        <button className="btn-primary shrink-0" onClick={onStart}>Start game</button>
      </BottomBar>
    </main>
  );
}

export function ArmyList({ color, draft }: { color: Color; draft: Draft }) {
  return (
    <ul className="space-y-3">
      {DRAFT_ORDER.map((type) => {
        const { name, text } = draftedVariant(draft, type);
        return (
          <li key={type} className="flex gap-3">
            <PieceIcon color={color} type={type} power={draft[type]} className="size-10" />
            <div>
              <div className="font-semibold">{name}</div>
              <div className="text-sm text-muted">{text}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
