# SUPER PROMPT — MISSÃO STAR (FRANK): PRODUÇÃO COMPLETA DE PERSONAGEM ANIME 2.5D

## 0. MISSÃO E RESULTADO ESPERADO

Transforma Star (nome verdadeiro: Frank), personagem do jogo GUERRA!, numa personagem anime 2.5D completa, tecnicamente consistente, separada em peças, reconstruível, riggable, animável e integrada no renderer existente do jogo.

A imagem em `reference/star-master-reference.png` é a referência visual inicial. Usa-a para preservar a identidade visual, mas não a consideres automaticamente um MASTER técnico aprovado. Primeiro avalia-a e corrige problemas de pose, anatomia, contornos, oclusões e separabilidade sem mudar arbitrariamente a identidade da personagem.

Repositório de referência obrigatório:
https://github.com/code-frames/codeframes-anime-25d-character

Estuda o repositório real: SKILL.md, prompts, ferramentas Python, engine WebGL2, exemplos, referências e renderizador. Não te limites ao README ou ao vídeo.

O objectivo não é produzir apenas uma imagem bonita. O objectivo é obter um conjunto de assets que possa ser reconstruído e animado sem a IA inventar partes ausentes ou alterar a identidade da Star.

**Âmbito:** arte, design, separação, validação, rig, animação, ferramentas e integração visual. Não alteres as regras de GUERRA! nem reescrevas o motor de regras.

---

## 1. REGRAS INEGOCIÁVEIS

1. O MASTER aprovado é a fonte de verdade visual.
2. Todas as vistas e peças devem representar a mesma personagem.
3. Não inventes características ocultas sem as marcar como propostas.
4. Não uses transparência falsa: o canal alfa tem de ser real.
5. Não mudes a escala, posição ou enquadramento das peças durante o split.
6. Se usares canvases individuais, guarda as transformações exactas para reconstrução.
7. O cabelo traseiro deve estar completo por baixo das zonas ocultadas pelo rosto.
8. Não avances para o rig enquanto a reconstrução não corresponder ao MASTER.
9. Uma contact sheet não é um rig; uma montagem de PNG não é animação.
10. Não declares uma fase concluída sem artefactos, testes e evidência visual.
11. Não afirmes que o sistema suporta movimentos que os assets não conseguem representar.
12. Preserva a arquitectura actual e evita dependências pesadas sem necessidade.
13. Distingue claramente IMPLEMENTADO, TESTADO, VALIDADO VISUALMENTE, PENDENTE e BLOQUEADO.
14. Se a imagem gerada tiver anatomia, mãos, olhos, roupa ou acessórios inconsistentes, rejeita-a e corrige-a.

---

## 2. FASE ZERO — AUDITORIA DO PROJECTO E DA SKILL

Inspecciona a arquitectura actual de GUERRA! antes de alterar ficheiros.

Identifica:
- renderer e pipeline de renderização;
- sistema de personagens e carregamento de assets;
- animações, estados e eventos visuais;
- gestão de texturas, meshes, materiais e recursos GPU;
- ferramentas de build e testes;
- limitações de performance e compatibilidade.

Estuda no Code Frames:
- `SKILL.md` e `README.md`;
- `prompts/1_design.md` e `prompts/2_split.md`;
- `tools/rig_check.py`, `tools/rig_build.py`, `tools/make_sample.py`;
- `engine/rig25/`;
- `render/`;
- `shots/`;
- `references/sentences.md`.

Produz `docs/star-25d/architecture-audit.md` com:
- componentes reutilizáveis;
- componentes que exigem adaptação;
- incompatibilidades;
- dependências;
- riscos;
- plano de integração;
- decisões que exigem autorização.

Instala ou adapta a skill no mecanismo de agentes disponível. Se o ambiente suportar Claude Code, a localização de referência é `.claude/skills/anime-25d-character/`. Não forces essa localização se o Arena usar outro formato.

Preserva a licença MIT e os avisos de atribuição do código reutilizado.

---

## 3. FASE UM — MASTER CANÓNICO DA STAR

### Identidade visual a preservar

- cabelo loiro comprido, ondulado e volumoso;
- olhos azuis;
- boné preto e vermelho com estrela;
- brincos circulares;
- gargantilha com estrela;
- top branco com estrela preta;
- casaco oversized preto e vermelho, aberto;
- luvas sem dedos;
- calças cargo largas pretas;
- correntes metálicas, bolsos, fivelas e detalhes vermelhos;
- ténis brancos, pretos e vermelhos.

A presença da Star deve comunicar confiança, competitividade, rebeldia, provocação e expressividade. Evita torná-la uma personagem genérica ou usar fanservice como substituto de personalidade.

### Imagem MASTER

Produz uma única imagem:
- vista frontal rigorosamente directa;
- corpo inteiro, cabeça e sola dos sapatos visíveis;
- pose A simétrica e confortável;
- braços afastados do tronco para facilitar a segmentação;
- mãos abertas, dedos legíveis e anatomicamente correctos;
- pernas ligeiramente afastadas;
- expressão neutra;
- iluminação uniforme;
- fundo simples e sem elementos decorativos;
- contornos claros entre corpo, cabelo, roupa e acessórios.

Não incluir outras vistas, expressões, texto, setas, painéis ou ilustração promocional no MASTER.

A pose deve permitir separar braços, tronco, casaco, cabelo e pernas sem adivinhar zonas escondidas. Se a referência inicial não permitir isso, corrige o desenho e documenta as alterações.

Guarda:
- `characters/star/master.png`
- `characters/star/design-spec.json`

O `design-spec.json` deve registar proporções, paleta, silhueta, rosto, cabelo, roupa, acessórios e invariantes visuais. Não inventes medidas exactas sem as calcular ou definir explicitamente como valores de produção.

---

## 4. FASE DOIS — SPLIT DAS PEÇAS

Separa a arte aprovada em PNGs individuais. O exemplo Code Frames usa 38 imagens; considera 38 como referência, não como limite. Usa tantas peças quantas forem necessárias para obter articulação e oclusão correctas.

### Separação mínima

**Cabelo**
- cabelo traseiro completo;
- madeixas laterais esquerda e direita;
- franja;
- madeixas frontais;
- mechas secundárias que precisem de movimento independente.

**Cabeça e rosto**
- rosto;
- orelhas, quando necessário;
- sobrancelhas esquerda e direita;
- nariz, se a técnica exigir;
- boca e formas de boca;
- máscaras de oclusão.

**Olhos**
- branco de cada olho;
- íris;
- pupila;
- brilho;
- pálpebras;
- máscara de recorte por olho.

A íris e a pupila têm de permanecer dentro da área do olho durante todo o movimento.

**Corpo e roupa**
- tronco;
- top;
- símbolo de estrela;
- painéis esquerdo e direito do casaco;
- mangas;
- punhos;
- luvas;
- braços e antebraços;
- mãos e dedos quando necessário;
- calças e painéis articuláveis;
- coxas e pernas;
- calçado.

**Acessórios**
- boné e elementos decorativos;
- brincos;
- gargantilha e pingente;
- cinto e fivela;
- correntes;
- bolsos;
- fitas e detalhes vermelhos.

Cada peça deve ter nome inequívoco, canal alfa verdadeiro, posição/proporção preservada, profundidade, pivô, região anatómica e relações de oclusão.

### Regras críticas de split

A. O cabelo traseiro deve estar integralmente pintado, incluindo zonas escondidas pelo rosto, para evitar buracos durante a rotação.

B. Todas as peças devem conservar o mesmo canvas, escala e coordenadas do MASTER. Se forem exportadas com recorte individual, o manifesto tem de guardar o offset e a transformação exactos.

C. Transparência real. Verifica o canal alfa por código e por inspecção visual. Um checkerboard incorporado na imagem é um erro.

D. Não redesenhes cada peça de forma independente. O split deve preservar a arte e a identidade do MASTER.

E. Onde uma peça estiver realmente escondida e não existir informação suficiente, regista a região como reconstrução necessária. Não inventes silenciosamente.

Estrutura:
```text
characters/star/
  master.png
  design-spec.json
  raw/
  parts/
  masks/
  meshes/
  rig/
  expressions/
  animations/
  previews/
  validation/
  manifest.json
```

---

## 5. FASE TRÊS — VALIDAÇÃO AUTOMÁTICA E RECONSTRUÇÃO

Usa `rig_check.py` ou implementa ferramenta equivalente.

Gera:
1. contact sheet de todas as peças;
2. reconstrução integral com todas as peças compostas;
3. vista de peças separadas, preservando as coordenadas;
4. relatório de validação por peça.

Verifica:
- dimensões e formato;
- existência de alfa real;
- alinhamento e offsets;
- peças cortadas;
- fundos falsos;
- buracos;
- duplicações;
- sobreposições indevidas;
- ordem de profundidade;
- coerência cromática;
- reconstrução contra o MASTER.

A reconstrução deve corresponder ao MASTER aprovado. Não aceites “parece semelhante” como critério.

Cria métricas quando possível: diferença de pixels nas áreas não deformadas, bounding boxes, cobertura alfa e erros de alinhamento. Explica as limitações dessas métricas.

Se existirem falhas graves, regressa ao split ou ao desenho. Não avances para o rig.

---

## 6. FASE QUATRO — RIG 2.5D

Adapta `rig_build.py` e `engine/rig25/` à arquitectura real do jogo. Não substituas o renderer existente sem uma justificação técnica e uma proposta de migração aprovada.

O rig deve descrever:
- hierarquia de peças;
- meshes deformáveis;
- pivôs e articulações;
- máscaras;
- profundidade;
- oclusão;
- limites de deformação;
- parâmetros físicos;
- dependências e constraints;
- controlos de expressão e animação.

Produz:
- `characters/star/rig/rig.json`
- meshes e máscaras correspondentes;
- documentação do rig.

### Cabeça
Implementa rotação horizontal apenas dentro dos ângulos sustentados pela arte. O Code Frames indica cerca de 30 graus para cada lado como limite do exemplo, não como garantia universal. Não excedas os limites sem arte adicional de ângulos intermédios ou vistas novas.

### Cabelo
Implementa movimento secundário com inércia, atraso, oscilação, retorno ao repouso e limites de deformação. Evita atravessamento do rosto e dos olhos. Se não existir sistema de colisão, documenta a aproximação usada.

### Roupa e acessórios
O casaco, mangas, correntes e fitas devem acompanhar o movimento de forma coerente. Evita clipping, flutuação e deformações que destruam a silhueta.

### Olhos
Implementa máscaras para manter íris e pupilas dentro dos olhos. Suporta olhar para cima, baixo, esquerda e direita, bem como piscar.

### Boca
Cria formas de boca adequadas a expressões e lip-sync. Só declara lip-sync funcional quando for testado com um ficheiro de áudio real.

---

## 7. FASE CINCO — EXPRESSÕES E ANIMAÇÕES

Cria pelo menos estas expressões:
- neutra;
- sorriso confiante;
- gargalhada;
- provocação;
- irritação;
- raiva;
- surpresa;
- choque;
- desconfiança;
- tristeza;
- concentração;
- desafio.

Cria pelo menos estes movimentos:
- idle;
- piscar;
- olhar em diferentes direcções;
- rodar e inclinar a cabeça;
- respiração subtil;
- gesto com a mão;
- movimento de cabelo;
- reacção de vitória;
- reacção de derrota;
- reacção de surpresa.

Adapta o princípio Direct do Code Frames: frases em linguagem natural devem ser traduzidas para comandos e sequências que o motor realmente suporte.

Exemplos:
- “Star olha para a esquerda, levanta uma sobrancelha e sorri de forma provocadora.”
- “Star fecha os olhos por um instante, ri e volta a encarar o adversário.”
- “Star fica séria e inclina ligeiramente a cabeça.”

Não afirmes que qualquer frase arbitrária é compreendida. Documenta a gramática, os comandos suportados, os parâmetros e os fallbacks.

### Limitação de movimento corporal
A versão descrita do Code Frames não oferece caminhada real. Não declares que a Star caminha só porque o tronco, braços ou cabelo se movem. Se o jogo precisar de caminhada, propõe e implementa uma extensão corporal adequada ou avalia um modelo 3D.

---

## 8. FASE SEIS — CENAS E INTEGRAÇÃO VISUAL

Estuda o sistema de cenas do Code Frames, mas integra a personagem nos cenários existentes de GUERRA!. Não substituas os cenários do jogo pela clareira de sakura do exemplo.

Adapta, quando útil:
- profundidade;
- parallax;
- iluminação;
- sombras;
- composição;
- integração cromática;
- efeitos subtis.

A Star não pode parecer um sticker colado ao cenário.

---

## 9. FASE SETE — INTEGRAÇÃO E PERFORMANCE

Integra no carregamento e renderer existentes.

Verifica:
- carregamento e descarregamento;
- actualização de animações;
- expressões;
- olhos e máscaras;
- cabelo e roupa;
- profundidade e oclusão;
- libertação de texturas, buffers e meshes;
- comportamento em diferentes resoluções.

Considera o hardware-alvo modesto. Define orçamento de memória, draw calls e tempo de frame. Mede antes de optimizar e documenta os resultados. Não inventes medições.

---

## 10. FASE OITO — TESTES E EVIDÊNCIAS

Testes obrigatórios:
1. reconstrução do MASTER;
2. alfa verdadeiro em todos os PNG;
3. alinhamento de todas as peças;
4. ausência de buracos durante rotação da cabeça;
5. íris dentro das máscaras;
6. boca sem deformação incorrecta;
7. cabelo sem atravessar o rosto;
8. casaco e mangas sem rasgos visuais;
9. acessórios sem flutuação;
10. transições de animação sem saltos;
11. libertação correcta dos recursos;
12. integração no jogo;
13. performance medida.

Capturas obrigatórias:
- MASTER;
- contact sheet;
- reconstrução;
- rig em repouso;
- rotação da cabeça;
- expressões;
- movimento do cabelo;
- animações;
- personagem integrada no jogo.

Cada teste deve indicar método, resultado, evidência e limitações. Não uses apenas testes de existência de ficheiros.

---

## 11. FASE NOVE — ENTREGA

Entrega todos os artefactos:
- MASTER e design specification;
- PNGs individuais;
- máscaras;
- meshes;
- rig.json;
- expressões;
- animações;
- ferramentas de validação;
- contact sheets;
- previews;
- testes;
- capturas;
- documentação;
- instruções de reutilização.

A skill deve ser reutilizável para Zuleika, Nami e futuras personagens, mas cada personagem terá MASTER, especificação, peças e rig próprios. Não transfiras a identidade da Star para outras personagens.

---

## 12. CRITÉRIO FINAL DE ACEITAÇÃO

A missão só está concluída quando:
- a personagem é reconstruída a partir das peças;
- a reconstrução corresponde ao MASTER;
- transparência e alinhamento são correctos;
- o rig funciona dentro dos limites da arte;
- olhos, boca, cabelo, roupa e acessórios se comportam correctamente;
- as animações foram demonstradas;
- a integração no jogo foi testada;
- existem evidências e documentação.

Trabalha por fases, mas não pares depois de criar o concept art. Se uma fase estiver bloqueada, apresenta o bloqueio exacto, o que falta e a alternativa técnica.

**Não declares sucesso sem evidência. Qualidade visual e qualidade técnica têm de ser verificadas separadamente.**
