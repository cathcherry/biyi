# Auditoria do repositório e dos novos materiais (dez/2026)

Feita antes de modificar o projeto, a partir do código e dos arquivos reais — não dos números do relatório anterior.

## 1. Estado encontrado do código

| Área | Implementação real | Avaliação |
|---|---|---|
| Stack | Vite 5 + React 18 + TypeScript (strict), sem backend | Mantida |
| Dados linguísticos | `scripts/build-data.mjs` gera JSON estático em `public/data` + 1 arquivo de traços por caractere em `public/strokes` | Mantido e estendido |
| Identidade de palavras | `words.json` era um array; caracteres apontavam para palavras **por índice** | Substituído por `id` estável `forma|pinyin-normalizado` (índices continuam válidos dentro de um build) |
| Níveis | um único campo `lv` = nível HSK 2.0 | Agora `cm`/`m` por currículo; `lv` passou a ser uma visão recalculada em tempo de execução |
| Progresso | documento único no IndexedDB, chaveado **por caractere** (`progress.chars['清']`) | Chave natural estável (o próprio caractere Unicode) — preservada; não precisou ser renomeada |
| Esquema do progresso | `v: 1`, sem migrações | `v: 2` + `normalise()` migra backups v1 sem tocar nos registros |
| Agendamento | SM-2 adaptado (`src/pedagogy/srs.ts`), 8 testes | Mantido sem mudanças nesta etapa |
| Backup | JSON `{app, exported, progress}` | Compatível; v1 continua importável |
| Testes | 8 (SRS) | 18 (SRS + currículos, deduplicação, migração, idempotência) |

### Números do relatório anterior, verificados

- **1685 caracteres únicos no HSK 1–5 (2.0)**: confirmado.
- **2663 com HSK 6**: confirmado.
- **4996 palavras**: confirmado, mas eram 5001 linhas de origem, com 5 linhas repetidas entre níveis. A relação entre linhas, entradas e níveis está documentada no relatório de validação.
- **629 famílias fonéticas**: confirmado para o conjunto antigo. Com os caracteres do HSK 3.0, são 718.
- **700 frases e 24 textos**: confirmado.

## 2. Materiais recebidos

| Arquivo | Conteúdo real | Resultado da verificação |
|---|---|---|
| HSK-1…6-Vocabulary.pdf (MandarinBean) | HSK 2.0: 150/150/300/600/1300/2500 linhas, nº, palavra, pinyin, inglês | **Idêntico** às listas 2012 já usadas (diferenças só de notação: `得（助动词）`, `因为……所以……` agrupados em 1 linha) |
| New-HSK-Vocabulary-Level-1…6, 7-9.pdf (MandarinBean) | “New HSK”: **300/200/500/1000/1600/1800/5600** = 11 000 palavras, com classe gramatical | **Não coincide** com o padrão oficial GF0025-2021 (500/772/973/1000/1071/1140/5636). Só 487 das 1800 palavras do “L6” estão no nível 6 de 2021. A edição não é declarada nos PDFs — mantida como currículo separado (`hsk3x`) |
| Dicionário Whitlam & Davies (236 p.) | Elsevier, ISBN 978-85-352-4315-4, © “todos os direitos reservados”; PDF com camada de texto (InDesign → Distiller), 2 colunas, SimSun para 汉字, terceiro tom grafado com breve (ă) | Extraído **localmente e de forma privada** (ver §4) |
| Arquivo grande (~230 MB, em upload no momento da auditoria) | Provavelmente o dicionário chinês–inglês de ~2000 páginas | **Não chegou completo** a este ambiente; não foi processado |

Fonte adicional usada para o HSK 3.0 oficial: `elkmovie/hsk30` (OCR da Pleco do PDF oficial do MOE, licença MIT). Inclui o vocabulário (11 092 linhas), o 汉字表 (3000 caracteres) e o **手写字表 (1200 caracteres de escrita obrigatória: 300 elementar, 400 intermediário, 500 avançado)**. O próprio projeto avisa que o OCR “não foi revisado exaustivamente”.

## 3. Problemas de classificação encontrados e tratados

- O padrão de 2021 não traz pinyin. 1160 palavras receberam o pinyin do CC-CEDICT, marcado com `py:cedict`. 150 delas têm leitura ambígua e estão listadas no relatório para revisão. 18 continuam sem pinyin confiável.
- No OCR, homógrafos vêm com índice (称¹, 面²). O índice foi tratado como notação e removido da forma.
- Em uma linha do PDF, texto em inglês colou na palavra (`劳verb`). Foi corrigido.
- Notações diferentes de tom (`búyào`/`bùyào`, `bàba`/`bà ba`, ă/ǎ) eram contadas como palavras diferentes. Agora são fundidas.
  - Homógrafos reais (好 hǎo/hào, 长 cháng/zhǎng) **continuam separados**.
- No padrão de 2021, 29 caracteres oficiais não aparecem em nenhuma palavra do vocabulário. São sobretudo sobrenomes e topônimos: 刘, 赵, 沪, 粤…
- No HSK 2.0, a palavra 〇 não tem dados de traços nem decomposição no Make Me a Hanzi.

## 4. Licenças

| Recurso | Situação | Tratamento |
|---|---|---|
| Listas HSK oficiais | material de referência | dados públicos no app |
| `elkmovie/hsk30` | MIT | redistribuído em `data-src/curricula` com a licença |
| PDFs MandarinBean | traduções em inglês são texto da MandarinBean | só palavra, pinyin e classe gramatical são guardados; dumps `mb-*.txt` fora do git |
| Whitlam & Davies | © Elsevier, todos os direitos reservados | pacote gerado em `restricted/` (fora do git), importado no navegador do usuário; nunca entra no build nem no deploy |
| CC-CEDICT | CC BY-SA | público |
| Make Me a Hanzi / hanzi-writer-data | Arphic PL / LGPL | público |
