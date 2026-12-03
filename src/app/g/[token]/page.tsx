import type { Metadata } from "next";
import { OnlinePlayClient } from "@/components/game/OnlinePlayClient";

type Props = { params: Promise<{ token: string }> };

export const metadata: Metadata = {
  title: "Rubi Online · Game",
  description: "Jogo online do sistema OperaRout",
};

/** Página pública do jogo online (sem login). Acesso só pelo token do link. */
export default async function GameOnlinePublicPage({ params }: Props) {
  const { token } = await params;
  return (
    <main className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100">
      <OnlinePlayClient token={token} />
    </main>
  );
}
