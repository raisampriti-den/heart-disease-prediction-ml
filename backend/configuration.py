"""Paths and small configuration values for the local CardioVision API."""

import os
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
CLINICAL_DATA_PATH = PROJECT_ROOT / "heart_cleveland_upload.csv"
LOGISTIC_MODEL_PATH = PROJECT_ROOT / "heart_disease_logistic_model.joblib"
RANDOM_FOREST_MODEL_PATH = PROJECT_ROOT / "heart_disease_random_forest.joblib"
ACDC_CHECKPOINT_PATH = PROJECT_ROOT / "acdc_segmentation_best.pth"
ACDC_CONFIG_PATH = PROJECT_ROOT / "acdc_segmentation_config.json"

MAX_UPLOAD_BYTES = 64 * 1024 * 1024
MAX_MRI_PIXELS = 20_000_000
MRI_BATCH_SIZE = 4

DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173,http://127.0.0.1:5173,"
    "http://localhost:3000,http://127.0.0.1:3000"
)
CORS_ORIGINS = tuple(
    origin.strip()
    for origin in os.getenv("CARDIOVISION_CORS_ORIGINS", DEFAULT_CORS_ORIGINS).split(",")
    if origin.strip()
)

FEATURE_NAMES = (
    "age", "sex", "cp", "trestbps", "chol", "fbs", "restecg",
    "thalach", "exang", "oldpeak", "slope", "ca", "thal",
)
CATEGORICAL_FEATURES = ("sex", "cp", "fbs", "restecg", "exang", "slope", "ca", "thal")

# Verified Cleveland meanings paired with the exact integer values present in
# this project's CSV and accepted by the fitted model. `thal` is deliberately
# excluded because this project's 0/1/2 conversion is not documented locally.
CATEGORICAL_OPTIONS = {
    "sex": {"Female": 0, "Male": 1},
    "cp": {
        "Typical angina": 0,
        "Atypical angina": 1,
        "Non-anginal chest pain": 2,
        "Asymptomatic": 3,
    },
    "fbs": {"Not above 120 mg/dL": 0, "Above 120 mg/dL": 1},
    "restecg": {
        "Normal ECG": 0,
        "ST-T wave abnormality": 1,
        "Possible or definite left ventricular hypertrophy": 2,
    },
    "exang": {"No": 0, "Yes": 1},
    "slope": {"Up-sloping": 0, "Flat": 1, "Down-sloping": 2},
    "ca": {"0 major vessels": 0, "1 major vessel": 1, "2 major vessels": 2, "3 major vessels": 3},
}
FIELD_INFO = {
    "age": {"label": "Age", "description": "Patient age.", "units": "years"},
    "sex": {"label": "Sex", "description": "Sex category recorded in the Cleveland data.", "units": None},
    "cp": {"label": "Chest pain category", "description": "Chest pain type reported in the clinical record.", "units": None},
    "trestbps": {"label": "Resting blood pressure", "description": "Blood pressure at rest.", "units": "mmHg"},
    "chol": {"label": "Total cholesterol", "description": "Serum cholesterol measurement.", "units": "mg/dL"},
    "fbs": {"label": "Fasting blood sugar", "description": "Whether fasting blood sugar is above 120 mg/dL.", "units": "mg/dL threshold"},
    "restecg": {"label": "Resting ECG", "description": "Resting electrocardiogram result.", "units": None},
    "thalach": {"label": "Maximum heart rate achieved", "description": "Maximum heart rate recorded during the test.", "units": "bpm"},
    "exang": {"label": "Exercise-induced angina", "description": "Whether angina occurred during exercise testing.", "units": None},
    "oldpeak": {"label": "ST-segment depression", "description": "Exercise-related ST depression relative to rest.", "units": None},
    "slope": {"label": "Exercise ECG ST-segment slope", "description": "Slope category at peak exercise.", "units": None},
    "ca": {"label": "Major vessels", "description": "Number of major vessels recorded as visible by fluoroscopy.", "units": "vessels"},
    "thal": {"label": "Thalium stress-test code", "description": "Local numeric category. Its category meanings are unverified.", "units": None},
}
THAL_MAPPING_STATUS = (
    "Unverified: this CSV and fitted pipeline use numeric values 0, 1, and 2, "
    "but the local source does not establish their medical meanings. Send numeric values only."
)

SEGMENTATION_CLASSES = {
    0: "Background",
    1: "Right ventricle",
    2: "Myocardium",
    3: "Left ventricle",
}
