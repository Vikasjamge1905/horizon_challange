from pathlib import Path
from decimal import Decimal
import xml.etree.ElementTree as ET
import pandas as pd


def paise(x):
    return int(Decimal(x) * 100)


def calculate():
    root = ET.parse(Path(__file__).with_name("shree_ganesh_polymers_tally.xml"))
    opening = {
        l.get("NAME"): paise(l.findtext("OPENINGBALANCE", "0"))
        for l in root.iter("LEDGER")
    }
    debt = next(n for n in opening if n.startswith("Term Loan"))
    rows = []
    bills = []
    sales = []
    for v in root.iter("VOUCHER"):
        date = pd.to_datetime(v.findtext("DATE"), format="%Y%m%d")
        party = v.findtext("PARTYLEDGERNAME")
        kind = v.get("VCHTYPE")
        for e in v:
            name = e.findtext("LEDGERNAME")
            if name:
                rows.append((date.strftime("%Y-%m"), name, paise(e.findtext("AMOUNT"))))
                if kind in ("Sales", "Receipt") and name == party:
                    for b in e.findall("BILLALLOCATIONS.LIST"):
                        bills.append(
                            (
                                party,
                                b.findtext("NAME"),
                                date,
                                -paise(b.findtext("AMOUNT")),
                            )
                        )
        if kind == "Sales":
            sales.append(
                (
                    party,
                    date.strftime("%Y-%m"),
                    sum(
                        paise(a.text)
                        for a in v.findall(
                            "./ALLINVENTORYENTRIES.LIST/ACCOUNTINGALLOCATIONS.LIST/AMOUNT"
                        )
                    ),
                )
            )
    entries = pd.DataFrame(rows, columns=["month", "name", "amount"]).pivot_table(
        index="month", columns="name", values="amount", aggfunc="sum", fill_value=0
    )
    cash = -entries.filter(regex="^Union Commerce|^Cash$").sum(axis=1)
    service = -entries[debt] - entries["Interest on Term Loan"]
    rev = pd.DataFrame(sales, columns=["party", "month", "sales"])
    by_month = rev.groupby("month").sales.sum()
    by_party = rev.groupby("party").sales.sum().sort_values(ascending=False)
    inv = (
        pd.DataFrame(bills, columns=["party", "ref", "date", "due"])
        .groupby(["party", "ref"], as_index=False)
        .agg({"date": "min", "due": "sum"})
    )
    inv = inv[inv.due > 0].copy()
    inv["days"] = (pd.Timestamp("2026-11-30") - inv.date).dt.days
    customers = []
    for i, (name, value) in enumerate(by_party.items()):
        group = inv[inv.party == name].sort_values("days", ascending=False)
        customers.append(
            dict(
                name=name,
                id=i + 1,
                sales=value / 100,
                balance=int(group.due.sum()) / 100,
                days=int(group.days.max()) if len(group) else 0,
                invoices=[
                    dict(ref=b.ref, days=b.days, amount=b.due / 100)
                    for b in group.itertuples()
                ],
            )
        )
    return dict(
        sales=dict(
            total=int(by_month.sum()) / 100,
            trend=[dict(month=m, value=int(x) / 100) for m, x in by_month.items()],
        ),
        collections=dict(
            total=int(inv.due.sum()) / 100,
            over90=int(inv[inv.days > 90].due.sum()) / 100,
            customers=customers,
        ),
        loan=dict(
            balance=int(opening[debt] + entries[debt].sum()) / 100,
            service=round(float(service.mean()) / 100, 2),
            net=round(float(cash.mean()) / 100, 2),
            months=[dict(month=m, value=int(x) / 100) for m, x in cash.items()],
        ),
    )
