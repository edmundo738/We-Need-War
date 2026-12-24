import { Sheet } from './Sheet.tsx';

export function Rules({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Como se joga" onClose={onClose}>
      <section>
        <h3>Conquista de pares</h3>
        <p>
          Na tua vez, escolhe duas cartas da <b>mesma família</b>. O número não conta: 5♥ e K♥ são par, 5♥ e
          5♠ não. Se acertares, guardas as duas e continuas. Se falhares, a vez passa e as cartas ficam à
          vista de todos.
        </p>
      </section>
      <section>
        <h3>Quando restam 8 cartas ou menos</h3>
        <p>
          Se alguém falhar, é <b>Leva quem puder</b>: todos apanham o que conseguirem, ao mesmo tempo. Na tua
          vez podes pedir votação para dar o resto ao jogador com menos cartas. Têm de aceitar todos; uma
          recusa abre a recolha.
        </p>
        <p>
          As últimas 4 nunca fazem par. Quem lá chegar sem falhar pode simplesmente recolhê-las. Se com isso
          juntar as 52, vence logo ali.
        </p>
      </section>
      <section>
        <h3>O teu arsenal</h3>
        <p>
          Não podes ver as tuas cartas, só lembrar-te delas. Jogas sempre a mais antiga: puxa-a do fundo da
          pilha e larga-a na mesa.
          Tudo o que ganhas entra por cima.
        </p>
      </section>
      <section>
        <h3>Guerra</h3>
        <p>
          Todos jogam uma carta e a mais alta leva tudo. <b>Ás</b> vence <b>7</b>, e o 7 vence todas as
          outras: K, Q, J, 10, 9, 8, 6, 5, 4, 3, 2. Só há guerra se o empate for na carta mais alta.
        </p>
        <p>
          Na guerra cada empatado põe uma carta escondida e uma visível. Ganha a visível mais alta. Se
          empatarem, revelam-se as escondidas e somam-se as duas, com <b>+8</b> se forem da mesma família. J
          vale 11, Q 12, K 13. Ases e 7 iguais dos dois lados anulam-se. Novo empate prolonga a mesma guerra.
        </p>
        <p>
          Quem vence a guerra pode exigir duas cartas a cada adversário que enfrentou, de cima ou do fundo da
          pilha.
        </p>
      </section>
      <section>
        <h3>Fim</h3>
        <p>Quem fica sem cartas é eliminado. Vence o último que ainda as tiver.</p>
      </section>
    </Sheet>
  );
}
