import { GameHub } from "@/components/game/GameHub";

/**
 * Aba Game — módulo isolado do Rubi.
 * Não lê/escreve tabelas do OperaRout; só embute o painel da cópia rubi-cabinet.
 */
export default function GamePage() {
  return <GameHub />;
}
