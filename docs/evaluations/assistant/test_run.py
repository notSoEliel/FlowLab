import json
import unittest
from copy import deepcopy

from run import CASES_PATH, LocalAPI, check_draft, check_explanation, check_source


class EvaluatorTests(unittest.TestCase):
    def setUp(self):
        self.cases = json.loads(CASES_PATH.read_text(encoding="utf-8"))

    def test_accepts_a_draft_and_rejects_wrong_order_or_repeated_identifier(self):
        case = self.cases[0]
        config = deepcopy(case["expected"])
        for index, row in enumerate(config["stations"]):
            row["id"] = f"estacion-{index + 1}"
        response = {
            "model": "fixture",
            "prompt_version": "control",
            "config": config,
            "clarification": None,
        }
        self.assertIsNone(check_draft(case, response))
        config["stations"].reverse()
        self.assertIsNotNone(check_draft(case, response))
        config["stations"].reverse()
        config["stations"][1]["id"] = config["stations"][0]["id"]
        self.assertIsNotNone(check_draft(case, response))
        config["stations"][1]["id"] = "estacion-2"
        config["stations"][1]["capacity"] = True
        self.assertIsNotNone(check_draft(case, response))

    def test_clarification_needs_human_readable_text_and_no_draft(self):
        case = self.cases[-1]
        response = {
            "model": "fixture",
            "prompt_version": "control",
            "config": None,
            "clarification": "Indica las etapas y los tiempos de servicio.",
        }
        self.assertIsNone(check_draft(case, response))
        response["clarification"] = case["marker"]
        self.assertIsNotNone(check_draft(case, response))

    def test_source_metrics_and_explanation_match_the_manual_fixture(self):
        source = {
            "horizon_minutes": 20,
            "seed": 73,
            "replications": [
                {
                    "admitted": 10,
                    "completed": 6,
                    "pending": 4,
                    "throughput_per_hour": 18,
                    "mean_wait_minutes": 2.5,
                    "mean_time_in_system_minutes": 5.5,
                    "stations": [
                        {"utilization": 1, "mean_queue_length": 1.65, "max_queue_length": 3}
                    ],
                }
            ],
        }
        self.assertIsNone(check_source(source))
        source["replications"][0]["completed"] = 7
        self.assertIsNotNone(check_source(source))

        output = {
            "model": "fixture",
            "prompt_version": "control",
            "observations": [
                {"label": "Rendimiento medio", "value": 18.0, "unit": "ent./h"},
                {"label": "Pendientes por réplica", "value": 4, "unit": "ent."},
            ],
            "inference": "La ejecución muestra solicitudes pendientes al cierre.",
            "proposals": [
                {"label": "Comparar capacidad", "detail": "Probar más capacidad en otro escenario."}
            ],
        }
        self.assertIsNone(check_explanation(output))
        output["observations"][0]["reference"] = None
        output["observations"].append({
            "label": "Utilización de Recepción", "value": 100.0, "unit": "%",
            "reference": {"metric": "utilization", "station_id": "recepcion"},
        })
        self.assertIsNone(check_explanation(output))
        output["observations"][2]["reference"]["station_id"] = "otra-estacion"
        self.assertIsNotNone(check_explanation(output))
        output["observations"].pop()
        output["observations"][0]["reference"] = {"metric": "completed", "station_id": None}
        self.assertIsNotNone(check_explanation(output))
        output["observations"][0]["reference"] = {"metric": "throughput", "station_id": None}
        self.assertIsNone(check_explanation(output))
        output["observations"][1] = deepcopy(output["observations"][0])
        self.assertIsNotNone(check_explanation(output))
        output["observations"][1] = {"label": "Pendientes por réplica", "value": 4, "unit": "min"}
        self.assertIsNotNone(check_explanation(output))

    def test_only_accepts_loopback_targets(self):
        self.assertEqual(LocalAPI("http://127.0.0.1:4181", 2).origin, "http://127.0.0.1:4181")
        for url in ("https://example.com/", "http://localhost@127.0.0.1/", "http://localhost/x"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                LocalAPI(url, 2)


if __name__ == "__main__":
    unittest.main()
