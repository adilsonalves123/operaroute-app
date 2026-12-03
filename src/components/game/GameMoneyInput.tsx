"use client";

import { formatCredits, maskCreditsTyping, parseCredits } from "@/lib/game/format";

export function GameMoneyInput({
  value,
  onChange,
  min = 0,
}: {
  value: string;
  onChange: (v: string) => void;
  min?: number;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
      value={value}
      placeholder="0,00"
      onChange={(e) => onChange(maskCreditsTyping(e.target.value))}
      onBlur={() => onChange(formatCredits(Math.max(min, parseCredits(value))))}
    />
  );
}
