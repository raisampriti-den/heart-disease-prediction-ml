"""Clinical inference using the saved fitted Logistic Regression pipeline."""

import pandas as pd

from backend.configuration import CATEGORICAL_OPTIONS, FEATURE_NAMES
from backend.model_loader import ModelRegistry
from backend.schemas import ClinicalInput, ClinicalPrediction


def normalize_clinical_input(registry: ModelRegistry, clinical_input: ClinicalInput) -> dict:
    """Convert verified labels and legacy codes into the model's numeric values."""
    values = clinical_input.model_dump()
    for feature, label_to_code in CATEGORICAL_OPTIONS.items():
        answer = values[feature]
        if isinstance(answer, str):
            if answer not in label_to_code:
                accepted = ", ".join(label_to_code)
                raise ValueError(f"Unknown {feature} answer. Choose one of: {accepted}.")
            values[feature] = label_to_code[answer]

    for feature, allowed in (registry.category_values or {}).items():
        if values[feature] not in allowed:
            if feature == "thal":
                raise ValueError("thal must be numeric code 0, 1, or 2; its meanings are unverified.")
            labels = CATEGORICAL_OPTIONS.get(feature, {})
            accepted = ", ".join(f"{label} ({code})" for label, code in labels.items())
            raise ValueError(f"Invalid {feature} code. Accepted options: {accepted}.")
    return values


def predict_clinical(registry: ModelRegistry, clinical_input: ClinicalInput) -> ClinicalPrediction:
    if registry.clinical_model is None:
        raise RuntimeError("The saved clinical model is unavailable.")

    values = normalize_clinical_input(registry, clinical_input)

    row = pd.DataFrame([[values[name] for name in FEATURE_NAMES]], columns=FEATURE_NAMES)
    prediction = int(registry.clinical_model.predict(row)[0])
    probability = float(registry.clinical_model.predict_proba(row)[0, 1])
    return ClinicalPrediction(
        predicted_class=prediction,
        class_label="No Disease" if prediction == 0 else "Disease",
        class_1_probability=probability,
        model_name="Saved Logistic Regression pipeline",
        input_validation="passed",
        feature_order=list(FEATURE_NAMES),
        disclaimer="Model-estimated class-1 probability; not a calibrated personal medical risk or diagnosis.",
    )
