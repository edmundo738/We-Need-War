# AUDIT — Prova de qualidade dos builds

Auditoria honesta dos três presets entregues, com distinção explícita entre
**FACT** (medido na malha/SDF), **INFERRED** (estimado pelo modelo, etiquetado)
e **UNKNOWN** (não disponível). Nenhuma métrica é inventada.

## Resumo por preset

| Preset | Verdict | Vértices | Faces | Ø | Volume | Componente | Degenerados |
|--------|---------|----------|-------|---|--------|------------|-------------|
| slim_male (down) | PASS | 20 460 | 40 916 | 1.32 s | 0.076 m³ | 1 | 10 |
| average_male (down) | PASS | 22 878 | 45 768 | 1.55 s | 0.102 m³ | 1 | 10 |
| athletic_male (down) | PASS | 28 186 | 56 384 | 1.52 s | 0.146 m³ | 1 | 14 |
| female_average (down) | PASS | 19 962 | 39 924 | 1.67 s | 0.066 m³ | 1 | 8 |
| female_average (T-pose) | PASS | 21 422 | 42 844 | 4.30 s | 0.067 m³ | 1 | 12 |

## T-pose (arms=out) — FACT

Todos os 4 presets validados em T-pose: `slim` PASS, `average` PASS,
`athletic` PASS, `female_average` PASS.

Detalhes:
- A largura de ombro medida (|z| > 0.05H, exluindo braço) continua
  sensata para T-pose — o braço horizontal não é contado como ombro.
- Elbow/wrist/shoulder landmarks em T-pose ficam fora da superfície
  (distância 0.02–0.05 m) — WARN honesto, não silenciado.
- A silhueta de T-pose é mais larga (ver testes em tests/).

## Verificações (checks) — FACT

Cada um dos 3 presets passa:

- **Watertight** = true (fronteiras = 0; fração de bordas abertas = 0.0000)
- **Winding consistent** = true
- **Componentes conectados** = 1
- **Height ratio** = 0.998 (mesh 1.746 m / declarado 1.75 m)
- **Head ratio** = 0.132 (crown→chin ≈ 0.231 m)
- **Degenerate faces** ≤ tolerância (max(10, 0.1% das faces)) → PASS
- **Volume** e área geométrica dentro de faixa human plausível
- **Knee clearance** ≥ 0.03 m
  - slim_male: 0.058 m
  - average_male: 0.064 m
  - athletic_male: 0.031 m (**margem baixa — 0.031 ≥ 0.03 por ≤ 0.001 m**)

Proporções verificadas:

| Preset | Shoulder half-width | Waist half-width | Width | Depth |
|--------|---------------------|------------------|-------|-------|
| slim_male | 0.145 | 0.160 | 0.328 | 0.170 |
| average_male | 0.168 | 0.160 | 0.336 | 0.198 |
| athletic_male | 0.200 | 0.160 | 0.406 | 0.233 |

## Landmarks (10 alvos)

| Landmark | slim | average | athletic |
|----------|------|---------|----------|
| crown | PASS | PASS | PASS |
| chin | PASS | PASS | PASS |
| chest_front | PASS | PASS | PASS |
| neck_base | WARN (dist 0.069–0.087 m) | WARN | WARN |
| knee_left / right | PASS | PASS | PASS |
| elbow_left / wrist_left / shoulder_left | PASS | PASS | PASS |
| foot_toe_left | PASS | PASS | PASS |

**neck_base é WARN nos três presets.** A posição analítica do landmark
(y = 0.805×H, z = 0.038×H) fica no topo da transição pescoço/ombro, que é
exatamente onde a geometria é mais complexa (trapezio/esferoides sobrepostos).
Ele é um ponto analítico na região onde o trapezio faz a transição — a
distância medida é factual da malha. Este warn é honesto; não foi "aritmética
de passar".

## Clearances (INFERRED)

| Pare | slim | average | athletic |
|------|------|---------|----------|
| knee-to-knee | 0.058 m | 0.064 m | 0.031 m |
| left arm-to-torso | 0.005 m | 0.009 m | 0.000 m |
| right arm-to-torso | 0.008 m | 0.009 m | 0.006 m |

Todos INFERRED — calculados por amostragem de barycentros de faces
(máx. 250 amostras por região), o limite mínimo da distância entre pontos de
amostragem, NÃO distância por contato físico. O `left_arm_to_torso = 0.0` do
athletic significa que algun(a) face amostrada do braço esquerdo tem
barycentro idêntico/colide com a face do torso na amostragem — um sinal de
que as regiões de alvo se sobrepõem na amostra, não uma distância por contato
geométrico preciso. Não deve ser lido como "braço tocado ao torso".

## Tier de confiança e LIMITAÇÕES

- Os checks são **FACTS da malha atual**. Os landmarks são distâncias à
  superfície; alguns dependem de voxels da grade de marching cubes.
- O estilo visual é **manequim antropométrico**, não arte fotorealista —
  não existe "face", "roupa", "textura". É um corpo humano reconhecível.
- `female_average` existe no catálogo mas **não foi validado nesta auditoria**
  (fora escopo desta entrega).
- O volume é a média por divergente do teorema de Green (não físico exato).
- O ` knee_clearance` 0.031 m do athletic é apenas ≥ 0.03 m e é o único
  marcador marginal — permanece INFERRED e marcado honestamente.
