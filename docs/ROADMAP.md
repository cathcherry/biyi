# Plano de implementação (baseado na auditoria)

Status: **feito e testado** · **parcial** · **planejado**. Cada fase deixa o app funcionando.

## Fase 1 — Infraestrutura linguística · *feito e testado*
- [x] Auditoria do repositório e das fontes (`docs/AUDIT.md`)
- [x] Três currículos com proveniência: HSK 2.0 (2012), HSK 3.0 (GF0025-2021, com 汉字表 e 手写字表), HSK 3.0 — vocabulário do exame (listas MandarinBean)
- [x] Léxico unificado sem duplicatas: forma + leitura; homógrafos preservados; notação de tom normalizada
- [x] Classificações independentes por caractere: nível derivado do vocabulário (`w`), lista oficial de caracteres (`c`), lista oficial de escrita (`h`)
- [x] Modos HSK 2.0 / HSK 3.0 标准 / HSK 3.0 考试 / combinado / sem restrição; trocar o modo não toca no progresso (teste E2E)
- [x] Migração do progresso v1 → v2; backups antigos continuam importáveis
- [x] Comparação de currículos, modo de transição 2.0 → 3.0 e relatório de validação (`reports/data-validation.json`)
- [x] Build idempotente (teste)

## Fase 2 — Dicionários · *parcial (avançou)*
- [x] Extração privada e retomável do Whitlam & Davies: checkpoints por página, arquivo de correções, relatório, número de página por verbete
- [x] Dicionário unificado (chinês, pinyin com ou sem tom, inglês; contém, prefixo, sufixo, exato) e português → chinês com pacote privado
- [x] Oxford Chinese Dictionary (cópia pessoal digitalizada): extração privada da parte chinês–inglês; 7841 verbetes validados contra o léxico; texto OCR marcado como não verificado
- [x] Frequência aproximada (dicionário do jieba, MIT) e rede caractere → palavras além do HSK
- [ ] Fontes monolíngues (國語辭典簡編本 / 萌典, CC BY-ND): importar como fonte separada, sem modificar as definições e indicando a pronúncia de Taiwan
- [ ] Unihan (variantes, frequência, contagem de traços)
- [ ] Revisão manual dos verbetes marcados como `auto`

## Fase 3 — Conhecimento pessoal e vocabulário · *feito e testado (1ª versão)*
- [x] Itens pessoais (`progress.items`) com referência a registros canônicos, 6 competências independentes, estados qualitativos, coleções, prioridade, encontros com fonte; 快速添加 (uma palavra / lista com pré-visualização / texto segmentado); sessões de vocabulário por trilha (adquirir, usar, escrever, misto); erro lexical separado do erro de escrita
- 快速添加 (Quick Add) global, encontros com contexto (fonte, URL, timestamp, captura), importação em lote com pré-visualização de conflitos
- Atividades de vocabulário (não só caracteres): sentido ↔ palavra, cloze, colocações, seleção lexical com erro “lexical” separado do erro de escrita

## Fase 4 — Laboratórios · *parcial*
- [x] 词语辨析 com evidências (CC-CEDICT, W&D, Oxford, contextos atestados, vizinhos), explicação própria com fonte, exemplos contrastivos com “também aceitável”, escolha contextual
- [x] 中文疑问本 com estados, ligações, captura de tela e conversão em comparação/revisões
- [x] 语法 (base editável; 7 construções iniciais marcadas como redigidas pelo app) e 例句库 unificado
- [x] Rede de palavras por caractere (frequência aproximada)
- [ ] Laboratório de formação de palavras (化/性/学…), explorador de colocações com corpus real, assistente de IA opcional

## Fase 5 — Arquivo de escrita com fotos · *feito e testado (1ª versão)*
- [x] 拍照记录 nas sessões de caracteres e de vocabulário (câmera ou galeria, girar, refazer, reencode local que remove metadados), anotações vetoriais separadas da imagem, regiões de folha inteira ligadas a caracteres, 书写记录 (linha do tempo, galeria, lista, filtros), 书写对比 (lado a lado / sobreposição / referência), 书写成长档案, backup ZIP com fotos
- [ ] Recorte por região como tentativa separada com avaliação própria; reconhecimento automático (não planejado como obrigatório)

## Fase 6 — Produção avançada · *planejado*
- Conteúdo HSK 6 / 3.0 avançado, estúdio de ditado ampliado, prontidão de escrita por texto, estúdio de redação com retirada gradual de apoio

## Fase 7 — Sincronização e entrega · *planejado*
- Supabase (Postgres + Auth + storage privado, RLS), fila de operações idempotentes, PWA offline, backup ZIP com mídia, repositório GitHub privado e deploy

## Bloqueios
- **GitHub:** o token desta sessão é inválido (`gh auth status` falha); não é possível criar o repositório daqui.
- Listas MandarinBean: confirmadas pela usuária como HSK 3.0 (vocabulário do exame); mantidas separadas do padrão 2021 porque a distribuição por nível é diferente.
