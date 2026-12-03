import type { Metadata } from "next";
import { RubiOnlineEmbed } from "@/components/game/RubiOnlineEmbed";

type Props = { params: Promise<{ token: string }> };

export const metadata: Metadata = {
  title: "Rubi Online · Jogar",
  description: "Jogue Rubi online — link da operação OperaRoute",
};

/** Página pública: abre o Rubi real (não o painel de operação). */
export default async function GameOnlinePublicPage({ params }: Props) {
  const { token } = await params;
  return <RubiOnlineEmbed token={token} />;
}
