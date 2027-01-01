"""Pydantic request and response schemas for the API."""

from typing import Annotated, Any

from pydantic import BaseModel, ConfigDict, Field, StrictFloat, StrictInt, StrictStr


CategoryAnswer = StrictInt | StrictStr
FiniteNumber = Annotated[StrictInt | StrictFloat, Field(allow_inf_nan=False)]

HUMAN_READABLE_EXAMPLE = {
    "age": 55,
    "sex": "Male",
    "cp": "Typical angina",
    "trestbps": 140,
    "chol": 230,
    "fbs": "Not above 120 mg/dL",
    "restecg": "Normal ECG",
    "thalach": 150,
    "exang": "No",
    "oldpeak": 1.5,
    "slope": "Flat",
    "ca": "0 major vessels",
    "thal": 1,
}
NUMERIC_COMPATIBILITY_EXAMPLE = {
    "age": 55,
    "sex": 1,
    "cp": 0,
    "trestbps": 140,
    "chol": 230,
    "fbs": 0,
    "restecg": 0,
    "thalach": 150,
    "exang": 0,
    "oldpeak": 1.5,
    "slope": 1,
    "ca": 0,
    "thal": 1,
}


class ClinicalInput(BaseModel):
    """Readable categorical answers or legacy integer codes in model feature order."""

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={"examples": [HUMAN_READABLE_EXAMPLE, NUMERIC_COMPATIBILITY_EXAMPLE]},
    )

    age: FiniteNumber = Field(description="Age in years.")
    sex: CategoryAnswer = Field(description="Choose Female or Male, or send the legacy integer code 0 or 1.")
    cp: CategoryAnswer = Field(description="Choose a written chest-pain category, or send the legacy integer code 0 to 3.")
    trestbps: FiniteNumber = Field(description="Resting blood pressure in mmHg.")
    chol: FiniteNumber = Field(description="Total cholesterol in mg/dL.")
    fbs: CategoryAnswer = Field(description="Choose a written fasting blood sugar answer, or send 0 or 1.")
    restecg: CategoryAnswer = Field(description="Choose a written resting ECG result, or send 0, 1, or 2.")
    thalach: FiniteNumber = Field(description="Maximum heart rate achieved, in beats per minute.")
    exang: CategoryAnswer = Field(description="Choose No or Yes, or send the legacy integer code 0 or 1.")
    oldpeak: FiniteNumber = Field(description="ST-segment depression value.")
    slope: CategoryAnswer = Field(description="Choose a written slope category, or send 0, 1, or 2.")
    ca: CategoryAnswer = Field(description="Choose the major-vessel count, or send the legacy integer code 0 to 3.")
    thal: StrictInt = Field(description="Local integer code 0, 1, or 2 only. Medical meanings are unverified; descriptions are not accepted.")


class ClinicalPrediction(BaseModel):
    predicted_class: int
    class_label: str
    class_1_probability: float = Field(ge=0, le=1)
    model_name: str
    input_validation: str
    feature_order: list[str]
    disclaimer: str


class ErrorResponse(BaseModel):
    detail: Any
