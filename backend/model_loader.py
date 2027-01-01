"""Load the existing local models once when the FastAPI application starts."""

import os
import re
from dataclasses import dataclass
from typing import Any

import joblib

from backend.configuration import (
    ACDC_CHECKPOINT_PATH,
    ACDC_CONFIG_PATH,
    CATEGORICAL_OPTIONS,
    ASSET_ROOT,
    FEATURE_NAMES,
    LOGISTIC_MODEL_PATH,
    RANDOM_FOREST_MODEL_PATH,
    THAL_NUMERIC_CODES,
)


@dataclass
class ModelRegistry:
    clinical_model: Any = None
    clinical_error: str | None = None
    category_values: dict[str, list[int]] | None = None
    random_forest_available: bool = False
    mri_model: Any = None
    mri_config: dict | None = None
    mri_error: str | None = None
    mri_checkpoint: str | None = None


def ensure_model_assets() -> None:
    """Fetch missing model files from a private Hub repo when configured."""
    asset_paths = (LOGISTIC_MODEL_PATH, ACDC_CHECKPOINT_PATH, ACDC_CONFIG_PATH)
    missing_paths = [path for path in asset_paths if not path.is_file()]
    if not missing_paths:
        return

    repo_id = os.getenv("CARDIOVISION_HF_ASSET_REPO")
    revision = os.getenv("CARDIOVISION_HF_ASSET_REVISION")
    token = os.getenv("HF_TOKEN")
    if not repo_id or not revision or not token:
        raise RuntimeError(
            "Missing model assets. Configure CARDIOVISION_HF_ASSET_REPO, "
            "CARDIOVISION_HF_ASSET_REVISION, and the HF_TOKEN secret."
        )
    if re.fullmatch(r"[0-9a-f]{40}", revision) is None:
        raise RuntimeError("CARDIOVISION_HF_ASSET_REVISION must be a 40-character commit SHA.")

    from huggingface_hub import HfApi, hf_hub_download

    if not HfApi(token=token).model_info(repo_id, revision=revision).private:
        raise RuntimeError("CardioVision model assets must be stored in a private Hugging Face repository.")

    ASSET_ROOT.mkdir(parents=True, exist_ok=True)
    for path in missing_paths:
        hf_hub_download(
            repo_id=repo_id,
            filename=path.name,
            repo_type="model",
            revision=revision,
            token=token,
            local_dir=str(ASSET_ROOT),
        )


def load_models() -> ModelRegistry:
    """Load the fitted Logistic Regression and best ACDC models, without training."""
    registry = ModelRegistry()
    registry.random_forest_available = RANDOM_FOREST_MODEL_PATH.is_file()

    try:
        if not LOGISTIC_MODEL_PATH.is_file():
            raise FileNotFoundError("Saved Logistic Regression pipeline was not found.")
        clinical_model = joblib.load(LOGISTIC_MODEL_PATH)
        actual_order = list(clinical_model.feature_names_in_)
        if actual_order != list(FEATURE_NAMES):
            raise ValueError("Saved Logistic Regression feature order does not match the API schema.")
        registry.category_values = {
            feature: sorted(set(label_to_code.values()))
            for feature, label_to_code in CATEGORICAL_OPTIONS.items()
        }
        registry.category_values["thal"] = list(THAL_NUMERIC_CODES)

        preprocessor = clinical_model.named_steps["preprocessor"]
        categorical_transformer = next(item for item in preprocessor.transformers_ if item[0] == "categorical")
        encoder = categorical_transformer[1].named_steps["one_hot_encoder"]
        encoded_feature_names = list(categorical_transformer[2])
        fitted_categories = {
            feature: sorted(int(value) for value in category_values)
            for feature, category_values in zip(encoded_feature_names, encoder.categories_)
        }
        for feature, category_values in fitted_categories.items():
            if category_values != registry.category_values[feature]:
                raise ValueError(f"Fitted preprocessing codes for {feature} do not match the API configuration.")
        numerical_transformer = next(item for item in preprocessor.transformers_ if item[0] == "numerical")
        if "ca" not in numerical_transformer[2]:
            raise ValueError("The fitted Logistic Regression preprocessing no longer has ca in its numerical branch.")
        # The existing Logistic Regression training code places ca in its
        # numerical StandardScaler branch. Keep that behavior unchanged.
        registry.clinical_model = clinical_model
    except Exception as error:
        registry.clinical_error = type(error).__name__

    try:
        import json
        import torch
        from acdc_training import UNet2D

        if not ACDC_CHECKPOINT_PATH.is_file():
            raise FileNotFoundError("Best ACDC checkpoint was not found.")
        if not ACDC_CONFIG_PATH.is_file():
            raise FileNotFoundError("ACDC training configuration was not found.")
        with ACDC_CONFIG_PATH.open("r", encoding="utf-8") as config_file:
            config = json.load(config_file)
        checkpoint = torch.load(ACDC_CHECKPOINT_PATH, map_location="cpu", weights_only=True)
        checkpoint_config = checkpoint.get("config", {})
        num_classes = int(config.get("num_classes", 0))
        if num_classes != 4 or int(checkpoint_config.get("num_classes", 0)) != num_classes:
            raise ValueError("ACDC config and checkpoint must both describe four classes.")
        model = UNet2D(num_classes=num_classes)
        model.load_state_dict(checkpoint["state_dict"])
        model.eval()
        registry.mri_model = model
        registry.mri_config = config
        registry.mri_checkpoint = ACDC_CHECKPOINT_PATH.name
    except Exception as error:
        registry.mri_error = type(error).__name__

    return registry
