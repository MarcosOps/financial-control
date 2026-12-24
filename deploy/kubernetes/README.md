# Kubernetes

Estes manifestos implantam somente o servico `Forms`. Nao ha Ingress, banco ou
volume persistente nesta etapa. O Service e `ClusterIP` de proposito: a API nao
deve ficar publica antes de haver persistencia, backup e uma decisao de acesso.

## Aplicar

Crie a imagem e disponibilize-a no cluster. Para um cluster local, carregue a
imagem conforme a ferramenta usada (por exemplo, `kind load docker-image` ou
o equivalente do seu ambiente). Para um registry, troque a imagem:

```bash
kubectl apply -k deploy/kubernetes/base
kubectl -n personal-finance set image deployment/forms forms=SEU_REGISTRY/financial-forms:TAG
kubectl -n personal-finance rollout status deployment/forms
kubectl -n personal-finance port-forward service/forms 3000:80
```

Abra `http://localhost:3000` e confirme:

```bash
curl http://localhost:3000/api/health
```

## Limite atual

Os lancamentos vivem somente na memoria do pod. Nao aumente replicas e nao use
este deploy para dados reais ate o modulo de persistencia e backup existir.
