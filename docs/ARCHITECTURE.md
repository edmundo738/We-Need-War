# Arquitetura — ANATOMIA ENGINE

Motor procedural, determinístico, CPU-first e memory-bounded que gera
humanos anatomicamente coerentes a partir de presets de biotipo.

## Pipeline (um único caminho de construção)

```
preset (anatomy.py)
  → segmentos anatomicamente segmentados (antropometria)
  → primitivas SDF (an.py `add(...)`)
  → campo de SDF composto (sdf.py `build_field`, soft-union polinomial)
  → grade de MC + marching cubes (pipeline.py)
  → malha trimesh única, orientada, sem degenerados residuais
  → estágios de validação (validate.py) → relatório JSON
```

Cada etapa é uma transação atómica: uma chamada `pipeline.build()` produz
uma malha única do zero. Não há pós-processamento manual.

## Módulos

| Módulo | Papel |
|--------|-------|
| `anatomy.py` | Catálogo de presets (`slim_male`, `average_male`, `athletic_male`, `female_average`), perfil antropométrico (espinha, torso, cabeça, membros), landmarks (crown, chin, chest, neck, knees, elbows, wrists, shoulder, feet). |
| `sdf.py` | Primitivas SDF: esferoide (Newton exata no λ 1-D Lagrange — pole-safe, verificada contra busca bruta; pontos profundos usam approx `(e-1)*rmin`), cápsula tapered, caixa arredondada, esfera; e `build_field` (soma/soft-min ponderado). |
| `pipeline.py` | `HumanModel`, `segment_to_primitive`, `build()` — discretiza a malha via marching cubes (grid adaptativo, `allow_degenerate=False`). **Corrigido nesta rodada:** marching_cubes agora recebe os intervalos reais por eixo (`dy,dx,dz`) derivados do `linspace`, e não o `spacing` nominal — antes, os vértices eram sistematicamente deslocados. |
| `mesh_stats.py` | Auditoria geométrica, FACT: watertight, winding, degenerate faces, volume divergente, área, bbox, componente conectado. |
| `validate.py` | Núcleo da validação: proporções (head ratio, shoulder, waist, height), landmarks 10/10, clearances (knee-to-knee, arm-to-torso), verdict PASS/WARN/FAIL. |
| `oracle.py` | `Oracle` — interface máquina: queries que retornam FACT (direto da malha) ou INFERRED (baseado no modelo), ou UNKNOWN com motivo. Nenhum número inventado. **Corrigido nesta rodada:** `raycast` atribui face por raio (não por argmin global); `clearance` mede distância superfície-a-superfície por projeção em sub-mesh regional (não barycentro pairwise); `knee_clearance` restringe a bandas de joelho (±0.04H em 0.272H, split L/R por signo do centro dos faces). |
| `preview.py` | Renders multi-ângulo (front/back/left/right/three-quarter) em PNG offline. |
| `export.py` | Export OBJ/STL/GLB com verificação de match. |
| `compare.py` | Comparação de relatórios antes/depois de regressões. |
| `cli.py` | Interface CLI JSON-first: `presets`, `build`, `oracle`, `preview`, `validate`, `compare`. |

## Pose

O motor suporta dois modos de braços: `down` (posição estática em pé, padrão)
e `out` (T-pose, braços esticados horizontalmente ao nível dos ombros). A pose
é parametrizada em `Preset.arms` e controla:
- geometria dos braços (upper arm/forearm/hand/elbow/deltoid y/x),
- landmarks de elbow/wrist/hand em altura,
- bounding box lateral (body_bbox),
- classificação de regiões de braço/mão (assign_regions),
- CLI: `--arms down|out`.

## Decisões arquiteturais

- **Um único pipeline de construção** — sem alternativas paralelas.
- **SDF smooth-union** — garante superfície contínua, sem costuras entre partes.
- **Determinismo** — o mesmo preset produz vértices idênticos; teste
  `test_build_deterministic`.
- **Validação como parte do build** — `python -m anatomia_engine build`
  sempre inclui o relatório de validação, não apenas a malha.
- **CPU-first, ~3 GB RAM** — graa agradável, sem GPU/Blender.
- **SDF-first NÃO é a arquitetura definitiva** — este motor é um protótipo
  experimental funcional (não a fundação de longo prazo). A direção
  recomendada (registrada, não migrada) é **topology-first + paramétrico +
  local SDF**: malha anatômica base (low-poly, anatomia funcional), deformação
  paramétrica por biotipo, e SDF apenas para fusão local. Ver
  `docs/KNOWN_LIMITATIONS.md` e `report.md`. A migração **não** foi
  executada nesta rodada — não se assume `ProceduralHumanGenerator` nem se
  afirma que topology-first existe.

## Fixtures de dados

Nenhum dado externo. Todo o "conhecimento" antropométrico está em
`anatomy.py` (constantes e presets). Não há downloads nem downloads de fontes.
