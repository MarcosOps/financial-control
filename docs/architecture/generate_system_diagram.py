"""Generate the Financial Control functional system map.

Run from the repository root:
  PATH="/opt/homebrew/opt/graphviz/bin:$PATH" \\
    /tmp/financial-control-diagrams/bin/python docs/architecture/generate_system_diagram.py
"""

from pathlib import Path

from diagrams import Cluster, Diagram, Edge
from diagrams.generic.blank import Blank
from diagrams.generic.database import SQL
from diagrams.generic.storage import Storage
from diagrams.onprem.client import Users


OUTPUT = Path(__file__).with_name("financial-control-system")


with Diagram(
    "Financial Control - system map",
    filename=str(OUTPUT),
    outformat="png",
    show=False,
    direction="LR",
    graph_attr={
        "pad": "0.5",
        "nodesep": "0.8",
        "ranksep": "1.15",
        "splines": "ortho",
        "fontname": "Arial",
        "fontsize": "20",
        "bgcolor": "#ffffff",
    },
):
    user = Users("You\ndecisions and real balances")

    with Cluster("Daily accounting"):
        operations = Blank(
            "Daily operations\n"
            "Forms: actual balances\n"
            "Income and Expenses\n"
            "Transfers and Reconciliation (PG)"
        )

    with Cluster("Rules and reference data"):
        rules = Blank(
            "Accounting rules\n"
            "Catalog: category + subcategory\n"
            "Accounts and payment sources\n"
            "Actual vs calculated balance logic"
        )

    ledger = SQL(
        "Financial ledger\n"
        "auditable transactions, balances\n"
        "catalog, imports and history"
    )

    with Cluster("Assets"):
        investments = Blank(
            "Investments\n"
            "TFSA, RRSP WS, Non-registered\n"
            "Group RRSP, Crypto, dividends\n"
            "positions, prices and snapshots"
        )
        properties = Storage(
            "Properties\n"
            "value, purchase, mortgage\n"
            "expenses and equity"
        )

    with Cluster("Insights"):
        reports = Blank(
            "Reports center\n"
            "Expenses, Comparison, Cash flow\n"
            "Budget, Income and Properties"
        )
        dashboard = Blank(
            "Dashboard\n"
            "Net worth, asset allocation\n"
            "performance and category detail"
        )

    user >> operations
    rules >> Edge(label="classifies and calculates") >> operations
    operations >> Edge(label="creates auditable movements") >> ledger
    ledger >> Edge(label="positions and cash") >> investments
    investments >> Edge(label="contributions, withdrawals and value") >> ledger
    properties >> Edge(label="property expenses and valuations") >> ledger
    ledger >> Edge(label="aggregated history") >> reports
    ledger >> Edge(label="balances and net worth inputs") >> dashboard
    investments >> Edge(label="live investment value") >> dashboard
    properties >> Edge(label="property equity") >> dashboard
