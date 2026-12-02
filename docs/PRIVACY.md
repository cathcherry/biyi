# Privacidade e propriedade dos dados

- Todo o progresso, as notas e os textos importados ficam no **IndexedDB do navegador**. Nada é enviado a servidores: não existe backend nem análise de uso, e as únicas requisições externas são para fontes do Google Fonts.
- **Backups** (设置 → Exportar backup) são arquivos JSON seus, versionados (`v: 2`) e compatíveis com backups da versão anterior.
- **Pacotes restritos** (dicionário Whitlam & Davies) são importados manualmente, guardados à parte do progresso e **não** entram nos backups. Também não ficam em `public/`, no build nem no repositório (`restricted/` está no `.gitignore`).
- Fotos de escrita, capturas de tela e conversas (fases 5 e 3 do plano) seguirão a mesma regra: ficam locais por padrão. Uma eventual sincronização na nuvem exigirá autenticação, Row Level Security e storage privado.
- O `.gitignore` exclui `restricted/`, backups, fotos, `.env` e os dumps de texto de PDFs de terceiros.
