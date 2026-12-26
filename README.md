<div align="center">

```
  ________.__
 /  _____/|__| ____   ____
/   \  ___|  |/ ___\ /    \
\    \_\  \  / /_/  >   |  \
 \______  /__\___  /|___|  /
        \/  /_____/      \/
```

# gign

### ⚡ Gerador inteligente, offline e automático de `.gitignore` para qualquer projeto

[![npm version](https://img.shields.io/npm/v/gign.svg?style=flat-square&color=cb3837&logo=npm)](https://www.npmjs.com/package/gign)
[![npm downloads](https://img.shields.io/npm/dm/gign.svg?style=flat-square&color=blue)](https://www.npmjs.com/package/gign)
[![GitHub release](https://img.shields.io/github/v/release/juninmd/gign?style=flat-square&color=success)](https://github.com/juninmd/gign/releases)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg?style=flat-square&logo=node.js)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)
[![Validate](https://github.com/juninmd/gign/actions/workflows/validate.yml/badge.svg?branch=master)](https://github.com/juninmd/gign/actions/workflows/validate.yml)

<p>
  <a href="#-recursos">Recursos</a> •
  <a href="#-instalação">Instalação</a> •
  <a href="#-uso">Uso</a> •
  <a href="#%EF%B8%8F-configuração-por-projeto">Configuração</a> •
  <a href="#%EF%B8%8F-limites-do-detector">Limites</a> •
  <a href="#-como-funciona">Como funciona</a> •
  <a href="#-stacks-suportadas">Stacks</a> •
  <a href="#-automação--deploy">Deploy</a> •
  <a href="#-desenvolvimento">Desenvolvimento</a> •
  <a href="#-licença">Licença</a>
</p>

</div>

---

## 💡 O que é o gign?

O **gign** inspeciona a estrutura do seu projeto, detecta o sistema operacional e todas as linguagens, frameworks e ferramentas em uso (Node.js, TypeScript, Python, Docker, Rust, Go, VS Code, JetBrains, e muito mais) e gera um `.gitignore` sob medida, **deduplicado** e **100% offline**, sem chamadas a APIs externas.

Inspirado pelo clássico [gitignore.io](https://www.toptal.com/developers/gitignore), mas totalmente autocontido.

---

## ✨ Recursos

|     | Recurso                         | Descrição                                                                                                                   |
| --- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 🚀  | **Offline e instantâneo**       | Templates oficiais de [`github/gitignore`](https://github.com/github/gitignore) embutidos no pacote. Zero chamadas de rede. |
| 🔍  | **Detecção automática**         | Mapeia arquivos de configuração, lockfiles e diretórios para identificar tecnologias.                                       |
| 🖥️  | **Sensível ao sistema**         | Inclui automaticamente as regras do SO atual (`.DS_Store`, `Thumbs.db`, etc.).                                              |
| 🧹  | **Deduplicação inteligente**    | Mescla múltiplos templates sem repetir regras.                                                                              |
| 📦  | **Sem dependências em runtime** | Distribuído como um único bundle minificado via `esbuild`.                                                                  |
| 🔐  | **Proveniência npm**            | Publicação com assinatura criptográfica via OIDC no GitHub Actions.                                                         |

---

## 🚀 Instalação

### Execução direta (sem instalar)

```bash
npx gign .
```

### Instalação global

```bash
npm install -g gign     # npm
pnpm add -g gign        # pnpm
yarn global add gign    # yarn
bun add -g gign         # bun
```

---

## 📖 Uso

```bash
# No diretório atual
gign .

# Em um diretório específico
gign ./meu-projeto

# Monorepo com projetos em pastas mais fundas que dois níveis
gign . --depth 4

# Ajuda e versão
gign --help
gign --version
```

<!-- flags -->

### Opções da CLI

| Argumento / Flag  | Descrição                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------ |
| `<path>`          | Diretório do projeto a ser analisado (obrigatório)                                         |
| `--depth <n>`     | Quantos níveis de subpastas procurar por outros projetos, de 0 a 5 (padrão 2; `0` desliga) |
| `-h`, `--help`    | Exibe o uso e uma descrição curta do comando                                               |
| `-v`, `--version` | Exibe a versão instalada                                                                   |

Exemplo de saída:

```text
[gign] generated at /app/tests/fixtures/node-ts/.gitignore
[gign] tags: linux,data,mean,node,ts-node,web,webstorm
[gign] manual tags: ampt,clinic,electron,node,parcel,strapi,ts-node,tsc,typescript,wireit
[gign] no bundled rules for: data,mean,ts-node,web
```

O arquivo gerado já vem organizado por seções, pronto para ser versionado. ✅

![Execução real da CLI gign em um projeto Node/TypeScript](docs/evidence/cli-output.png)

Se já existir um `.gitignore`, as regras escritas à mão são mantidas, com seus comentários, na seção `Custom rules (preserved)` (as que o gign também gera não se repetem). Seções geradas são recriadas a cada execução; uma regra acrescentada dentro delas (por exemplo, no fim do arquivo) também vai para `Custom rules (preserved)`.

### Monorepos

O `gign` também procura projetos nas subpastas e escreve as regras de cada um só para a pasta dele. Com um `package.json` na raiz e um `requirements.txt` em `services/api`, o resultado inclui:

```gitignore
### services/api (project) ###
services/api/**/__pycache__/
services/api/**/*.py[codz]
services/api/**/lib/
```

Assim, o `lib/` que o Python ignora em `services/api` não esconde o código de `packages/ui/lib`. O que a raiz já ignora não é repetido, e um `.gitignore` dentro da pasta continua valendo por cima.

---

## ⚙️ Configuração por projeto

Você pode personalizar as regras de detecção e de geração do `.gitignore` para o seu projeto criando um arquivo `.gignrc.json` na raiz do diretório ou adicionando a chave `"gign"` no seu `package.json`.

Ambos os formatos aceitam as propriedades `pattern` e `manual`.

### Exemplo com `.gignrc.json`

```json
{
  "pattern": [
    {
      "minhatag": ["meuarquivo.txt", "*.custom", "config/app.json"]
    }
  ],
  "manual": [
    {
      "tag": "minhatag",
      "search": [
        {
          "filename": "meuarquivo.txt",
          "path": "build-output/"
        },
        {
          "filename": "config/app.json",
          "struct": "build.outDir"
        }
      ]
    }
  ]
}
```

### Exemplo equivalente no `package.json`

```json
{
  "name": "meu-projeto",
  "version": "1.0.0",
  "gign": {
    "pattern": [
      {
        "minhatag": ["meuarquivo.txt", "*.custom", "config/app.json"]
      }
    ],
    "manual": [
      {
        "tag": "minhatag",
        "search": [
          {
            "filename": "meuarquivo.txt",
            "path": "build-output/"
          },
          {
            "filename": "config/app.json",
            "struct": "build.outDir"
          }
        ]
      }
    ]
  }
}
```

### Como funciona cada chave

- **`pattern`**: Lista de objetos com mapeamentos de tag. A chave é o nome da tag (`minhatag`) e o valor é uma lista de nomes de arquivos, padrões glob (`*.custom`) ou caminhos relativos (`config/app.json`). Se algum item for encontrado no diretório, a tag correspondente é ativada.
- **`manual`**: Lista de regras manuais vinculadas a uma tag (`tag`). Cada regra define em `search` os arquivos a buscar (`filename`) e a ação correspondente:
  - **`path`**: Adiciona um caminho relativo direto (ex: `"build-output/"`) ao `.gitignore` sob o título `### <tag> (project) ###`.
  - **`struct`**: Especifica um caminho pontilhado dentro de um arquivo JSON (ex: `"build.outDir"`). O `gign` lê o JSON, extrai o valor do atributo e adiciona as entradas correspondentes ao `.gitignore`.

Uma entrada escrita errado (por exemplo, sem `filename` ou com um número no lugar do nome) é ignorada com um aviso que diz qual é; o resto da configuração continua valendo.

### Resultado esperado no `.gitignore`

Considerando que `config/app.json` contenha `{"build": {"outDir": "custom-dist/"}}` e `meuarquivo.txt` esteja presente na raiz do projeto:

```gitignore
### minhatag (project) ###
build-output/
custom-dist/
```

---

## ⚠️ Limites do detector

- **Subpastas**: só conta como projeto a pasta que tem um manifesto (`package.json`, `Cargo.toml`, `requirements.txt`, `go.mod`, `pom.xml`, `*.tf` e semelhantes), até dois níveis abaixo da raiz ou o que `--depth` disser. Pastas ocultas, de dependências, de build e `fixtures`, submódulos e pastas que o seu `.gitignore` já ignora pelo nome não são percorridas.
- **Tamanho de arquivos JSON**: A leitura de `.gignrc.json`, `package.json` e dos JSONs acessados via `struct` é limitada a 1 MiB; arquivos maiores são ignorados por segurança e desempenho.
- **Repositório Git**: O detector verifica a presença do diretório ou arquivo `.git` na raiz. Caso não seja encontrado, exibe o aviso `[gign] Initialize a git repository, use "git init" command` e continua a geração.

---

## 🧠 Como funciona

```mermaid
flowchart LR
    A["📁 Projeto"] --> B["🔎 Scanner de padrões"]
    B --> C["🧩 Tags & SO"]
    C --> D["⚡ Deduplicação + regras"]
    D --> E["📄 .gitignore"]
```

1. **Varredura:** analisa arquivos-chave como `package.json`, `Cargo.toml`, `go.mod` e `requirements.txt`.
2. **Resolução de tags:** identifica o SO host e cruza arquivos e extensões com `pattern.json` e `manual.json`.
3. **Composição:** carrega os templates de `src/data/templates.json`, adiciona as regras manuais e remove duplicatas linha a linha.
4. **Gravação:** salva o `.gitignore` final no diretório alvo.

### Estrutura do código

```text
index.ts                   # entrada da CLI (--help, --version e <path>)
src/actions/generateFile.ts # orquestra detecção, preservação e escrita
src/util/project.ts        # detecção via pattern.json/manual.json e configs do projeto
src/util/templates.ts      # resolve templates/regras e deduplica seções
src/util/preserve.ts       # mantém regras manuais ao regenerar o .gitignore
src/util/os.ts             # detecta o sistema operacional
src/data/                  # templates.json e rules.json embutidos
pattern.json               # padrões de detecção por nome de arquivo
manual.json                # regras manuais de detecção (path e struct)
scripts/                   # sync-templates.mjs e check-readme.mjs
tests/                     # testes Jest; tests/fixtures/node-ts é um projeto de exemplo
```

---

## 🛠️ Stacks suportadas

Mais de **900 ecossistemas** são detectados e suportados nativamente: **960 tags únicas** entre `pattern.json` e `manual.json`, com **313 templates oficiais** de `github/gitignore` embutidos.

<details>
<summary><b>Ver as principais tecnologias detectadas</b></summary>

<br>

- **Linguagens:** TypeScript, JavaScript, Python, Go, Rust, Java, Kotlin, C/C++, C#, Ruby, PHP, Swift, Dart, Elixir, Scala, Lua, Zig
- **Frontend & meta-frameworks:** React, Next.js, Vue, Nuxt, Svelte, SvelteKit, Astro, Remix, Angular, Vite, Gatsby
- **Backend & runtimes:** Node.js, Bun, Deno, NestJS, Express, Fastify, Django, Flask, FastAPI, Laravel, Spring Boot
- **Infraestrutura & DevOps:** Docker, Kubernetes, Terraform, Helm, Serverless, AWS CDK, Pulumi, Cloudflare Workers
- **IDEs & editores:** Visual Studio Code, JetBrains (IntelliJ, WebStorm, PyCharm, CLion, Rider, GoLand), Xcode, Sublime Text, Vim
- **Testes & qualidade:** Jest, Vitest, Playwright, Cypress, ESLint, Prettier, Biome, Ruff, Coverage

</details>

---

## 🔄 Automação & deploy

Entregas totalmente automatizadas:

- **Conventional Commits:** `feat:`, `fix:`, `perf:` e `BREAKING CHANGE` definem o bump de versão (minor, patch ou major).
- **semantic-release:** analisa os commits, calcula a próxima versão e gera tags e notas de release, sem aprovação manual.
- **Publicação no npm:** a cada push em `master`, o GitHub Actions valida testes e lint, compila o bundle e publica no [npm](https://www.npmjs.com/package/gign) com **proveniência**.
- **Guardrails de CI:** os workflows `validate.yml`, `security.yml`, `sast.yml` e `comments-scan.yml` chamam os reusable workflows de `juninmd/base-actions@main`; actions de terceiros ficam fixadas por SHA e todos os workflows declaram `permissions`, `timeout-minutes` e `concurrency` conforme o baseline.

![Guardrails de CI e higiene dos workflows](docs/evidence/base-actions-guardrails.png)

---

## 💻 Desenvolvimento

```bash
git clone https://github.com/juninmd/gign.git
cd gign
npm ci

npm test                  # suíte de testes (Jest)
npm run test:coverage     # testes com cobertura
npm run lint              # ESLint
npm run format            # Prettier (escrita)
npm run format:check      # Prettier (checagem)
npm run check:readme      # valida o README.md
npm run build             # bundle de produção em dist/
npm run sync:templates    # atualiza templates a partir de github/gitignore
```

Veja [CONTRIBUTING.md](CONTRIBUTING.md) para as diretrizes de contribuição.

---

## 📄 Licença

Distribuído sob a licença [MIT](LICENSE).

<div align="center">

Feito com ☕ por [Antonio Carlos](https://github.com/juninmd)

</div>
