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

export const LINES: Readonly<Record<CharacterId, Readonly<Record<Cue, readonly Line[]>>>> = {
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
