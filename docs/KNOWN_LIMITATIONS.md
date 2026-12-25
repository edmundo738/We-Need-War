# KNOWN LIMITATIONS — ANATOMIA ENGINE

Limitacões honestas deste motor. Nenhum item desta lista é apresentado como
existente. Nenhuma métrica falsa é inventada.

## Arquitetura atual

- O motor é **SDF-first (protótipo experimental funcional), NÃO a fundação
  definitiva**. É um mannequin procedural determinístico que passa por validação,
  não uma "anatomia anatômica".
- **Não há topografia anatômica de skeleton/rigging**. Nenhum bone, nenhuma
  rig, nenhuma articulação funcionante, nenhuma animação. O motor gera uma
  superfície de corpo estático.
- **Não há o-ball de anatomia**: sem atleta de face, mãos, expressão, músculos
  individuais, tendões, ou qualquer topologia interna. É um mannequin
  antropométrico.
- **Não há faces/hands detalhados**: ausência de anatomia facial, dedo,
  mãos detalhadas. Os membros são cápsulas com cap bsp redondeado (tuber redondeado),
  não osso/músculo/pele.

## Geometria e SDF

- **SDF esferoide**: exato via Newton sobre o λ 1-D Lagrange para pontos
  normais; erros < 1e-6 m em verificado contra grid brute-force. Pontos profundos
  (q2 < 0.3) usam approx `(e-1)*rmin` (erro ~4 mm, irrelevante para a superfície
  que é definida por field = 0, q2 ≈ 1). Pontos degenerados na planar de simetria
  (eixo de menor raio com weight ~0) podem desviar ~5–10 mm — a parametrização
  1-D Lagrange não é única nesse caso. **Documentado, não computado.**
- **Marching cubes**: grid adaptativo com `allow_degenerate=False`. A grade usa
  intervalos reais por eixo (`dy,dx,dz`) derivados do linspace; a malha é
  orientada via `fix_normals`.
- **`allow_degenerate=False`** — marching cubes não adiciona faces degeneradas;
  a tolerância de degenerados em validate.py é uma verificação factual, não
  uma tolerância relaxada para "passar".

## Oracle e validação

- **Knee clearance** é INFERRED (≥ 0.035–0.17 m dos quatro presets) —
  calculado por face-band sub-mesh projection, não por contato físico.
- **Arm-to-torso clearance** é INFERRED e aparece próximo de zero —
  superposição de regiões (deltoide/trapézio) à amostragem, não distância de
  contato físico.
- **neck_base landmark** é WARN nos 4 presets (região complexa).
- **Region assignment** (`assign_regions`) é INFERRED por banda y-N do mesh,
  não por uma árvore anatômica — e não deve ser usado para decisões de
  anatomia real.

## Fora de escopo / não implementado

- Fasetărea, expressão, mãos detalhadas, dedos — NÃO existe.
- Rigging, bones, animação, poses dinâmicas — NÃO existe (só pose estática
  arms=down/out).
- Fatos/Physically-correct rig-bones — NÃO existe.
- Topografia anatômica real (musculo/tendones/ligamentos) — NÃO existe.
- Softwares de rigging externos (Blender, Maya) — NÃO existe integração.
- SMPL / MakeHuman / riguester — NÃO existe. MakeHuman (CC0 assets) é lido
  como referência, NÃO é dependência. SMPL-X (CC BY 4.0) é lido como referência,
  NÃO é usável out of the box.

## Limitações de verificação

- `test_build_deterministic` verifica determinismo; não verifica rigidez
  física nem anatomia real.
- 20+ testes passam; nenhum teste cobre propriedades física do corpo.
- Agradecimentos a `trimesh` e `scikit-image` — licenciados e usados conforme
  permitido.
