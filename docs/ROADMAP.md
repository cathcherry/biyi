# Plano de implementação (baseado na auditoria)

Status: **feito e testado** · **parcial** · **planejado**. Cada fase deixa o app funcionando.

## Fase 1 — Infraestrutura linguística · *feito e testado*
- [x] Auditoria do repositório e das fontes (`docs/AUDIT.md`)
- [x] Três currículos com proveniência: HSK 2.0 (2012), HSK 3.0 (GF0025-2021, com 汉字表 e 手写字表), “New HSK” MandarinBean (edição a confirmar)
- [x] Léxico unificado sem duplicatas: forma + leitura; homógrafos preservados; notação de tom normalizada
- [x] Classificações independentes por caractere: nível derivado do vocabulário (`w`), lista oficial de caracteres (`c`), lista oficial de escrita (`h`)
- [x] Modos HSK 2.0 / HSK 3.0 / MB / combinado / sem restrição; trocar o modo não toca no progresso (teste E2E)
- [x] Migração do progresso v1 → v2; backups antigos continuam importáveis
- [x] Comparação de currículos, modo de transição 2.0 → 3.0 e relatório de validação (`reports/data-validation.json`)
- [x] Build idempotente (teste)

## Fase 2 — Dicionários · *parcial*
- [x] Extração privada e retomável do Whitlam & Davies: checkpoints por página, arquivo de correções, relatório, número de página por verbete
- [x] Dicionário unificado (chinês, pinyin com ou sem tom, inglês; contém, prefixo, sufixo, exato) e português → chinês com pacote privado
- [ ] Dicionário chinês–inglês de ~2000 páginas: aguardando o arquivo (o upload não chegou completo)
- [ ] Fontes monolíngues (國語辭典簡編本 / 萌典, CC BY-ND): importar como fonte separada, sem modificar as definições e indicando a pronúncia de Taiwan
- [ ] Unihan (variantes, frequência, contagem de traços)
- [ ] Revisão manual dos verbetes marcados como `auto`

## Fase 3 — Conhecimento pessoal e vocabulário · *planejado*
- Itens pessoais com referência a registros canônicos (`personal_items`), estados por competência (reconhecimento escrito e auditivo, sentido, uso, produção oral, digitada e manuscrita), coleções e tags
- 快速添加 (Quick Add) global, encontros com contexto (fonte, URL, timestamp, captura), importação em lote com pré-visualização de conflitos
- Atividades de vocabulário (não só caracteres): sentido ↔ palavra, cloze, colocações, seleção lexical com erro “lexical” separado do erro de escrita

## Fase 4 — Laboratórios · *planejado*
- 词语辨析 (comparação de quase-sinônimos), 中文疑问本, gramática, banco de frases único com vários alvos, explorador de produtividade de caracteres e formação de palavras

## Fase 5 — Arquivo de escrita com fotos · *planejado*
- Captura pela câmera / upload, recorte, anotações em camada separada, regiões de uma folha inteira, linha do tempo 书写记录 por caractere, 书写对比, portfólio

## Fase 6 — Produção avançada · *planejado*
- Conteúdo HSK 6 / 3.0 avançado, estúdio de ditado ampliado, prontidão de escrita por texto, estúdio de redação com retirada gradual de apoio

## Fase 7 — Sincronização e entrega · *planejado*
- Supabase (Postgres + Auth + storage privado, RLS), fila de operações idempotentes, PWA offline, backup ZIP com mídia, repositório GitHub privado e deploy

## Bloqueios
- **GitHub:** o token desta sessão é inválido (`gh auth status` falha); não é possível criar o repositório daqui.
- **Dicionário chinês–inglês:** o arquivo não chegou completo.
- **Edição das listas MandarinBean “New HSK”:** é preciso confirmar se correspondem ao 考试大纲 de 2025 ou a outra edição.
