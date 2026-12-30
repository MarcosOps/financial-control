"""Generate the Financial Control Kubernetes architecture diagram.

Usage from the repository root:
  python3 -m venv /tmp/financial-control-diagrams
  /tmp/financial-control-diagrams/bin/pip install -r docs/architecture/requirements.txt
  PATH="/opt/homebrew/opt/graphviz/bin:$PATH" \\
    /tmp/financial-control-diagrams/bin/python docs/architecture/generate_diagram.py
"""

from pathlib import Path

from diagrams import Cluster, Diagram, Edge
from diagrams.generic.blank import Blank
from diagrams.k8s.compute import Job, Pod
from diagrams.k8s.network import Ingress, Service
from diagrams.k8s.storage import PV, PVC
from diagrams.generic.storage import Storage
from diagrams.onprem.client import Users
from diagrams.onprem.container import Docker as Podman
from diagrams.onprem.gitops import ArgoCD
from diagrams.onprem.network import Nginx
from diagrams.onprem.security import Vault


OUTPUT = Path(__file__).with_name("financial-control-k8s-architecture")


with Diagram(
    "Financial Control - manual Kubernetes deployment",
    filename=str(OUTPUT),
    outformat="png",
    show=False,
    direction="LR",
    graph_attr={
        "pad": "0.45",
        "nodesep": "0.55",
        "ranksep": "0.9",
        "splines": "ortho",
        "fontname": "Arial",
        "fontsize": "20",
        "bgcolor": "#ffffff",
    },
):
    user = Users("Browser\nfinancial-control.casa")
    ingress_ip = Nginx("NGINX Ingress\nMetalLB 192.168.8.240")
    operator = Podman("Mac: manual release\nARM64 OCI archives")
    sealed_secrets = Vault("SealedSecrets\ncredentials encrypted in Git")

    with Cluster("Kubernetes: pik8s (all nodes ARM64)"):
        with Cluster("namespace: app"):
            web_ingress = Ingress("financial-control.casa")
            web_service = Service("financial-control-web\nClusterIP :80")
            web = Pod("Next.js web + API\nnode02 while images are local")
            migration = Job("Migration Job\nrun on demand before web")
            app_secret = Blank("financial-control-web-secret")

        with Cluster("namespace: postgresql"):
            pg_service = Service("financial-control-postgres\nClusterIP :5432")
            postgres = Pod("PostgreSQL 19\nStatefulSet on node02")
            db_secret = Blank("financial-control-postgres-secret")
            db_pvc = PVC("Database PVC\nReadWriteOnce")
            db_pv = PV("node02 hostPath\n/mnt/data/financial-control-postgres")

            backup = Job("CronJob: pg_dump\ndaily 12:00 Toronto\nruns on node03")
            backup_pvc = PVC("Backup PVC\nReadWriteOnce")
            backup_pv = PV("node03 hostPath\n/mnt/data/financial-control-backups")

    external_copy = Storage("Recommended next tier\nencrypted NAS / disk / object storage")
    future_gitops = ArgoCD("Future: GitOps\nArgo CD + registry")

    user >> ingress_ip >> web_ingress >> web_service >> web
    web >> Edge(label="SQL", color="#1f77b4") >> pg_service >> postgres
    migration >> Edge(label="migrations", color="#1f77b4") >> pg_service
    backup >> Edge(label="pg_dump", color="#2ca02c") >> pg_service

    sealed_secrets >> Edge(label="decrypts", color="#9467bd") >> app_secret
    sealed_secrets >> Edge(label="decrypts", color="#9467bd") >> db_secret
    app_secret >> web
    app_secret >> migration
    db_secret >> postgres
    db_secret >> backup

    postgres >> db_pvc >> db_pv
    backup >> backup_pvc >> backup_pv
    backup_pv >> Edge(label="weekly mirror", style="dashed", color="#2ca02c") >> external_copy

    operator >> Edge(label="build / save / import", color="#ff7f0e") >> web
    operator >> Edge(label="import image", color="#ff7f0e") >> migration
    future_gitops >> Edge(label="later", style="dashed", color="#7f7f7f") >> web
