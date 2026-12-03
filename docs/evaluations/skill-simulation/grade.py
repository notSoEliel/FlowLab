"""Deterministically compare numeric answers from an anonymized run with the oracle."""

import argparse
import json
import math
from pathlib import Path


ORACLE = Path(__file__).with_name("oracle.json")


def score(answers):
    expected = json.loads(ORACLE.read_text(encoding="utf-8"))
    report = {}
    for case, fields in answers.items():
        if case not in expected or not isinstance(fields, dict):
            raise ValueError(f"Caso desconocido o mal formado: {case}")
        checks = {}
        for field, target in expected[case].items():
            observed = fields.get(field)
            if target is None:
                checks[field] = field in fields and observed is None
            else:
                checks[field] = type(observed) in (int, float) and math.isclose(
                    observed, target, rel_tol=1e-4, abs_tol=1e-4
                )
        report[case] = {"checks": checks, "passed": sum(checks.values()), "total": len(checks)}
    if not report:
        raise ValueError("Se necesita al menos un caso")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("answers", type=Path, help="Objeto JSON con claves A, B y/o C")
    args = parser.parse_args()
    result = score(json.loads(args.answers.read_text(encoding="utf-8")))
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return int(any(case["passed"] != case["total"] for case in result.values()))


if __name__ == "__main__":
    raise SystemExit(main())
