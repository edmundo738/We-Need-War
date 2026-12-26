import { useEffect, useMemo, useRef, useState } from 'react';
import { buildDeck, shuffle, isPair, Arsenal, rankStrength, evaluateCombination, compareCombinations, leaders } from './game/engine';
import { HOUSES, HOUSE_ORDER } from './game/houses';
import { CAST } from './game/cast';
import { createStage, type StageHandle } from './game/stage';
import { Director } from './game/director';
import type { Card, HouseId } from './game/types';

type Phase = 'menu' | 'pairs' | 'war' | 'over';

interface LogEntry { t: string; }

export default function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const stageHandle = useRef<StageHandle | null>(null);
  const directorRef = useRef(new Director());
  const [mode, setMode] = useState<'webgpu' | 'webgl' | '...'>('...');
  const [phase, setPhase] = useState<Phase>('menu');
  const [deck, setDeck] = useState<Card[]>([]);
  const [faceUp, setFaceUp] = useState<Set<string>>(new Set());
  const [conquered, setConquered] = useState<Set<string>>(new Set());
  const [firstPick, setFirstPick] = useState<Card | null>(null);
  const [combo, setCombo] = useState(0);
  const [playerArsenal, setPlayerArsenal] = useState<Card[]>([]);
  const [botArsenals, setBotArsenals] = useState<Record<HouseId, Card[]>>({ escarlate: [], dourada: [], selvagem: [], veu: [] });
  const [round, setRound] = useState(0);
  const [pot, setPot] = useState<Card[]>([]);
  const [lastResult, setLastResult] = useState<string>('Escolhe uma Casa para começar.');
  const [logs, setLogs] = useState<string[]>([]);
  const [warInfo, setWarInfo] = useState<string>('');
  const [tribute, setTribute] = useState<string>('');

  const pushLog = (t: string) => setLogs((l) => [t, ...l].slice(0, 40));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!stageRef.current) return;
      const handle = await createStage(stageRef.current);
      if (cancelled) { handle.dispose(); return; }
      stageHandle.current = handle;
      directorRef.current.attach(handle);
      setMode(handle.mode);
      pushLog(`Palco pronto (${handle.mode.toUpperCase()}) — cel/toon shading anime ativo.`);
    })();
    return () => { cancelled = true; stageHandle.current?.dispose(); };
  }, []);

  useEffect(() => {
    const off = directorRef.current.onJuice((e) => pushLog(`✦ ${e.text}`));
    return off;
  }, []);

  const startPairs = () => {
    const full = shuffle(buildDeck());
    // demo: 24 cartas (6 por Casa) para ritmo rápido; motor completo continua 52
    const subset = full.slice(0, 24);
    setDeck(subset);
    setFaceUp(new Set());
    setConquered(new Set());
    setFirstPick(null);
    setCombo(0);
    setPhase('pairs');
    setLastResult('Fase I — Memória e Conquista: encontra pares da mesma Casa.');
    pushLog('Fase I iniciada — 24 cartas viradas para baixo.');
  };

  const pickCard = (card: Card) => {
    if (conquered.has(card.id)) return;
    if (phase !== 'pairs') return;
    const nextUp = new Set(faceUp);
    nextUp.add(card.id);
    setFaceUp(nextUp);

    if (!firstPick) {
      setFirstPick(card);
      return;
    }
    // segunda carta
    if (firstPick.id === card.id) { setFirstPick(null); return; }
    if (isPair(firstPick, card)) {
      const nextConq = new Set(conquered);
      nextConq.add(firstPick.id);
      nextConq.add(card.id);
      setConquered(nextConq);
      const nc = combo + 1;
      setCombo(nc);
      directorRef.current.emit({ kind: 'pair', house: card.house, combo: nc, text: `Par ${HOUSES[card.house].name}! ${firstPick.character} + ${card.character} → arsenal (x${nc})` });
      setLastResult(`Par conquistado: ${HOUSES[card.house].name}. Jogas outra vez.`);
      setFirstPick(null);
      if (nextConq.size >= deck.length) {
        // vai para guerra com o que conquistou
        const mine = deck.filter((c) => nextConq.has(c.id));
        setPlayerArsenal(mine);
        startWar(mine);
      }
    } else {
      setCombo(0);
      directorRef.current.emit({ kind: 'fail', text: `Falha: ${HOUSES[firstPick.house].name} ≠ ${HOUSES[card.house].name}. Cartas ficam visíveis.` });
      setLastResult('Falha — turno passa. As cartas reveladas ficam visíveis.');
      setFirstPick(null);
    }
  };

  const startWar = (mine: Card[]) => {
    const rest = shuffle(buildDeck().filter((c) => !mine.find((m) => m.id === c.id)));
    const bots: Record<HouseId, Card[]> = { escarlate: [], dourada: [], selvagem: [], veu: [] };
    // distribui resto pelos 3 bots + completa jogador até 13 se preciso (demo)
    let idx = 0;
    const botHouses: HouseId[] = ['escarlate', 'dourada', 'selvagem'];
    botHouses.forEach((h) => {
      bots[h] = rest.slice(idx, idx + 10);
      idx += 10;
    });
    // jogador mantém o que conquistou; se <6, completa
    let my = [...mine];
    while (my.length < 8 && idx < rest.length) { my.push(rest[idx++]); }
    setPlayerArsenal(my);
    setBotArsenals(bots);
    setRound(0);
    setPot([]);
    setPhase('war');
    setWarInfo('');
    setTribute('');
    setLastResult('Fase II — Guerra e Sobrevivência. Joga a carta mais antiga do arsenal.');
    pushLog(`Fase II: teu arsenal ${my.length} cartas. Bots: ${botHouses.map((h) => `${HOUSES[h].name} ${bots[h].length}`).join(' · ')}`);
  };

  const playRound = () => {
    if (playerArsenal.length === 0) { setLastResult('Arsenal vazio — fim de jogo.'); setPhase('over'); return; }
    const myCard = playerArsenal[0];
    const newMine = playerArsenal.slice(1);
    const botHouses: HouseId[] = ['escarlate', 'dourada', 'selvagem'];
    const plays: { who: string; card: Card }[] = [{ who: 'Você', card: myCard }];
    const newBots = { ...botArsenals };
    botHouses.forEach((h) => {
      const arr = newBots[h];
      if (arr.length > 0) {
        plays.push({ who: HOUSES[h].name, card: arr[0] });
        newBots[h] = arr.slice(1);
      }
    });
    const all = [...pot, ...plays.map((p) => p.card)];
    const best = leaders(plays, (a, b) => rankStrength(a.card.rank) - rankStrength(b.card.rank));
    const r = round + 1;
    setRound(r);

    if (best.length === 1) {
      const winner = best[0].who;
      directorRef.current.emit({ kind: 'win', text: `Ronda ${r}: ${winner} vence com ${best[0].card.character} (${best[0].card.rank}).` });
      setLastResult(`${winner} vence a ronda com ${best[0].card.rank} ${HOUSES[best[0].card.house].name}. Prémio: ${all.length} cartas.`);
      // entrega prémio (demo: vai para o jogador se vencer, senão para o bot vencedor)
      if (winner === 'Você') setPlayerArsenal([...newMine, ...all]);
      else {
        const wh = botHouses.find((h) => HOUSES[h].name === winner);
        if (wh) newBots[wh] = [...newBots[wh], ...all];
      }
      setPot([]);
      setBotArsenals(newBots);
      if (winner !== 'Você') setPlayerArsenal(newMine);
      setWarInfo('');
    } else {
      // GUERRA: ritual escondida + visível entre empatados
      directorRef.current.emit({ kind: 'war', text: `GUERRA! Empate em ${best[0].card.rank} entre ${best.map((b) => b.who).join(' vs ')}.` });
      // ritual simplificado: cada empatado usa próxima carta como visível + seguinte como escondida
      const contenders = best.map((b) => b.who);
      const ritualPlays: { who: string; visible: Card; hidden: Card | null }[] = [];
      // jogador
      if (contenders.includes('Você')) {
        const vis = newMine[0];
        const hid = newMine[1] ?? null;
        if (vis) ritualPlays.push({ who: 'Você', visible: vis, hidden: hid });
      }
      botHouses.forEach((h) => {
        if (contenders.includes(HOUSES[h].name)) {
          const arr = newBots[h];
          const vis = arr[0];
          const hid = arr[1] ?? null;
          if (vis) ritualPlays.push({ who: HOUSES[h].name, visible: vis, hidden: hid });
        }
      });
      const combos = ritualPlays.map((p) => ({ who: p.who, combo: evaluateCombination(p.visible, p.hidden) }));
      const winners = leaders(combos, (a, b) => compareCombinations(a.combo, b.combo));
      const w = winners[0];
      const hasResonance = w.combo.familyBonus > 0;
      directorRef.current.emit({
        kind: hasResonance ? 'resonance' : 'win',
        house: w.combo.visible.house,
        text: `Ritual: ${w.who} vence com ${w.combo.visible.character} (${w.combo.visible.rank})${hasResonance ? ' + Ressonância de Desejo +8!' : ''} [${w.combo.points} pts]`,
      });
      setWarInfo(`GUERRA resolvida: ${w.who} vence o ritual. ${hasResonance ? 'Ressonância de Desejo +8 aplicada (mesma Casa).' : 'Sem ressonância.'} Ás/7 acima de somas.`);
      setLastResult(`Guerra: ${w.who} leva o prémio (${all.length + ritualPlays.length * 2} cartas).`);
      // aplica consumo do ritual e entrega prémio
      let finalMine = [...newMine];
      const consumed = new Set<string>();
      ritualPlays.forEach((p) => { consumed.add(p.visible.id); if (p.hidden) consumed.add(p.hidden.id); });
      finalMine = finalMine.filter((c) => !consumed.has(c.id));
      botHouses.forEach((h) => { newBots[h] = newBots[h].filter((c) => !consumed.has(c.id)); });
      const prize = [...all, ...ritualPlays.flatMap((p) => [p.visible, ...(p.hidden ? [p.hidden] : [])])];
      if (w.who === 'Você') finalMine = [...finalMine, ...prize];
      else {
        const wh = botHouses.find((h) => HOUSES[h].name === w.who);
        if (wh) newBots[wh] = [...newBots[wh], ...prize];
      }
      setPlayerArsenal(finalMine);
      setBotArsenals(newBots);
      setPot([]);
      // tributo: vencedor pode exigir 2 cartas (demo: automático do topo do perdedor principal)
      setTribute(`Tributo disponível: vencedor pode exigir 2 cartas de quem guerreou (1x por guerra).`);
    }
  };

  const demandTribute = (choice: 'top' | 'bottom' | 'waive') => {
    if (choice === 'waive') { setTribute('Tributo dispensado.'); pushLog('Tributo dispensado pelo vencedor.'); return; }
    // demo: tira 2 do bot com mais cartas
    const botHouses: HouseId[] = ['escarlate', 'dourada', 'selvagem'];
    const richest = botHouses.sort((a, b) => botArsenals[b].length - botArsenals[a].length)[0];
    const arr = [...botArsenals[richest]];
    const taken: Card[] = [];
    if (choice === 'top') { taken.push(...arr.splice(-2)); } else { taken.push(...arr.splice(0, 2)); }
    setBotArsenals({ ...botArsenals, [richest]: arr });
    setPlayerArsenal([...playerArsenal, ...taken]);
    directorRef.current.emit({ kind: 'tribute', text: `Tributo: 2 cartas (${choice}) de ${HOUSES[richest].name} → você.` });
    setTribute(`Tributo aplicado: 2 cartas de ${HOUSES[richest].name} para você.`);
  };

  const housesGrid = useMemo(() => HOUSE_ORDER.map((id) => HOUSES[id]), []);

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">DESIRE <span>WAR</span></div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="badge">18+ · FANTASIA ADULTA SOFISTICADA</span>
          <span className="badge" style={{ background: '#3a2a4a' }}>{mode === '...' ? 'A carregar palco…' : `Render: ${mode.toUpperCase()} · Toon`}</span>
        </div>
      </header>

      <div className="layout">
        <div className="stage-wrap" ref={stageRef}>
          <div className="stage-tag">Palco anime cel-shaded · WebGPU/Three.js · 4 Casas à mesa</div>
        </div>

        <aside className="panel">
          {phase === 'menu' && (
            <>
              <div className="phase">We Need War · GUERRA! reinventada</div>
              <h1>DESIRE WAR</h1>
              <p>Memória, pares por Casa, arsenal secreto, guerra ritual, Ressonância de Desejo +8 e tributo. Hierarquia sagrada: <b>Ás &gt; 7 &gt; Rei &gt; Dama &gt; Valete &gt; 10 &gt; 9 &gt; 8 &gt; 6 &gt; 5 &gt; 4 &gt; 3 &gt; 2</b>.</p>
              <div className="houses">
                {housesGrid.map((h) => (
                  <div key={h.id} className="house-card" style={{ borderColor: h.colors.primary }}>
                    <h3 style={{ color: h.colors.primary }}>{h.name}</h3>
                    <p>{h.philosophy}</p>
                    <p style={{ opacity: 0.7 }}>{h.combat}</p>
                  </div>
                ))}
              </div>
              <h3>Elenco em destaque</h3>
              <ul>
                {CAST.map((c) => (
                  <li key={c.id}><b>{c.name}</b> — {c.title} · {HOUSES[c.house].name} · {c.rank} · {c.rarity} · “{c.quote}”</li>
                ))}
              </ul>
              <button className="btn" onClick={startPairs}>▶ Jogar — Fase I: Memória e Conquista</button>
              <p style={{ fontSize: 12, opacity: 0.7 }}>Referência de estrutura/game feel: branch `f79268e0`. Core C++ em `cpp/` espelha este motor.</p>
            </>
          )}

          {phase === 'pairs' && (
            <>
              <div className="phase">Fase I — Memória e Conquista</div>
              <h1>Encontra pares da mesma Casa</h1>
              <div className="hud">
                <span className="chip">Conquistadas <b>{conquered.size}/{deck.length}</b></span>
                <span className="chip">Combo <b>x{combo}</b></span>
                <span className="chip">Primeira <b>{firstPick ? `${firstPick.character} · ${HOUSES[firstPick.house].name}` : '—'}</b></span>
              </div>
              <p>{lastResult}</p>
              <div className="grid">
                {deck.map((c) => {
                  const isConq = conquered.has(c.id);
                  const isUp = faceUp.has(c.id);
                  return (
                    <button key={c.id} className={`cardbtn ${isUp ? 'faceup' : ''} ${isConq ? 'conquered' : ''}`} onClick={() => pickCard(c)} disabled={isConq}>
                      {isUp ? (
                        <>
                          <span className="house" style={{ color: HOUSES[c.house].colors.primary }}>{HOUSES[c.house].name}</span>
                          <span style={{ fontSize: 20 }}>{c.rank}</span>
                          <span className="char">{c.character}</span>
                          <span className="rar">{c.rarity}</span>
                        </>
                      ) : (
                        <span>?</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button className="btn secondary" onClick={() => startWar(deck.filter((c) => conquered.has(c.id)))}>Saltar para Fase II com o arsenal atual</button>
            </>
          )}

          {phase === 'war' && (
            <>
              <div className="phase">Fase II — Guerra e Sobrevivência · Ronda {round}</div>
              <h1>Arena da Guerra</h1>
              <div className="hud">
                <span className="chip">Teu arsenal <b>{playerArsenal.length}</b></span>
                {HOUSE_ORDER.filter((h) => h !== 'veu').map((h) => (
                  <span key={h} className="chip">{HOUSES[h].name} <b>{botArsenals[h].length}</b></span>
                ))}
              </div>
              <p>{lastResult}</p>
              {warInfo && <p style={{ color: '#e8b85c' }}>{warInfo}</p>}
              {tribute && <p style={{ color: '#ff7a95' }}>{tribute}</p>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
                <button className="btn" onClick={playRound}>Jogar carta mais antiga</button>
                <button className="btn gold" onClick={() => demandTribute('top')}>Tributo: 2 do topo</button>
                <button className="btn secondary" onClick={() => demandTribute('bottom')}>Tributo: 2 do fundo</button>
                <button className="btn secondary" onClick={() => demandTribute('waive')}>Dispensar tributo</button>
              </div>
              <h3>Teu arsenal (ordem: fundo → topo)</h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {playerArsenal.slice(0, 12).map((c, i) => (
                  <span key={c.id} className="chip" style={{ borderColor: HOUSES[c.house].colors.primary }}>
                    {i === 0 ? '▶ ' : ''}{c.rank} · {c.character} · {HOUSES[c.house].name}
                  </span>
                ))}
                {playerArsenal.length > 12 && <span className="chip">+{playerArsenal.length - 12} mais</span>}
              </div>
            </>
          )}

          {phase === 'over' && (
            <>
              <div className="phase">Fim</div>
              <h1>Partida terminada</h1>
              <p>{lastResult}</p>
              <button className="btn" onClick={() => setPhase('menu')}>Voltar ao menu</button>
            </>
          )}

          <h3 style={{ marginTop: 18 }}>Registo da mesa</h3>
          <div className="log">
            {logs.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        </aside>
      </div>
    </div>
  );
}
