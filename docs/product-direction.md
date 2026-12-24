# Personal Finance: direcao do produto

## Objetivo

Este projeto substituira gradualmente o controle financeiro pessoal mantido no
XLSM. Ele nao e um produto comercial: ha um usuario, um conjunto de contas,
cartoes e investimentos reais, e o principal objetivo e confiabilidade dos
numeros e praticidade no uso diario.

O Excel continua como referencia e instrumento de comparacao durante toda a
migracao. Nenhuma etapa pode eliminar uma formula ou macro critica sem provar
que o novo resultado e equivalente.

## O que foi aproveitado do projeto anterior

| Boa ideia anterior | Decisao neste projeto |
| --- | --- |
| Frontend modular por feature | Manter: `forms`, `ledger`, `reconciliation`, `reports` e `investments` serao modulos separados. |
| Core UI e servicos compartilhados | Manter em `components`, `lib` e `packages/contracts`; a tela nao acessa armazenamento diretamente. |
| Datas ISO e formato de moeda centralizados | Manter: APIs usam `YYYY-MM-DD`; apresentacao usa CAD de forma centralizada. |
| Calculos financeiros documentados | Manter e converter em testes antes de substituir calculos do Excel. |
| Container e Kubernetes | Manter desde cedo, com Containerfile e manifestos pequenos. |
| Multiusuario, planos, admin, JWT, creditos AI | Nao incluir. Nao resolvem o problema pessoal atual. |
| Redis, filas e varios servicos fisicos | Adiar. Sao opcoes para jobs lentos, cotacoes ou integracoes, nao prerequisitos. |

## Principios obrigatorios

1. **Modular monolith primeiro.** Cada dominio tera limites claros no codigo e
   contrato HTTP. Ele so vira um container/processo separado quando isso
   simplificar operacao ou escala.
2. **Ledger antes de dashboards.** Dados de entrada e regras de classificacao
   precisam ser confiaveis antes de reproduzir graficos e resumos.
3. **UI nao calcula regra financeira.** A interface coleta e apresenta dados;
   regras vivem em modulos de dominio testaveis.
4. **Dinheiro nao usara ponto flutuante quando houver persistencia.** O demo
   ainda exibe `number`, mas o armazenamento definitivo deve usar centavos
   inteiros ou decimal exato, moeda e data de competencia.
5. **Toda migracao tem comparacao.** Uma amostra conhecida do Excel deve ter
   total esperado, resultado no sistema e diferenca documentada.
6. **Configuracao explicita.** Categorias, contas, cartoes, dias de corte e
   regras equivalentes ao `Index`/`Modelo` ficam em catalogos editaveis, nunca
   escondidos em componentes React.

## Mapa Excel -> dominios da aplicacao

| Papel atual no Excel | Modulo futuro | Responsabilidade |
| --- | --- | --- |
| `Forms` | `forms` | Entrada diaria, validacao e rascunho de lancamentos. |
| `Expenses` | `ledger` | Registro imutavel de despesas e movimentos de cartao/caixa. |
| `Income` | `income` | Receita realizada e previsao de recebimentos. |
| `Index` | `catalog` | Categorias, contas, cartoes, limites e listas permitidas. |
| `Calculos` | `calculation` | Agregacoes tecnicas e regras pesadas, sem interface. |
| `Modelo` | `read-models` | Mapeamentos de negocio e saidas reutilizadas por outras telas. |
| `Budget`, `L.Sintetico`, `DASHBOARD` | `reports` | Leituras e visoes; nao sao origem de dados. |
| `Conciliacao` + CSV de cartao | `reconciliation` | Importacao de extrato, propostas de match e confirmacao. |
| `TFSA`, `RRSP`, `NO-REG`, `CRYPTO` | `investments` | Posicoes, movimentacoes e historico por conta. |
| `Grafic-data` | `market-history` | Serie historica que alimenta graficos, separada das operacoes. |
| `Controle de Saude` | `audit` | Invariantes, diferencas, erros e checks de migracao. |

## Regras financeiras que devem virar testes

Estas regras ja estavam documentadas no projeto anterior e precisam ser
confirmadas com seus dados reais antes de serem ativadas:

- **Caixa:** receitas menos despesas pagas em caixa, mais transferencias para
  caixa, menos transferencias para fora do caixa.
- **Despesa operacional:** nao incluir movimentos de capital/investimento ou
  transferencias internas como gasto de consumo.
- **Salario:** somar somente categorias de renda definidas no catalogo, como
  `Salary 1`, `Salary 2` e receitas extras aprovadas.
- **Cartao:** saldo calculado, saldo informado e diferenca sao valores
  distintos; a diferenca e um alerta, nao uma transacao.

## Ordem de evolucao

1. **Forms (concluido como base):** catalogo, contas, lancamentos e saldos
   reais persistem em PostgreSQL. O catalogo inicial transcreve
   `Index!F13:F23`, `Index!H13:H94` e a regra de `Forms!D8`. Despesas usam
   subcategorias organizadas por uma categoria-pai para relatorios; receitas
   continuam uma lista plana de categorias.
2. **Ledger (concluido como base):** telas separadas de despesas e receitas
   filtram o historico persistido. Correcao cria uma substituicao auditavel e
   cancelamento preserva o original fora dos totais.
3. **Reports (primeiro read model concluido):** despesas por periodo,
   categoria, subcategoria e origem de pagamento. O proximo incremento sera o
   relatorio equivalente de receitas, antes dos dashboards consolidados.
4. **Importacao de legado:** importar uma copia controlada de `Expenses` e
   `Income`, conferindo os totais antes de considerar o banco como referencia.
5. **Conciliacao (primeira versao concluida):** importar CSV de cartao,
   sugerir pares de mesmo valor e fonte e exigir confirmacao humana. Evoluir
   depois com tolerancia de data, regras por banco e tratamento de parcelas.
6. **Read models:** `Budget`, `L.Sintetico`, `DASHBOARD` e Controle de Saude,
   sempre comparando totais com o XLSM.
7. **Investimentos:** TFSA/RRSP/non-registered/crypto e historico de mercado.
8. **Excel como legado:** manter exportacao/importacao de auditoria enquanto
   houver dependencia de macros ou formulas ainda nao migradas.

## Seguranca e operacao pessoal

Enquanto a aplicacao rodar somente no seu computador ou rede privada, nao ha
necessidade de login, roles ou JWT. Se ela for exposta fora da rede privada,
o primeiro passo sera acesso por VPN/Tailscale ou um proxy com autenticacao —
antes de abrir a API na internet.

Backups e banco de dados entram antes de qualquer automacao que escreva dados
reais. Redis, filas, cotacoes automaticas e IA so entram quando houver uma
necessidade concreta e mensuravel.
