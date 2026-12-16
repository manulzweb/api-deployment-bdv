"""Writes the synthetic XLSX fixtures of the beneficiary import tests.

Run from the repository root with openpyxl installed:
    python -I test/fixtures/beneficiaries/generate_fixtures.py

openpyxl is an independent XLSX producer, so these files check that the
reader accepts workbooks it did not build itself. No real person is described.
"""

import datetime
import pathlib

from openpyxl import Workbook

HEADERS = [
    "fullName", "documentNumber", "email", "phone", "originSchool",
    "iesId", "programId", "currentSemester", "admissionDate", "cohortYear",
]
HERE = pathlib.Path(__file__).parent


def row(document, email="student@example.com", **overrides):
    values = {
        "fullName": "Test Student",
        "documentNumber": document,
        "email": email,
        "phone": "3001234567",
        "originSchool": "Test School",
        "iesId": "ies-a",
        "programId": "program-a",
        "currentSemester": 1,
        "admissionDate": datetime.date(2026, 8, 1),
        "cohortYear": 2026,
    }
    values.update(overrides)
    return [values[name] for name in HEADERS]


def save(name, rows):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Beneficiaries"
    sheet.append(HEADERS)
    for index, values in enumerate(rows, start=2):
        if values is None:
            continue
        for column, value in enumerate(values, start=1):
            cell = sheet.cell(row=index, column=column, value=value)
            if isinstance(value, datetime.date):
                cell.number_format = "yyyy-mm-dd"
    workbook.properties.creator = "bdv-backend tests"
    workbook.save(HERE / name)


save("valid-openpyxl.xlsx", [
    row("1000000001"),
    row("000123", email="other@example.com", currentSemester=3),
    row("1000000003", admissionDate="2026-02-01"),
])

save("mixed-openpyxl.xlsx", [
    row("1000000001"),
    row("1000000002", email="not-an-email"),
    None,
    row("1000000001", email="other@example.com"),
    row(1000000005),
    row("1000000006", cohortYear="=2020+6"),
])
