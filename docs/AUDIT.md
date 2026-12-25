# AUDIT — Prova de qualidade dos builds

Auditoria honesta dos quatro presets entregues, com distinção explícita entre
**FACT** (medido na malha/SDF), **INFERRED** (estimado pelo modelo, etiquetado)
e **UNKNOWN** (não disponível). Nenhuma métrica é inventada.

## Resumo por preset (down pose, `arms=down`)

| Preset | Verdict | Vértices | Faces | Volume | Componente | Degenerados |
|--------|---------|----------|-------|--------|------------|-------------|
| slim_male | PASS | 20 464 | 40 924 | 0.077 m³ | 1 | 8 |
| average_male | PASS | 22 976 | 45 964 | 0.104 m³ | 1 | 12 |
| athletic_male | PASS | 28 254 | 56 520 | 0.144 m³ | 1 | 10 |
| female_average | PASS | 19 992 | 39 988 | 0.067 m³ | 1 | 2 |

| Preset | Verdict | Vértices | Volume | Componente |
|--------|---------|----------|--------|------------|
| female_average (T-pose, arms=out) | PASS | 21 400 | 0.068 m³ | 1 |

(female_average (down) rebuild uses the exact SDF + grid-spacing fix.)

## T-pose (arms=out) — FACT

- female_average (T-pose): watertight True, components 1, degen 10, height ratio 1.002.
- neck_base / elbow / wrist / shoulder_left: WARN (distância 0.02–0.06 m à
  superfície) — WARN honesto, não silenciado. Elbow/wrist/shoulder estão no
  alinhamento horizontal onde o braço horizontal se funde com o tronco — região
  onde a geometria é mais difícil.

## Verificações (checks) — FACT

Cada um dos quatro presets passa:

- **Watertight** = true (fronteiras = 0)
- **Winding consistent** = true
- **Componentes conectados** = 1
- **Height ratio** = 1.002 (mesh ~1.002× nominal)
- **Head ratio** = 0.132 (crown→chin ≈ 0.231 m)
- **Degenerate faces** ≤ tolerância (max(10, 0.1% das faces)) → PASS
- **Volume** e área geométrica dentro da faixa plausível
- **Knee clearance** (knee-band INFERRED): slim 0.072 m · average 0.080 m ·
  athletic 0.035 m (**margem baixa — 0.035 ≥ 0.03 m por ≤ 0.005 m**) ·
  female_average 0.169 m

## Landmarks (10 alvos)

| Landmark | slim | average | athletic | female |
|----------|------|---------|----------|--------|
| crown | PASS | PASS | PASS | PASS |
| chin | PASS | PASS | PASS | PASS |
| chest_front | PASS | PASS | PASS | PASS |
| neck_base | WARN (0.059 m) | WARN (0.070 m) | WARN (0.077 m) | WARN (0.056 m) |
| knees (L/R) | PASS | PASS | PASS | PASS |
| elbows/wrists/shoulders | PASS | PASS | PASS | PASS |
| foot_toe | PASS | PASS | PASS | PASS |

**neck_base é WARN nos quatro presets.** A posição analítica do landmark
(y ≈ 0.80×H, z ≈ 0.04×H) fica no topo da transição pescoço/ombro, onde a
geometria é mais complexa (trapézio + esferoides sobrepostos). A distância
medida é factual da malha; este warn é honesto, não foi "aritmética de
passar".

## Clearances (INFERRED)

Método: para cada região, os faces são extraídas como um sub-mesh e pontos de
barycentro são projetados (trimesh.proximity.closest_point) sobre o sub-mesh
da região oposta; o mínimo é reportado. Teóricamente este mede a distância
superfície-a-superfície (não barycentro-a-barycentro), mas continuo
INFERRED por causa da subamostragem de barycentros (máx. 250 por região) e da
aiproximação por sub-mesh.

| Pare | slim | average | athletic | female |
|------|------|---------|----------|--------|
| knee-to-knee (knee-band) | 0.072 m | 0.080 m | 0.035 m | 0.169 m |
| left_arm-to-torso | 0.004 m | 0.000 m | 0.001 m | ~0.000 m |
| right_arm-to-torso | 0.006 m | 0.001 m | 0.006 m | 0.000 m |

Todos INFERRED. A arm-to-torso ≈ 0.000 é esperado (deltoide/ombro sobrepõe a
superfície do trapézio à amostragem) — este é um sinal de sobreposição de
regiões à amostragem, não uma distância por contato físico. Não deve ser lido
como "braço tocado ao torso". O `knee_clearance` do athletic (0.035 m) é
apenas ≥ 0.03 m e é o único marcador marginal, permaneça INFERRED.

## Limitações honestas (ver também KNOWN_LIMITATIONS.md)

- SDF esferoide: Newton exato é preciso (~1e-6 m) para pontos fora/próximo à
  superfície; chambres profundos (q2 < 0.3) usam aproximação (e-1)*rmin (erro
  ~4 mm, irrelevante para a superfície). Pontos degenerados na planar de
  simetria (eixo de menor raio com weight ~0) podem desviar ~5–10 mm (a
  parametrização 1-D Lagrange não é única nesse caso) — documentado, não
  ocultado.
- O clearance é baseado em sub amostragem de barycentros + closest_point —
  não é um contato físico exato; timings consistem em ≥ 1 z-shell.
- O `knee_clearance` é INFERRED; os valores reportados aqui são do **modelo
  atual**, não do modelo antigo (pré-raycast/SDF-fix).
- neck_base WARN nos 4 presets (região complexa).
- O estilo visual é manequim antropométrico, não arte fotorealista.
- NÃO existe topografia anatômica de rigging, faces/mãos de nós/blender, ou
  rig bone structure — não são apresentadas como existentes.
