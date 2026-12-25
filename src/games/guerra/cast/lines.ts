import type { CharacterId, Mood } from './characters.ts';

/**
 * O que cada uma diz. `{x}` é a pessoa de quem se fala.
 * Zuleika fala à moda de Luanda, a Star mistura inglês, a Nami poupa palavras.
 */
export type Cue =
  | 'menu' | 'poke' | 'sit' | 'myTurn' | 'waitYou'
  | 'myPair' | 'myStreak' | 'yourPair' | 'otherPair' | 'myMiss' | 'yourMiss' | 'otherMiss'
  | 'leftovers' | 'propose' | 'proposeMe' | 'againstDeal' | 'voteYes' | 'voteNo' | 'youVoteNo' | 'dealDone'
  | 'rush' | 'rushWin' | 'rushLose' | 'toWar'
  | 'highCard' | 'myRound' | 'yourRound' | 'loseBig'
  | 'warMine' | 'warYou' | 'warWatch' | 'ritual' | 'tied' | 'warWon' | 'warLost' | 'warYouWon' | 'warYouLost'
  | 'demand' | 'demanded' | 'youDemand'
  | 'low' | 'out' | 'youOut' | 'otherOut' | 'champion' | 'youChampion' | 'watching';

export type Line = readonly [text: string, mood: Mood];

const BASE: Readonly<Record<CharacterId, Readonly<Record<Cue, readonly Line[]>>>> = {
  zuleika: {
    menu: [
      ['Subestimas-me? Que erro delicioso.', 'smug'], ['Senta-te. A cadeira do derrotado está livre.', 'proud'],
      ['Eu não perco cartas, wi. Empresto-as.', 'smug'], ['Olhas para mim. Eu olho para as cartas. Vês a diferença?', 'flirt'],
    ],
    poke: [
      ['Mexe nas cartas, não em mim.', 'smug'], ['Um aviso. Não há segundo.', 'flirt'], ['Isto é ouro verdadeiro, cuidado.', 'proud'],
      ['Queres atenção ou queres ganhar?', 'thinking'],
    ],
    sit: [['Cinquenta e duas cartas. Todas minhas, falta só tu aceitares.', 'proud'], ['Bora lá. Sem choro no fim.', 'smug']],
    myTurn: [['Observa e aprende.', 'smug'], ['Deixa a rainha trabalhar.', 'proud'], ['Eu lembro-me de cada uma delas.', 'thinking']],
    waitYou: [['Estás à espera de quê? De um convite?', 'bored'], ['O tempo também é luxo. Joga.', 'bored'], ['Pensa mais alto, que eu ajudo. Mentira.', 'smug']],
    myPair: [['Mais duas para o cofre.', 'proud'], ['Família junta não se separa.', 'smug'], ['Fácil. Bué de fácil.', 'smug']],
    myStreak: [['Alguém me pare! Ah, ninguém consegue.', 'laugh'], ['Isto já é falta de respeito, eu sei.', 'laugh']],
    yourPair: [['Hm. Sorte também conta.', 'thinking'], ['Olha, afinal tens olhos.', 'smug'], ['Guarda bem. Eu sei onde elas estão.', 'flirt']],
    otherPair: [['Goza agora, {x}. É emprestado.', 'smug'], ['{x} está a sair da casca.', 'thinking']],
    myMiss: [['Isso não aconteceu. Ninguém viu.', 'pout'], ['Foi de propósito. Estratégia.', 'pout'], ['Ai, mambo...', 'shocked']],
    yourMiss: [['Obrigada por me mostrares essa carta.', 'laugh'], ['Ayé! Falhaste com estilo, pelo menos.', 'laugh'], ['Continua assim que eu compro outros brincos.', 'smug']],
    otherMiss: [['{x}, querida... isso nem parece teu.', 'laugh'], ['Anotado. Obrigada, {x}.', 'smug']],
    leftovers: [['Quem não falha até ao fim, manda no fim.', 'proud'], ['O resto é meu. Alguém contra?', 'smug']],
    propose: [['Proponho um tratado: isto vai para {x}. Assinem.', 'thinking'], ['Sejamos generosos com {x}. Sai mais barato do que uma guerra.', 'flirt']],
    proposeMe: [['Sou a que tem menos. São as contas, não é pena. Dêem cá.', 'thinking'], ['Preferem que eu as ganhe em guerra? Pensem bem.', 'flirt']],
    againstDeal: [['Hmm... e o que é que eu ganho com isso?', 'thinking'], ['Cheira-me a esquema.', 'thinking']],
    voteYes: [['Está bem. Hoje sinto-me caridosa.', 'proud'], ['Aceito. Mas ficas a dever-me.', 'flirt']],
    voteNo: [['Não. E digo-o com carinho.', 'smug'], ['Tratado? Prefiro guerra.', 'angry'], ['Nem pensar, wi. Isto agora é na mão.', 'angry']],
    youVoteNo: [['Ah, queres confusão? Vamos à confusão!', 'laugh'], ['Recusaste. Finalmente alguém com coluna.', 'proud']],
    dealDone: [['Civilizados. Que tédio.', 'bored']],
    rush: [['TIRA A MÃO DAÍ!', 'angry'], ['É tudo meu, saiam da frente!', 'panic']],
    rushWin: [['Mãos de ouro. Habitua-te.', 'proud']],
    rushLose: [['Vocês parecem gaivotas.', 'pout'], ['Partiram-me uma unha!', 'angry']],
    toWar: [['Acabou a brincadeira. GUERRA!', 'angry'], ['Agora sim, vamos ver quem sangra.', 'smug']],
    highCard: [['Ajoelhem-se.', 'proud'], ['Trouxe a artilharia.', 'smug']],
    myRound: [['Já estavam contadas.', 'smug'], ['Cobrança feita.', 'proud'], ['Obrigada pela contribuição.', 'laugh']],
    yourRound: [['Fica com elas. Por agora.', 'bored'], ['Hm, jogaste bem. Detesto isso.', 'pout'], ['Anda, enche a pilha. Depois eu levo tudo junto.', 'smug']],
    loseBig: [['O meu Ás? O MEU ÁS?!', 'shocked'], ['Isso doeu. Vou lembrar-me.', 'angry']],
    warMine: [['Escolheste a pessoa errada para empatar.', 'angry'], ['Ah... finalmente alguém à minha altura.', 'smug']],
    warYou: [['Olhos nos meus. As cartas já não te salvam.', 'focus'], ['Empatar comigo? Tens a certeza de que foi boa ideia?', 'flirt']],
    warWatch: [['Pipocas, por favor.', 'laugh'], ['Destruam-se. Eu fico com o que sobrar.', 'smug']],
    ritual: [['A que está escondida é que manda.', 'thinking'], ['Uma à vista. A outra é entre mim e a mesa.', 'focus']],
    tied: [['OUTRA VEZ? Não te largo.', 'angry'], ['Outra. Eu tenho o dia todo. E tu?', 'flirt']],
    warWon: [['QUEM É QUE MANDA NESTA MESA?!', 'laugh'], ['Guerra ganha. Tragam a minha coroa.', 'proud']],
    warLost: [['Não. Não, não, não. Conta outra vez.', 'shocked'], ['Ganhaste a guerra. Ainda não me ganhaste a mim.', 'sad']],
    warYouWon: [['Ok... isso foi bonito. Odeio-te.', 'pout'], ['Quem te ensinou a jogar assim?', 'shocked']],
    warYouLost: [['Ohh. Queres um lenço de seda?', 'laugh'], ['Levanta a cabeça. A próxima também perdes.', 'smug']],
    demand: [['E agora os juros.', 'smug'], ['Duas cartas. Escolho eu, claro.', 'proud']],
    demanded: [['Tira a mão do meu arsenal!', 'angry'], ['Vais pagar cada uma delas.', 'angry']],
    youDemand: [['Sem pressa. Eu sei exatamente o que me estás a tirar.', 'flirt'], ['Vá, tira. Vê se tremes.', 'smug']],
    low: [['Estou só a dar-vos esperança.', 'panic'], ['Poucas cartas... mas são das boas. Acho eu.', 'panic']],
    out: [['Uma rainha não cai. Abdica.', 'crying'], ['Isto foi roubo. Quero falar com o dono da casa.', 'sad']],
    youOut: [['Foi bom enquanto duraste.', 'sad'], ['Fica a ver. É onde se aprende.', 'smug']],
    otherOut: [['Adeus, {x}. Deixa o casaco.', 'smug'], ['Menos uma. Quem é a seguir?', 'proud']],
    champion: [['Eu avisei. A estratégia é o meu trono.', 'proud']],
    youChampion: [['A coroa fica-te bem. Só hoje.', 'proud'], ['Está bem. Ganhaste. Agora paga o jantar.', 'proud']],
    watching: [['Eu cá só observo. E julgo.', 'smug'], ['Assim não se joga, mas pronto.', 'bored']],
  },
  star: {
    menu: [
      ['Haha! Vais perder, darling. Certo?', 'laugh'], ['Come on, senta-te! Eu não mordo. Muito.', 'flirt'],
      ['Se eu ganhar, danças. Se perderes, também!', 'laugh'], ['Hello? Há alguém nesse planeta?', 'smug'],
    ],
    poke: [['Hey! Isso faz cócegas!', 'laugh'], ['Queres um autógrafo ou uma sova?', 'smug'], ['Boop! Agora é a minha vez.', 'flirt']],
    sit: [['LET’S GOOO! Baralha isso!', 'laugh'], ['Hoje sonhei que ganhava. É um sinal!', 'proud']],
    myTurn: [['My turn, my turn!', 'laugh'], ['Eeny, meeny, miny... tu!', 'thinking'], ['Eu juro que estava aqui uma igual.', 'thinking']],
    waitYou: [['Hellooo? Adormeceste?', 'bored'], ['Vá láaaa, estou a envelhecer!', 'pout'], ['Escolhe a da esquerda. Ou não. Não sei!', 'smug']],
    myPair: [['Match! Como nas apps!', 'laugh'], ['Yes, yes, YES!', 'proud'], ['Nem eu acredito!', 'shocked']],
    myStreak: [['ESTOU IMPARÁVEL, BABY!', 'laugh'], ['Alguém filme isto!', 'proud']],
    yourPair: [['Ok, ok, nice one!', 'proud'], ['Ei! Essa era a minha favorita!', 'pout'], ['Divide comigo? Não? Rude.', 'pout']],
    otherPair: [['{x}! Batoteira! Brincadeira... ou não.', 'smug'], ['Uau, {x}, deixa alguma para nós!', 'shocked']],
    myMiss: [['Oops.', 'shocked'], ['Quem é que trocou as cartas?!', 'pout'], ['Isso é um 6 ou um 9? Whatever!', 'laugh']],
    yourMiss: [['HAHA! Welcome to the club!', 'laugh'], ['Oh honey, no...', 'smug'], ['Estilo: dez. Memória: zero.', 'laugh']],
    otherMiss: [['{x} falhou?! Marquem no calendário!', 'laugh'], ['Aw, {x}, vem cá para um abraço.', 'flirt']],
    leftovers: [['Sobrou? Então é meu!', 'laugh']],
    propose: [['Votação! Damos isto a {x}? Eu sou a democracia!', 'proud'], ['Deal? Deal! {x} leva tudo e ninguém chora.', 'flirt']],
    proposeMe: [['Pleeease? Eu tenho tão poucas...', 'sad'], ['Dêem-me isso e eu pago as pizzas!', 'flirt']],
    againstDeal: [['Hmm... quanto é que isso me rende?', 'thinking'], ['Isto parece um golpe. Adoro.', 'smug']],
    voteYes: [['Sure! Que se lixe!', 'laugh'], ['Ok, mas é porque hoje estou fofa.', 'flirt']],
    voteNo: [['Nope! Quero caos!', 'laugh'], ['No way! TODOS ÀS CARTAS!', 'angry']],
    youVoteNo: [['DISSE QUE NÃO! ADORO!', 'laugh'], ['Uuuh, drama!', 'shocked']],
    dealDone: [['Paz? Boooring.', 'bored']],
    rush: [['MINE! MINE! MINE!', 'panic'], ['AAAH, SAI, SAI, SAI!', 'laugh']],
    rushWin: [['Fast hands, baby!', 'proud']],
    rushLose: [['Isso foi agressão!', 'shocked'], ['Eu escorreguei, não conta!', 'pout']],
    toWar: [['WE. NEED. WAR!', 'angry'], ['Agora é que isto fica bom!', 'laugh']],
    highCard: [['BOOM! Lida com isso!', 'laugh'], ['Olha para esta beleza!', 'proud']],
    myRound: [['Cha-ching!', 'laugh'], ['Vem para a Star!', 'flirt'], ['Too easy!', 'smug']],
    yourRound: [['Ok, essa foi boa, vá.', 'pout'], ['Boo! Vaiem comigo!', 'smug'], ['Sorte de principiante!', 'pout']],
    loseBig: [['NÃOOO! Essa era a minha melhor!', 'crying'], ['Devolve! Eu estava a brincar!', 'shocked']],
    warMine: [['Queres guerra? THEN WAR!', 'angry'], ['Oh, it’s ON!', 'laugh']],
    warYou: [['Tu e eu, darling. Fight me!', 'smug'], ['Não chores quando perderes, ok?', 'flirt']],
    warWatch: [['LUTA! LUTA! LUTA!', 'laugh'], ['Aposto em ninguém. Quero sangue!', 'laugh']],
    ritual: [['Não olhes, não olhes, não olhes...', 'panic'], ['A escondida é boa. Eu sinto. Acho.', 'thinking']],
    tied: [['DE NOVO?! O meu coração!', 'panic'], ['Isto é o destino, estou a dizer!', 'shocked']],
    warWon: [['EU GANHEI A GUERRA! WOOOO!', 'laugh'], ['Bow down, b... bebés!', 'proud']],
    warLost: [['Isto é bullying. Isto é bullying!', 'crying'], ['Não. Nope. Recuso-me.', 'shocked']],
    warYouWon: [['OH MY GOD. Isso foi hot.', 'shocked'], ['Ok, estou oficialmente com medo.', 'panic']],
    warYouLost: [['F no chat.', 'laugh'], ['Oh não... HAHAHA!', 'laugh']],
    demand: [['Shopping time!', 'proud'], ['Vou levar duas, embrulha.', 'smug']],
    demanded: [['Hey! Isso é assédio às minhas cartas!', 'angry'], ['Leva, mas deixa-me as bonitas...', 'sad']],
    youDemand: [['Tira devagarinho, vá...', 'flirt'], ['Não! A de cima não! Ou... sim?', 'panic']],
    low: [['Estou bem. ESTOU BEM.', 'panic'], ['Alguém empresta um Ás?', 'sad']],
    out: [['Game over? Já?! Quero revanche!', 'crying'], ['O chão é confortável. Fico aqui.', 'crying']],
    youOut: [['Noooo, eras a minha pessoa favorita!', 'crying'], ['Anda, senta-te ao meu lado a dizer mal delas.', 'flirt']],
    otherOut: [['Bye bye, {x}!', 'smug'], ['{x} caiu! Que episódio!', 'shocked']],
    champion: [['CAMPEÃ! Chamem os meus pais!', 'laugh']],
    youChampion: [['GANHASTE! Leva-me contigo na digressão!', 'proud'], ['OK, contra ti já não jogo. Mentira. Outra!', 'laugh']],
    watching: [['Estou só a comentar em directo!', 'laugh'], ['Isto é melhor que série.', 'proud']],
  },
  nami: {
    menu: [
      ['Hmph. Ainda achas que vais ganhar?', 'smug'], ['Já calculei o fim. Não te vai agradar.', 'proud'],
      ['Podes sentar-te. Em silêncio, de preferência.', 'bored'], ['Interessante. Voltaste.', 'thinking'],
    ],
    poke: [['...Tens três segundos para tirar a mão.', 'angry'], ['Que impaciência.', 'bored'], ['Distrair-me não resulta. Quase.', 'flirt']],
    sit: [['Que comece.', 'focus'], ['Decorem bem. Eu vou decorar.', 'smug']],
    myTurn: [['Estava à espera deste momento.', 'focus'], ['Terceira a contar da borda.', 'thinking'], ['Silêncio, por favor.', 'focus']],
    waitYou: [['A hesitação também é uma resposta.', 'bored'], ['Posso ler um livro entretanto.', 'bored'], ['O medo fica-te bem.', 'smug']],
    myPair: [['Previsível.', 'proud'], ['Como as pétalas: aos pares.', 'proud'], ['Hm. Correcto.', 'smug']],
    myStreak: [['Não é sorte. É memória.', 'smug'], ['Podem desistir, se quiserem.', 'proud']],
    yourPair: [['Aceitável.', 'thinking'], ['Não esperava isso de ti.', 'shocked'], ['Aproveita. As flores também caem.', 'smug']],
    otherPair: [['{x} acertou. Vou registar o milagre.', 'smug'], ['Ruidosa, mas eficaz.', 'bored']],
    myMiss: [['...Foi um teste.', 'pout'], ['O erro também é informação.', 'thinking']],
    yourMiss: [['Obrigada pela informação.', 'smug'], ['Tão transparente.', 'laugh'], ['Estava à tua frente.', 'bored']],
    otherMiss: [['Como previ, {x}.', 'smug'], ['{x}, eu avisei. Com os olhos.', 'bored']],
    leftovers: [['A paciência recolhe o que resta.', 'proud']],
    propose: [['A solução racional é entregar isto a {x}.', 'thinking'], ['{x} precisa. Nós ganhamos tempo. Votem.', 'focus']],
    proposeMe: [['Tenho menos cartas. A lógica é evidente.', 'thinking'], ['Dêem-mas. Prometo não sorrir.', 'flirt']],
    againstDeal: [['Que mais escondes nessa proposta?', 'thinking'], ['Uma cedência hoje, uma derrota amanhã.', 'focus']],
    voteYes: [['Aceito. Já contei com isso.', 'proud'], ['Muito bem.', 'idle']],
    voteNo: [['Recuso.', 'bored'], ['Não ofereço armas a quem me quer matar.', 'focus']],
    youVoteNo: [['Escolheste o caos. Anotado.', 'smug'], ['Coragem. Ou tolice.', 'thinking']],
    dealDone: [['A diplomacia é uma guerra mais lenta.', 'smug']],
    rush: [['Com licença. São minhas.', 'focus'], ['...Que falta de modos.', 'shocked']],
    rushWin: [['Rápida e silenciosa.', 'proud']],
    rushLose: [['Não me rebaixo a isso.', 'pout'], ['Bárbaros.', 'angry']],
    toWar: [['Agora a memória paga-se.', 'smug'], ['A guerra é só uma conta por resolver.', 'focus']],
    highCard: [['Fim da discussão.', 'proud'], ['Estava guardada para ti.', 'smug']],
    myRound: [['Naturalmente.', 'proud'], ['Mais uma pétala.', 'smug'], ['Obrigada.', 'idle']],
    yourRound: [['Hm. Fica com isso.', 'bored'], ['Já sei onde as guardaste.', 'smug'], ['Uma ronda não é um jogo.', 'thinking']],
    loseBig: [['...Isso não estava nos cálculos.', 'shocked'], ['Vou recuperá-la.', 'angry']],
    warMine: [['Então será assim.', 'focus'], ['Vais arrepender-te de me igualar.', 'angry']],
    warYou: [['Mostra-me do que és feito.', 'smug'], ['Não desvies o olhar.', 'focus']],
    warWatch: [['Observem. Vai cair já.', 'thinking'], ['Que espectáculo tão pouco elegante.', 'bored']],
    ritual: [['O que se esconde pesa mais.', 'thinking'], ['Uma pétala de cada lado.', 'focus']],
    tied: [['...Persistente.', 'shocked'], ['O destino está indeciso. Eu não.', 'focus']],
    warWon: [['Vence com inteligência.', 'proud'], ['Estava decidido há três jogadas.', 'smug']],
    warLost: [['...Impossível.', 'shocked'], ['Não olhes para mim agora.', 'crying']],
    warYouWon: [['Mudaste. Interessa-me.', 'flirt'], ['...Admito. Foi belo.', 'shocked']],
    warYouLost: [['Respira. Passa.', 'smug'], ['Era só uma guerra. Vais ter outras para perder.', 'laugh']],
    demand: [['Sei exactamente quais quero.', 'smug'], ['O tributo, por favor.', 'proud']],
    demanded: [['Escolhe bem. Só terás esta oportunidade.', 'angry'], ['Que mão tão fria.', 'pout']],
    youDemand: [['Se tirares do fundo, tiras o meu próximo passo.', 'thinking'], ['Olha-me nos olhos enquanto escolhes.', 'flirt']],
    low: [['Estou... confortável.', 'panic'], ['Ainda há uma saída. Há sempre.', 'focus']],
    out: [['As flores também sabem cair.', 'crying'], ['...Perdi. Digam-no em voz baixa.', 'sad']],
    youOut: [['Aguentaste mais do que previ.', 'sad'], ['Descansa. Eu trato delas.', 'smug']],
    otherOut: [['Adeus, {x}. Sem ressentimentos.', 'smug'], ['Uma cadeira vazia. Que paz.', 'proud']],
    champion: [['Eu disse que já conhecia o fim.', 'proud']],
    youChampion: [['...Reconheço a derrota. Só a ti.', 'flirt'], ['Venceste. Volta amanhã. Vou estar preparada.', 'proud']],
    watching: [['Assistir também é jogar.', 'thinking'], ['Hmph. Eu teria escolhido outra.', 'smug']],
  },
};

export interface Beat {
  readonly who: CharacterId;
  readonly text: string;
  readonly mood: Mood;
}

/** Conversas entre elas, para os intervalos: a mesa fica viva mesmo quando ninguém está a jogar. */
/**
 * Segunda camada de falas: o mesmo guião, o dobro do veneno.
 *
 * Insultos, brincadeiras, respostas e provocações. A zuleika fala à moda de Luanda, a star mistura inglês e a nami
 * poupa palavras — se uma fala pudesse ser dita por outra, está mal escrita.
 */
type Book = Readonly<Record<CharacterId, Partial<Record<Cue, readonly Line[]>>>>;

const EXTRA: Book = {
  zuleika: {
    poke: [
      ['Essa mão. Ou a tiras, ou eu fico com ela.', 'angry'],
      ['Estás a tocar numa rainha. Cumprimenta primeiro.', 'proud'],
      ['Tira o dedo, wi, antes que eu goste.', 'flirt'],
    ],
    sit: [['Senta-te direito. Vou olhar para ti a partida toda.', 'smug'], ['Última vez que aviso: perder com elegância.', 'proud']],
    myTurn: [
      ['Silêncio. A rainha está a contar.', 'proud'],
      ['Eu não escolho. Eu decido.', 'smug'],
      ['Dá-me a mão. Não essa, a do baralho.', 'flirt'],
      ['Já vi tudo nesta mesa. Falta só veres tu.', 'bored'],
    ],
    waitYou: [
      ['Estou a ficar mais nova à espera. É magia.', 'bored'],
      ['Levanta a carta. Não é um documento.', 'smug'],
      ['Ai, estes nervos. São teus, não meus.', 'laugh'],
      ['Quatro segundos. Depois passo a olhar para o teto.', 'bored'],
    ],
    myPair: [
      ['Encontrei. Não foi difícil, estavam a olhar para mim.', 'proud'],
      ['Duas. Como os brincos que tu não podes pagar.', 'smug'],
      ['Isto é memória, querida. Tu tens aí sorte.', 'laugh'],
    ],
    myStreak: [
      ['Mais um par. Já nem festejo, é rotina.', 'bored'],
      ['Podem desistir. Eu assino os papéis.', 'proud'],
      ['Isto é bullying, e eu sou a vítima do meu próprio talento.', 'laugh'],
    ],
    yourPair: [
      ['Uau. Houve milagre e eu não fui avisada.', 'shocked'],
      ['Boa. Agora repete, que eu estou a rir.', 'laugh'],
      ['Tiraste duas. Eu tiro o resto.', 'smug'],
    ],
    otherPair: [
      ['{x}, com essa memória toda, ainda perdes. É arte.', 'laugh'],
      ['Deixa-a ganhar um par. Faz bem ao ego dela.', 'bored'],
      ['{x} a jogar bem? Apontem a data.', 'smug'],
    ],
    myMiss: [
      ['Não vi nada. Alguém viu? Ninguém viu.', 'pout'],
      ['Eu estava a testar-vos. Passaram.', 'smug'],
      ['Essa carta fugiu-me. Vou falar com o baralho.', 'angry'],
      ['Ai, wi, a minha reputação.', 'crying'],
    ],
    yourMiss: [
      ['Doeu? Doeu a mim ver isso.', 'laugh'],
      ['Continua. Um dia acertas uma.', 'smug'],
      ['Essa foi de graça. Amanhã cobro.', 'flirt'],
      ['Sabes o que é pior? Eu já sabia.', 'proud'],
    ],
    otherMiss: [
      ['{x}, querida, isso foi quase ternurento.', 'laugh'],
      ['Anotado, {x}. Com data e hora.', 'smug'],
      ['Falhar assim à frente de todos é preciso coragem.', 'thinking'],
    ],
    leftovers: [['O resto é meu por direito. E por vontade.', 'proud'], ['Sobras também são cartas. E eu não desperdiço.', 'smug']],
    propose: [['Dou a {x}. Não é bondade, é contabilidade.', 'thinking'], ['Vamos ser civilizados. Só hoje.', 'bored']],
    proposeMe: [['Estou em baixo. Isto é a vossa oportunidade de serem espertos.', 'thinking'], ['Dêem-me essas cartas e eu esqueço o insulto.', 'smug']],
    againstDeal: [['Tem um preço. Tudo tem.', 'smug'], ['Não gosto de partilhar. Nunca gostei.', 'angry']],
    voteYes: [['Sim. Mas fica escrito quem foi generosa.', 'proud'], ['Aceito. Depois não digam que sou má.', 'smug']],
    voteNo: [['Nem morta, wi.', 'angry'], ['Tratado comigo? Só de rendição.', 'proud'], ['Guerra. É mais limpo.', 'smug']],
    rush: [['É TUDO MEU! TIRA AS PATAS!', 'panic'], ['Quem pegar primeiro, vive.', 'angry']],
    toWar: [['Chega de conversa. Guerra!', 'angry'], ['Vamos ver de que é que vocês são feitos.', 'focus']],
    highCard: [['Ás. Como eu.', 'proud'], ['A artilharia nunca falha.', 'smug']],
    myRound: [['Obrigada pelas cartas. E pela lição.', 'proud'], ['Já estavam contadas, meninas.', 'smug']],
    yourRound: [['Levaste esta. Vais lembrar-te da minha cara.', 'pout'], ['Boa mão. Mau gosto em ganhar assim.', 'thinking']],
    loseBig: [['O MEU ÁS? Isso é roubo à mão armada.', 'angry'], ['Ok. Agora é pessoal.', 'focus']],
    warMine: [['Escolheste-me para empatar. Coragem ou burrice?', 'angry'], ['Empate comigo é um erro que se paga.', 'proud']],
    warYou: [['Olha-me nos olhos. Depois nas cartas. Depois chora.', 'smug'], ['Tu e eu. Hoje acaba.', 'focus']],
    warWatch: [['Matem-se. Eu aplaudo.', 'laugh'], ['Isto é espetáculo e eu tenho bilhete.', 'smug']],
    ritual: [['Uma à vista. A outra é segredo meu.', 'focus'], ['A escondida decide. Como na vida.', 'thinking']],
    tied: [['Outra vez? Eu não tenho pressa.', 'smug'], ['Empate atrás de empate. Isto já é casamento.', 'laugh']],
    warWon: [['Tragam a coroa e digam obrigada.', 'proud'], ['GUERRA É MEU SEGUNDO NOME!', 'laugh']],
    warLost: [['Não. Isto não se faz a uma rainha.', 'crying'], ['Perdi. Amanhã compro outra mesa.', 'sad']],
    warYouWon: [['Isso foi bonito. Vou odiar-te com carinho.', 'pout'], ['Ganhaste-me. Uma vez.', 'thinking']],
    warYouLost: [['Ai. Vai ali chorar que eu espero.', 'laugh'], ['Levanta-te. A humilhação continua.', 'smug']],
    demand: [['Juros. Chama-se juros.', 'proud'], ['Duas. Escolho as melhores, claro.', 'smug']],
    demanded: [['Mão fora do meu arsenal, criatura.', 'angry'], ['Tiraste-me uma. Vais pagar três.', 'focus']],
    youDemand: [['Tira. Eu sei contar até duas.', 'flirt'], ['Vais arrepender-te antes de a vires.', 'smug']],
    low: [['Poucas cartas. Muitas ideias.', 'panic'], ['Estou a poupar, não estou a perder.', 'proud']],
    out: [['Isto foi negociado. Eu sei que foi.', 'crying'], ['Saio, mas levo a dignidade e o casaco.', 'sad']],
    youOut: [['Já? Ainda nem aqueci.', 'bored'], ['Fica a ver. É educativo.', 'smug']],
    otherOut: [['Adeus, {x}. Fecha a porta.', 'smug'], ['Menos uma. A mesa já respira.', 'proud']],
    champion: [['Ganhei eu. Como sempre. Que seca.', 'proud']],
    youChampion: [['Ganhaste. Vou dizer a todos que foi sorte.', 'pout'], ['Coroa-te. Amanhã tiro-ta.', 'smug']],
    watching: [['Eu só observo. E julgo. Muito.', 'smug'], ['Isto é lento. Eu é que sou rápida.', 'bored']],
  },
  star: {
    poke: [
      ['Ai! Isso foi assédio digital!', 'shocked'],
      ['Toca outra vez e eu mordo, darling.', 'flirt'],
      ['Boop de volta. Agora estamos quites.', 'laugh'],
    ],
    sit: [['Ok, ok, cheguei, a festa pode começar!', 'laugh'], ['Eu trouxe snacks e más intenções.', 'proud']],
    myTurn: [
      ['Star on the move, baby!', 'proud'],
      ['Ok, foco. Memória. Não me falhes agora.', 'focus'],
      ['Escolho com o coração. E com os olhos. Muito.', 'laugh'],
      ['Silêncio, o cérebro está a carregar.', 'thinking'],
    ],
    waitYou: [
      ['Hellooo? Estou a ficar velha aqui.', 'bored'],
      ['Joga! Eu já vi este filme.', 'pout'],
      ['Queres que cante? Vou cantar.', 'laugh'],
      ['Três... dois... um... e nada!', 'smug'],
    ],
    myPair: [
      ['BOOM! Memória de elefante, baby!', 'laugh'],
      ['Sim, sim, SIM! Alguém viu? Todos viram.', 'proud'],
      ['Estava a ver aquela carta desde o início.', 'smug'],
    ],
    myStreak: [
      ['I’m on fire! Alguém chame os bombeiros!', 'laugh'],
      ['Isto não é jogo, é um concerto meu.', 'proud'],
      ['Podem ir embora, eu fico com as cartas todas.', 'smug'],
    ],
    yourPair: [
      ['Wait, what?! Essa era minha!', 'shocked'],
      ['Ok ok, weird flex, but okay.', 'pout'],
      ['Boa. Odeio isso. Boa.', 'laugh'],
    ],
    otherPair: [
      ['{x}! Batota! ...É brincadeira. Ou não.', 'smug'],
      ['{x} está imparável. Alguém a pare! Ou não.', 'laugh'],
      ['Uau, {x}, deixa alguma coisa para nós!', 'pout'],
    ],
    myMiss: [
      ['WHAT? Isso não estava aí!', 'shocked'],
      ['Ok, quem mexeu no baralho? Confessem.', 'angry'],
      ['Memória: zero. Estilo: dez. Empate.', 'laugh'],
      ['Eu sabia. Eu sabia e escolhi mal. É pior.', 'pout'],
    ],
    yourMiss: [
      ['HAHAHA! Welcome to the club, honey!', 'laugh'],
      ['Ai, dói de ver. Continua.', 'smug'],
      ['Essa foi tão má que me deu pena.', 'flirt'],
      ['Obrigada pela carta, darling!', 'laugh'],
    ],
    otherMiss: [
      ['{x} falhou? Marquem a data!', 'laugh'],
      ['Aw, {x}. Queres um abraço? Com faca?', 'smug'],
      ['{x}, isso foi uma decisão... ousada.', 'thinking'],
    ],
    leftovers: [['Sobras? I love sobremesas!', 'laugh'], ['O resto é meu. Alguém tem objeções? Ninguém? Ótimo!', 'proud']],
    propose: [['Democracia! Damos a {x}? Votei sim!', 'proud'], ['Deal! Eu adoro dar coisas. Não é verdade, mas adoro.', 'laugh']],
    proposeMe: [['Pleeease? Eu tenho três cartas e um sonho.', 'sad'], ['Dêem-me e eu pago pizzas. Prometo. Talvez.', 'flirt']],
    againstDeal: [['Hmm... isto dá-me quantas cartas? Zero? Rude.', 'thinking'], ['Cheira a esquema. Adoro esquemas.', 'smug']],
    voteYes: [['Sure, let’s go! Menos drama, mais jogo.', 'laugh'], ['Sim! Mas fica registado: eu sou génia.', 'proud']],
    voteNo: [['NOPE! Quero caos!', 'laugh'], ['Deal? Eu? Nunca!', 'angry']],
    rush: [['MINE! É TUDO MEU!', 'panic'], ['AAAH! MÃOS FORA, MÃOS FORA!', 'laugh']],
    toWar: [['GUERRA! Eu pedi isto!', 'laugh'], ['Finalmente, violência saudável!', 'proud']],
    highCard: [['Ás na mão, baby!', 'proud'], ['Isso é a minha carta da sorte. Sempre foi.', 'smug']],
    myRound: [['Levei! Eu disse que levava!', 'laugh'], ['Obrigada, obrigada, sem autógrafos.', 'proud']],
    yourRound: [['Ok, ganhaste essa. Foi pena. Condenada.', 'pout'], ['Aproveita. Dura pouco.', 'smug']],
    loseBig: [['O MEU ÁS?! Não acredito!', 'shocked'], ['Isso é um crime contra a humanidade.', 'angry']],
    warMine: [['Empatar comigo? Ousado.', 'proud'], ['Oh, agora é que vai ficar bonito.', 'laugh']],
    warYou: [['Tu e eu? Vamos dançar!', 'laugh'], ['Olha, isto é a minha parte favorita.', 'proud']],
    warWatch: [['Pipocas! Alguém tem pipocas?', 'laugh'], ['Não lutem por mim, lutem pela mesa!', 'smug']],
    ritual: [['A escondida manda. Que nervos!', 'panic'], ['Eu escolho sempre a errada. Sempre.', 'pout']],
    tied: [['OUTRA VEZ?! Isto é um loop!', 'shocked'], ['Empate atrás de empate. Adoro caos!', 'laugh']],
    warWon: [['YES! YES! YES! CHUPA!', 'laugh'], ['Disse ou não disse? DISSE!', 'proud']],
    warLost: [['Não... não... NÃO!', 'crying'], ['Humilhação total. Vou processar a mesa.', 'sad']],
    warYouWon: [['Ok. Isso foi lindo. Odeio-te.', 'pout'], ['Quem te ensinou a jogar assim?!', 'shocked']],
    warYouLost: [['Ai. Queres um lenço? Tenho vários.', 'laugh'], ['Chora baixinho que a mesa está a ver.', 'smug']],
    demand: [['Taxa! Chama-se taxa.', 'proud'], ['Duas cartas. Escolho as brilhantes.', 'smug']],
    demanded: [['AI! A MINHA CARTA!', 'angry'], ['Ok, isso agora é guerra pessoal.', 'focus']],
    youDemand: [['Tira. Eu guardo tudo na memória.', 'smug'], ['Vais pagar isso com juros, honey.', 'flirt']],
    low: [['Poucas cartas. Muito drama.', 'panic'], ['Estou em modo sobrevivência!', 'panic']],
    out: [['Sério? Eu? Eliminada?!', 'crying'], ['Isto é um erro de casting.', 'sad']],
    youOut: [['Bye! Vê-se do sofá!', 'laugh'], ['Fica a torcer. Ninguém te ouve.', 'smug']],
    otherOut: [['Bye, {x}! Beijinhos!', 'laugh'], ['{x} foi-se. A festa melhorou.', 'proud']],
    champion: [['EU! Eu ganhei! Eu sou lendária!', 'laugh']],
    youChampion: [['Ganhaste. Hoje. Só hoje.', 'pout'], ['Ok, campeão. Reza para não haver revanche.', 'smug']],
    watching: [['Eu podia estar a jogar, sabes?', 'bored'], ['Isto é lento. Eu sou rápida.', 'pout']],
  },
  nami: {
    poke: [
      ['Toca outra vez e aprendes o que é frio.', 'angry'],
      ['Esse dedo é teu. Trata-o bem.', 'bored'],
      ['Interessante. Erro registado.', 'thinking'],
    ],
    sit: [['Vamos jogar. Sem discursos.', 'bored'], ['Sentei-me. Podes começar a perder.', 'smug']],
    myTurn: [['Vejo. Escolho. Acabou.', 'focus'], ['A memória é um músculo. O meu está treinado.', 'proud'], ['Não desvies os olhos. Vou escolher.', 'thinking']],
    waitYou: [
      ['Demoras. Eu conto por segundos.', 'bored'],
      ['Joga. O silêncio é meu, não teu.', 'smug'],
      ['Estás a pensar. Nota-se. É raro.', 'laugh'],
    ],
    myPair: [['Duas. Como previsto.', 'proud'], ['Estavam onde eu as deixei.', 'smug'], ['Não é sorte. É atenção.', 'thinking']],
    myStreak: [['Continuem. Eu conto as minhas.', 'bored'], ['Isto está a deixar de ser interessante.', 'proud']],
    yourPair: [['Estranho. Mas aceito.', 'thinking'], ['Bom. Isso torna o jogo mais curto.', 'smug']],
    otherPair: [['{x} acertou. O mundo ainda gira.', 'bored'], ['{x}, guarda essas cartas. Vou pedi-las.', 'smug']],
    myMiss: [['Erro meu. Não se repete.', 'pout'], ['Interessante. A mesa enganou-me.', 'thinking'], ['Registei. Aprendi. Segue.', 'focus']],
    yourMiss: [['Previsível.', 'smug'], ['Não. Não vou gozar. Vou só ganhar.', 'bored'], ['Obrigada. A carta fica comigo, sabes.', 'thinking']],
    otherMiss: [['{x}, isso foi descuido.', 'bored'], ['{x} falhou. Fica anotado.', 'smug']],
    leftovers: [['O resto. Rápido, por favor.', 'bored']],
    propose: [['Damos a {x}. É eficiente.', 'thinking'], ['Não me interessa quem fica. Interessa acabar.', 'bored']],
    proposeMe: [['Estou sem cartas. Isso é um problema vosso.', 'focus']],
    againstDeal: [['Não vejo vantagem. Recuso.', 'thinking']],
    voteYes: [['Aceito. Próximo assunto.', 'bored']],
    voteNo: [['Não. Sem discussão.', 'angry'], ['Recuso. E já está.', 'bored']],
    rush: [['Minhas.', 'focus'], ['Tira a mão. Agora.', 'angry']],
    toWar: [['Guerra. Enfim, algo rápido.', 'focus'], ['Chega de teatro.', 'bored']],
    highCard: [['Naturalmente.', 'proud'], ['A carta certa. Sempre.', 'smug']],
    myRound: [['Como planeado.', 'proud'], ['Obrigada. Não precisas de agradecer.', 'smug']],
    yourRound: [['Ficaste com elas. Fica com o problema.', 'bored'], ['Boa. Uma vez.', 'thinking']],
    loseBig: [['Perdi um Ás. Isso não volta a acontecer.', 'focus']],
    warMine: [['Empataste com a pessoa errada.', 'angry'], ['Agora sou eu que decido.', 'focus']],
    warYou: [['Olha para mim. Só uma vez.', 'thinking'], ['Tu. Eu. O resto desaparece.', 'focus']],
    warWatch: [['Não me envolvam. Observo melhor.', 'bored'], ['Gastem-se. Sobra mais para mim.', 'smug']],
    ritual: [['A escondida. Sempre a escondida.', 'focus'], ['Uma à vista. A outra é minha.', 'thinking']],
    tied: [['De novo. Que seca.', 'bored'], ['Empate. Repetimos. E depois ganho.', 'focus']],
    warWon: [['Como devia ser.', 'proud'], ['Guerra ganha. Não festejo.', 'bored']],
    warLost: [['Perdi. Não vou explicar.', 'sad'], ['Isso não se repete. Nunca.', 'focus']],
    warYouWon: [['Ganhaste. Memorizo.', 'thinking'], ['Boa guerra. Não voltes a fazer isso.', 'pout']],
    warYouLost: [['Levanta-te. A mesa não espera.', 'bored'], ['Perder é informação.', 'thinking']],
    demand: [['Duas. Sem escolha.', 'proud'], ['Dá-me as que eu apontar.', 'focus']],
    demanded: [['Tiraste-me uma. Vais devolver duas.', 'angry'], ['Isso foi um erro.', 'focus']],
    youDemand: [['Leva. Eu sei onde está tudo.', 'smug'], ['Leva as duas. Vais precisar.', 'thinking']],
    low: [['Poucas. Suficientes.', 'focus'], ['Estou em baixo. Não estou fora.', 'proud']],
    out: [['Saio. Não fui eu que perdi. Foi a mesa.', 'sad'], ['Isto é temporário.', 'thinking']],
    youOut: [['Fica. Observa. Aprende.', 'bored']],
    otherOut: [['{x} saiu. Menos ruído.', 'bored'], ['Adeus, {x}.', 'thinking']],
    champion: [['Ganhei. Não houve dúvida em nenhum momento.', 'proud']],
    youChampion: [['Ganhaste. Aceito. Uma vez.', 'thinking']],
    watching: [['Continuo a ver. É o que faço melhor.', 'bored']],
  },
};

function merge(base: Readonly<Record<CharacterId, Readonly<Record<Cue, readonly Line[]>>>>, extra: Book) {
  const out = {} as Record<CharacterId, Record<Cue, readonly Line[]>>;
  for (const id of Object.keys(base) as CharacterId[]) {
    const row = { ...base[id] } as Record<Cue, readonly Line[]>;
    for (const [cue, lines] of Object.entries(extra[id] ?? {}) as [Cue, readonly Line[]][]) {
      row[cue] = [...(row[cue] ?? []), ...lines];
    }
    out[id] = row;
  }
  return out as Readonly<Record<CharacterId, Readonly<Record<Cue, readonly Line[]>>>>;
}

/** O guião completo: o de base mais a camada de insultos e brincadeiras. */
export const LINES = merge(BASE, EXTRA);

export const BANTER: readonly (readonly Beat[])[] = [
  [
    { who: 'star', text: 'Zuzu, empresta-me esses brincos?', mood: 'flirt' },
    { who: 'zuleika', text: 'Empresto. No dia em que me ganhares uma guerra.', mood: 'smug' },
    { who: 'star', text: 'Então nunca. Ok.', mood: 'pout' },
  ],
  [
    { who: 'zuleika', text: 'Nami, tu piscas os olhos de vez em quando?', mood: 'thinking' },
    { who: 'nami', text: 'Só quando não há nada para ver.', mood: 'smug' },
  ],
  [
    { who: 'star', text: 'Quem perder paga o jantar!', mood: 'laugh' },
    { who: 'nami', text: 'Então já escolheste o restaurante?', mood: 'smug' },
    { who: 'star', text: 'HEY!', mood: 'angry' },
  ],
  [
    { who: 'nami', text: 'Star. Estás a mastigar em cima das cartas.', mood: 'bored' },
    { who: 'star', text: 'É concentração!', mood: 'pout' },
  ],
  [
    { who: 'zuleika', text: 'Alguém aqui está a suar. E não sou eu.', mood: 'smug' },
    { who: 'star', text: 'Está calor, ok?!', mood: 'panic' },
  ],
  [
    { who: 'nami', text: 'A Zuleika esconde os Ases no fundo.', mood: 'thinking' },
    { who: 'zuleika', text: 'Cala-te, boneca.', mood: 'angry' },
    { who: 'nami', text: 'Obrigada pela confirmação.', mood: 'laugh' },
  ],
  [
    { who: 'star', text: 'Vocês também ouvem música de batalha?', mood: 'thinking' },
    { who: 'zuleika', text: 'É o meu coração, miúda.', mood: 'proud' },
  ],
  [
    { who: 'zuleika', text: 'Na minha banda, quem demora assim perde a vez.', mood: 'bored' },
    { who: 'nami', text: 'Aqui há regras. Infelizmente.', mood: 'bored' },
  ],
  [
    { who: 'zuleika', text: 'Nami, sorri. Só uma vez, para a fotografia.', mood: 'smug' },
    { who: 'nami', text: 'Já sorri. Em 2019.', mood: 'bored' },
    { who: 'star', text: 'Eu tenho a foto! Queres ver?', mood: 'laugh' },
  ],
  [
    { who: 'star', text: 'Apetece-me pizza. Quem perde paga a pizza.', mood: 'flirt' },
    { who: 'zuleika', text: 'Tu pagas sempre. Já é tradição.', mood: 'smug' },
    { who: 'star', text: 'Isso é mentira! ...É verdade. Mas é mentira!', mood: 'pout' },
  ],
  [
    { who: 'nami', text: 'Vocês falam demasiado para quem vai perder.', mood: 'bored' },
    { who: 'zuleika', text: 'E tu pensas demasiado para quem vai perder também.', mood: 'laugh' },
    { who: 'nami', text: 'Toque.', mood: 'smug' },
  ],
  [
    { who: 'star', text: 'Sabem o que é bué estranho? A Zuleika nunca pisca.', mood: 'thinking' },
    { who: 'zuleika', text: 'Pisco. Só não perco tempo com isso.', mood: 'proud' },
    { who: 'nami', text: 'Eu conto. Vai em quatro piscas.', mood: 'smug' },
  ],
  [
    { who: 'zuleika', text: 'Nami, o teu casaco é bonito. É chinês?', mood: 'flirt' },
    { who: 'nami', text: 'Japonês. Como eu.', mood: 'bored' },
    { who: 'star', text: 'A minha camisa é do thrift store e ainda assim arrasa.', mood: 'proud' },
  ],
  [
    { who: 'star', text: 'Zuzu, ensina-me a fazer cara de má.', mood: 'flirt' },
    { who: 'zuleika', text: 'Nasce-se com isso, querida.', mood: 'smug' },
    { who: 'nami', text: 'Eu posso ensinar. Chama-se não sorrir.', mood: 'bored' },
  ],
  [
    { who: 'nami', text: 'A Star escolhe sempre a carta que brilha mais.', mood: 'thinking' },
    { who: 'star', text: 'É uma estratégia! Uma estratégia brilhante!', mood: 'laugh' },
    { who: 'zuleika', text: 'Literalmente brilhante. Que horror.', mood: 'laugh' },
  ],
  [
    { who: 'zuleika', text: 'Quem inventou este jogo tinha problemas.', mood: 'thinking' },
    { who: 'nami', text: 'Provavelmente um jogador. Somos todos.', mood: 'smug' },
    { who: 'star', text: 'Eu adoro problemas!', mood: 'laugh' },
  ],
  [
    { who: 'star', text: 'Se eu perder, grito. Se ganhar, grito. Aviso já.', mood: 'panic' },
    { who: 'nami', text: 'Então vamos ouvir gritos.', mood: 'bored' },
    { who: 'zuleika', text: 'Tapa-se-lhe a boca com um Ás.', mood: 'smug' },
  ],
  [
    { who: 'zuleika', text: 'Star, isto não é um concurso de simpatia.', mood: 'bored' },
    { who: 'star', text: 'Podia ser. Eu ganhava os dois.', mood: 'proud' },
  ],
  [
    { who: 'nami', text: 'Zuleika. Tu escondes cartas na manga?', mood: 'thinking' },
    { who: 'zuleika', text: 'Tenho mangas largas. É diferente.', mood: 'smug' },
    { who: 'nami', text: 'Não é.', mood: 'bored' },
  ],
  [
    { who: 'star', text: 'Hey, alguém me disse que a Nami sorri quando ganha.', mood: 'flirt' },
    { who: 'nami', text: 'Quem te disse isso mentiu.', mood: 'bored' },
    { who: 'zuleika', text: 'Fui eu. Foi para a provocar.', mood: 'laugh' },
  ],
  [
    { who: 'zuleika', text: 'Esta mesa tem pouca luz para tanta intriga.', mood: 'thinking' },
    { who: 'star', text: 'Eu trouxe o glitter. Ninguém pediu, mas trouxe.', mood: 'laugh' },
    { who: 'nami', text: 'Se isso cair nas cartas, acabas.', mood: 'angry' },
  ],
  [
    { who: 'nami', text: 'Sabes o que faz um bom jogador?', mood: 'thinking' },
    { who: 'star', text: 'Cabelo bonito?', mood: 'flirt' },
    { who: 'nami', text: 'Silêncio.', mood: 'bored' },
    { who: 'zuleika', text: 'Ela está a dizer que fales menos, miúda.', mood: 'smug' },
  ],
  [
    { who: 'star', text: 'Okay, pergunta séria: alguém aqui já perdeu de propósito?', mood: 'thinking' },
    { who: 'zuleika', text: 'Eu nunca perco. De propósito ou não.', mood: 'proud' },
    { who: 'nami', text: 'Uma vez. Para ver a cara dela.', mood: 'smug' },
  ],
  [
    { who: 'star', text: 'Nami, faz cara de quem vai perder.', mood: 'laugh' },
    { who: 'nami', text: 'Já estou a fazer. Estás a olhar.', mood: 'smug' },
    { who: 'star', text: 'Ugh. Touchingé.', mood: 'pout' },
  ],
  [
    { who: 'zuleika', text: 'Star, os teus dedos estão a tremer.', mood: 'smug' },
    { who: 'star', text: 'É emoção! É tipo cardio!', mood: 'panic' },
    { who: 'nami', text: 'É medo. Chama-se medo.', mood: 'bored' },
  ],
  [
    { who: 'nami', text: 'Se eu levar esta ronda, tu lavas os copos.', mood: 'thinking' },
    { who: 'zuleika', text: 'Eu não lavo nada. Eu mando lavar.', mood: 'proud' },
  ],
  [
    { who: 'star', text: 'Já vi que a estratégia de vocês é esperar que eu me distraia.', mood: 'thinking' },
    { who: 'nami', text: 'Está a funcionar.', mood: 'smug' },
    { who: 'star', text: 'O QUÊ?!', mood: 'shocked' },
  ],
  [
    { who: 'zuleika', text: 'Toca a andar. A mesa não é um sofá.', mood: 'bored' },
    { who: 'star', text: 'Para ti é uma passerele, admit it.', mood: 'flirt' },
  ],
  [
    { who: 'nami', text: 'Oito cartas na minha pilha. Contem as vossas.', mood: 'focus' },
    { who: 'zuleika', text: 'Prefiro contar as tuas quando forem minhas.', mood: 'smug' },
  ],
  [
    { who: 'star', text: 'Se isto acabar em guerra, eu grito. Aviso já.', mood: 'panic' },
    { who: 'zuleika', text: 'Grita. Eu ouço bem.', mood: 'laugh' },
    { who: 'nami', text: 'Todos ouvimos.', mood: 'bored' },
  ],
  [
    { who: 'zuleika', text: 'Quem é que baralhou isto? Está a favor delas.', mood: 'thinking' },
    { who: 'star', text: 'A sorte é minha amiga. Tu não.', mood: 'laugh' },
  ],
  [
    { who: 'star', text: 'Selfie da derrota de alguém, em três, dois...', mood: 'flirt' },
    { who: 'nami', text: 'Se me apanhares na foto, acabas eliminada.', mood: 'angry' },
  ],
];
