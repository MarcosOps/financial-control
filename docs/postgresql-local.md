# PostgreSQL local

O PostgreSQL e infraestrutura persistente para o Personal Finance, nao um
microservico de negocio. Ele roda em um container separado e seus dados ficam
no volume nomeado `personal-finance-postgres-data`.

## Primeiro uso

```bash
cd /Users/marcos.feitoza/Documents/battlefield/excel/projeto/excel-web
cp config/postgres.env.example config/postgres.env
```

Edite `config/postgres.env` e defina uma senha local forte. O arquivo esta no
`.gitignore` e nunca deve ser versionado.

Depois, inicie somente o banco:

```bash
./scripts/platform-local.sh up postgres
```

Em seguida aplique a estrutura versionada e o seed inicial do Forms:

```bash
npm run db:migrate
npm run db:seed
```

As migrations criam `accounts`, `categories`, `opening_balances`,
`transactions`, `balance_checks` e `card_statements`. O seed e seguro para
repetir: ele atualiza as contas conhecidas e nao duplica categorias.

Verifique:

```bash
./scripts/platform-local.sh status postgres
./scripts/platform-local.sh logs postgres
```

## Conexao local

O banco atende em `localhost:5432` por padrao. Os valores de database, usuario
e senha sao os definidos em `config/postgres.env`.

```text
postgresql://personal_finance:SUA_SENHA@localhost:5432/personal_finance
```

Se a porta estiver em uso, suba com outra porta:

```bash
POSTGRES_PORT=5433 ./scripts/platform-local.sh up postgres
```

## Dados e seguranca

- `down postgres` apenas para o container; o volume permanece.
- `up postgres` pode recriar o container sem perder o volume.
- Nao execute `podman volume rm personal-finance-postgres-data` sem um backup
  confirmado: esse comando apaga todos os dados do banco.
- A extensao `pgcrypto` e habilitada apenas na primeira inicializacao, para
  suportar UUIDs nas migrations futuras.

O Forms ja usa esse banco. Suba os dois servicos com
`./scripts/platform-local.sh up` depois de aplicar migrations e seed. O
container Forms conecta pela rede local `personal-finance-local`; quando o
servidor e executado com `npm run dev`, ele usa `127.0.0.1:5432` e le as
credenciais de `config/postgres.env`.
