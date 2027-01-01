"""Local API integration tests (inference only; no model training)."""

import json
import os
import sys
import tempfile
from types import ModuleType, SimpleNamespace
import unittest
from pathlib import Path
from unittest.mock import patch

import pandas as pd
import h5py
from fastapi.testclient import TestClient

from backend import main as api
from backend.clinical import normalize_clinical_input, predict_clinical
from backend.configuration import CATEGORICAL_OPTIONS, FEATURE_NAMES
from backend.model_loader import ensure_model_assets, load_models
from backend.schemas import ClinicalInput


PROJECT_ROOT = Path(__file__).resolve().parents[2]
HELD_OUT_VOLUME = PROJECT_ROOT / "ACDC_preprocessed" / "ACDC_testing_volumes" / "patient101_frame01.h5"


class CardioVisionApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client_context = TestClient(api.app)
        cls.client = cls.client_context.__enter__()
        cls.dataset = pd.read_csv(PROJECT_ROOT / "heart_cleveland_upload.csv")
        cls.patient = cls.dataset.iloc[0][list(FEATURE_NAMES)].to_dict()
        cls.patient = {key: int(value) if key in CATEGORICAL_OPTIONS or key == "thal" else float(value)
                       for key, value in cls.patient.items()}

    @classmethod
    def tearDownClass(cls):
        cls.client_context.__exit__(None, None, None)

    def test_health_and_model_info(self):
        self.assertEqual(self.client.get("/health").status_code, 200)
        info = self.client.get("/api/models/info").json()
        self.assertTrue(info["clinical_model"]["available"])
        self.assertEqual(info["clinical_model"]["feature_order"], list(FEATURE_NAMES))
        self.assertEqual(info["mri_model"]["classes"]["3"], "Left ventricle")
        self.assertIn("unverified", info["thal_mapping_status"].lower())
        self.assertEqual(info["categorical_numeric_codes"]["thal"], [0, 1, 2])
        self.assertIn("units", info["fields"]["trestbps"])

    def test_verified_human_readable_mapping_table(self):
        expected = {
            "sex": {"Female": 0, "Male": 1},
            "cp": {"Typical angina": 0, "Atypical angina": 1,
                   "Non-anginal chest pain": 2, "Asymptomatic": 3},
            "fbs": {"Not above 120 mg/dL": 0, "Above 120 mg/dL": 1},
            "restecg": {"Normal ECG": 0, "ST-T wave abnormality": 1,
                        "Possible or definite left ventricular hypertrophy": 2},
            "exang": {"No": 0, "Yes": 1},
            "slope": {"Up-sloping": 0, "Flat": 1, "Down-sloping": 2},
            "ca": {"0 major vessels": 0, "1 major vessel": 1,
                   "2 major vessels": 2, "3 major vessels": 3},
        }
        info = self.client.get("/api/models/info").json()
        self.assertEqual(info["categorical_options"], expected)
        self.assertNotIn("thal", info["categorical_options"])

    def test_swagger_schema_shows_human_and_legacy_examples(self):
        schema = self.client.get("/openapi.json").json()
        clinical_schema = schema["components"]["schemas"]["ClinicalInput"]
        examples = clinical_schema["examples"]
        self.assertEqual(examples[0]["sex"], "Male")
        self.assertEqual(examples[0]["thal"], 1)
        self.assertIsInstance(examples[1]["sex"], int)
        self.assertEqual(clinical_schema["properties"]["thal"]["type"], "integer")

    def test_human_and_numeric_answers_produce_identical_predictions(self):
        for feature, label_to_code in CATEGORICAL_OPTIONS.items():
            for label, code in label_to_code.items():
                readable_payload = dict(self.patient, **{feature: label})
                numeric_payload = dict(self.patient, **{feature: code})
                readable_result = self.client.post("/api/clinical/predict", json=readable_payload)
                numeric_result = self.client.post("/api/clinical/predict", json=numeric_payload)
                self.assertEqual(readable_result.status_code, 200, readable_result.text)
                self.assertEqual(numeric_result.status_code, 200, numeric_result.text)
                self.assertEqual(readable_result.json()["predicted_class"], numeric_result.json()["predicted_class"])
                self.assertEqual(readable_result.json()["class_1_probability"], numeric_result.json()["class_1_probability"])

    def test_feature_order_and_numeric_encoding_are_preserved(self):
        registry = self.client.app.state.models
        readable = ClinicalInput.model_validate_json(json.dumps({
            **self.patient,
            "sex": "Male",
            "cp": "Typical angina",
            "fbs": "Not above 120 mg/dL",
            "restecg": "Normal ECG",
            "exang": "No",
            "slope": "Flat",
            "ca": "0 major vessels",
        }))
        normalized = normalize_clinical_input(registry, readable)
        self.assertEqual(list(normalized), list(FEATURE_NAMES))
        self.assertEqual([normalized[name] for name in FEATURE_NAMES],
                         [self.patient[name] if name not in CATEGORICAL_OPTIONS else
                          {"sex": 1, "cp": 0, "fbs": 0, "restecg": 0,
                           "exang": 0, "slope": 1, "ca": 0}[name]
                          for name in FEATURE_NAMES])
        self.assertEqual(list(registry.clinical_model.feature_names_in_), list(FEATURE_NAMES))

    def test_thal_stays_numeric_and_unverified(self):
        for code in (0, 1, 2):
            payload = dict(self.patient, thal=code)
            self.assertEqual(self.client.post("/api/clinical/predict", json=payload).status_code, 200)
        for unknown_description in ("Normal", "Fixed defect", "Reversible defect"):
            payload = dict(self.patient, thal=unknown_description)
            self.assertEqual(self.client.post("/api/clinical/predict", json=payload).status_code, 422)

    def test_unknown_labels_invalid_codes_and_wrong_types_are_rejected(self):
        for payload in (
            dict(self.patient, cp="Other chest pain"),
            dict(self.patient, slope=3),
            dict(self.patient, sex=1.5),
            dict(self.patient, age="55"),
        ):
            self.assertEqual(self.client.post("/api/clinical/predict", json=payload).status_code, 422)

    def test_every_categorical_numeric_code_runs_through_pipeline(self):
        response = self.client.get("/api/models/info")
        self.assertEqual(response.status_code, 200)
        for feature, labels in response.json()["categorical_options"].items():
            for code in set(labels.values()):
                payload = dict(self.patient)
                payload[feature] = code
                result = self.client.post("/api/clinical/predict", json=payload)
                self.assertEqual(result.status_code, 200, (feature, code, result.text))
                self.assertIn(result.json()["predicted_class"], (0, 1))
        for code in (0, 1, 2):
            payload = dict(self.patient, thal=code)
            self.assertEqual(self.client.post("/api/clinical/predict", json=payload).status_code, 200)

    def test_invalid_clinical_inputs_are_rejected(self):
        payload = dict(self.patient, cp=99)
        self.assertEqual(self.client.post("/api/clinical/predict", json=payload).status_code, 422)
        payload = dict(self.patient)
        payload.pop("thalach")
        self.assertEqual(self.client.post("/api/clinical/predict", json=payload).status_code, 422)

    def test_held_out_hdf5_volume_segments_and_temp_file_is_removed(self):
        if not HELD_OUT_VOLUME.is_file():
            self.skipTest("Held-out ACDC example is not present locally.")
        created_paths = []
        original = api._save_upload_temporarily

        async def capture_path(upload):
            path = await original(upload)
            created_paths.append(path)
            return path

        with patch.object(api, "_save_upload_temporarily", side_effect=capture_path):
            with HELD_OUT_VOLUME.open("rb") as volume_file:
                response = self.client.post(
                    "/api/mri/segment",
                    files={"file": (HELD_OUT_VOLUME.name, volume_file, "application/octet-stream")},
                )
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()
        with h5py.File(HELD_OUT_VOLUME, "r") as h5_file:
            self.assertEqual(result["segmentation_dimensions"], list(h5_file["image"].shape))
        self.assertTrue(result["original_mri_preview"].startswith("data:image/png;base64,"))
        self.assertTrue(result["segmentation_overlay"].startswith("data:image/png;base64,"))
        self.assertTrue(all(not path.exists() for path in created_paths))

    def test_invalid_mri_upload_is_rejected(self):
        response = self.client.post(
            "/api/mri/segment",
            files={"file": ("not-an-image.txt", b"not hdf5", "text/plain")},
        )
        self.assertEqual(response.status_code, 415)

    def test_combined_report_keeps_results_separate(self):
        with HELD_OUT_VOLUME.open("rb") as volume_file:
            response = self.client.post(
                "/api/combined/report",
                data={"clinical": json.dumps(self.patient)},
                files={"file": (HELD_OUT_VOLUME.name, volume_file, "application/octet-stream")},
            )
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()
        self.assertIsNotNone(result["clinical_result"])
        self.assertIsNotNone(result["mri_result"])
        self.assertIn("not averaged", result["interpretation"])

    def test_missing_checkpoint_is_reported_as_unavailable(self):
        with tempfile.TemporaryDirectory() as temporary_folder:
            missing = Path(temporary_folder) / "missing"
            with patch("backend.model_loader.LOGISTIC_MODEL_PATH", missing), \
                 patch("backend.model_loader.ACDC_CHECKPOINT_PATH", missing), \
                 patch("backend.model_loader.ACDC_CONFIG_PATH", missing):
                registry = load_models()
        self.assertIsNone(registry.clinical_model)
        self.assertIsNone(registry.mri_model)
        self.assertIsNotNone(registry.clinical_error)
        self.assertIsNotNone(registry.mri_error)

    def test_missing_model_assets_require_hub_configuration(self):
        with tempfile.TemporaryDirectory() as temporary_folder:
            missing = Path(temporary_folder) / "missing"
            with patch("backend.model_loader.ASSET_ROOT", Path(temporary_folder)), \
                 patch("backend.model_loader.LOGISTIC_MODEL_PATH", missing), \
                 patch("backend.model_loader.ACDC_CHECKPOINT_PATH", missing), \
                 patch("backend.model_loader.ACDC_CONFIG_PATH", missing), \
                 patch.dict(os.environ, {
                     "CARDIOVISION_HF_ASSET_REPO": "",
                     "CARDIOVISION_HF_ASSET_REVISION": "",
                     "HF_TOKEN": "",
                 }):
                with self.assertRaisesRegex(RuntimeError, "CARDIOVISION_HF_ASSET_REVISION"):
                    ensure_model_assets()

    def test_model_assets_must_come_from_a_private_hub_repo(self):
        hub_module = ModuleType("huggingface_hub")
        setattr(
            hub_module,
            "HfApi",
            lambda token: SimpleNamespace(
                model_info=lambda _repo_id, revision: SimpleNamespace(private=False)
            ),
        )
        setattr(
            hub_module,
            "hf_hub_download",
            lambda **_kwargs: self.fail("Public assets must not be downloaded."),
        )

        with tempfile.TemporaryDirectory() as temporary_folder:
            missing = Path(temporary_folder) / "missing"
            with patch("backend.model_loader.ASSET_ROOT", Path(temporary_folder)), \
                 patch("backend.model_loader.LOGISTIC_MODEL_PATH", missing), \
                 patch("backend.model_loader.ACDC_CHECKPOINT_PATH", missing), \
                 patch("backend.model_loader.ACDC_CONFIG_PATH", missing), \
                 patch.dict(os.environ, {
                     "CARDIOVISION_HF_ASSET_REPO": "owner/public-model",
                     "CARDIOVISION_HF_ASSET_REVISION": "0" * 40,
                     "HF_TOKEN": "test-token",
                 }), \
                 patch.dict(sys.modules, {"huggingface_hub": hub_module}):
                with self.assertRaisesRegex(RuntimeError, "private"):
                    ensure_model_assets()

    def test_private_assets_are_downloaded_at_a_pinned_revision(self):
        downloaded = []
        hub_module = ModuleType("huggingface_hub")
        setattr(
            hub_module,
            "HfApi",
            lambda token: SimpleNamespace(
                model_info=lambda _repo_id, revision: SimpleNamespace(private=True)
            ),
        )

        def fake_download(**kwargs):
            downloaded.append(kwargs)
            destination = Path(kwargs["local_dir"]) / kwargs["filename"]
            destination.write_bytes(b"test")
            return str(destination)

        setattr(hub_module, "hf_hub_download", fake_download)
        revision = "0" * 40

        with tempfile.TemporaryDirectory() as temporary_folder:
            asset_root = Path(temporary_folder)
            with patch("backend.model_loader.ASSET_ROOT", asset_root), \
                 patch("backend.model_loader.LOGISTIC_MODEL_PATH", asset_root / "heart_disease_logistic_model.joblib"), \
                 patch("backend.model_loader.ACDC_CHECKPOINT_PATH", asset_root / "acdc_segmentation_best.pth"), \
                 patch("backend.model_loader.ACDC_CONFIG_PATH", asset_root / "acdc_segmentation_config.json"), \
                 patch.dict(os.environ, {
                     "CARDIOVISION_HF_ASSET_REPO": "owner/private-model",
                     "CARDIOVISION_HF_ASSET_REVISION": revision,
                     "HF_TOKEN": "test-token",
                 }), \
                 patch.dict(sys.modules, {"huggingface_hub": hub_module}):
                ensure_model_assets()

        self.assertEqual(len(downloaded), 3)
        self.assertTrue(all(item["revision"] == revision for item in downloaded))
        self.assertTrue(all(item["repo_type"] == "model" for item in downloaded))


if __name__ == "__main__":
    unittest.main()
