# Architecture diagram

[`financial-control-k8s-architecture.png`](financial-control-k8s-architecture.png)
shows the first Kubernetes release design:

- Web/API in namespace `app`.
- PostgreSQL 19 in namespace `postgresql`, with independent storage.
- Migration Job before web deployment.
- Daily backup Job on `node03`, separate from the database on `node02`.
- SealedSecrets for both namespaces.
- Manual ARM64 image import for the first release; registry and Argo CD are
  intentionally shown only as a later automation path.

[`financial-control-system.png`](financial-control-system.png) is the product
map: daily entries, catalog, ledger, reconciliation, transfers, investments,
properties, reports and dashboard. It intentionally omits Kubernetes details.

## Regenerate

```bash
python3 -m venv /tmp/financial-control-diagrams
/tmp/financial-control-diagrams/bin/pip install -r docs/architecture/requirements.txt
PATH="/opt/homebrew/opt/graphviz/bin:$PATH" \
  /tmp/financial-control-diagrams/bin/python docs/architecture/generate_diagram.py

PATH="/opt/homebrew/opt/graphviz/bin:$PATH" \
  /tmp/financial-control-diagrams/bin/python docs/architecture/generate_system_diagram.py
```
