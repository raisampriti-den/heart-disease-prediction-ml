import argparse
from pathlib import Path

import joblib
import numpy as np
import pandas as pd


# 1. Set the project files and the original input feature order
PROJECT_FOLDER = Path(__file__).resolve().parent
MODEL_PATH = PROJECT_FOLDER / "heart_disease_logistic_model.joblib"
DATASET_PATH = PROJECT_FOLDER / "heart_cleveland_upload.csv"

FEATURE_NAMES = [
    "age",
    "sex",
    "cp",
    "trestbps",
    "chol",
    "fbs",
    "restecg",
    "thalach",
    "exang",
    "oldpeak",
    "slope",
    "ca",
    "thal",
]

CATEGORICAL_FEATURES = {
    "sex", "cp", "fbs", "restecg", "exang", "slope", "ca", "thal"
}


# 2. Read feature category codes from this project's dataset
def load_category_values(dataset_path):
    dataset = pd.read_csv(dataset_path)
    return {
        feature: sorted(dataset[feature].dropna().unique().tolist())
        for feature in CATEGORICAL_FEATURES
    }


# 3. Request and validate one feature value
def prompt_for_value(feature_name, allowed_categories):
    while True:
        if feature_name in CATEGORICAL_FEATURES:
            accepted_codes = ", ".join(
                f"{value:g}" for value in allowed_categories[feature_name]
            )
            response = input(
                f"Enter {feature_name} (accepted category codes: "
                f"{accepted_codes}): "
            ).strip()
        else:
            response = input(f"Enter {feature_name}: ").strip()

        if not response:
            print("A value is required. Please try again.")
            continue

        try:
            value = float(response)
        except ValueError:
            print("Please enter a numeric value.")
            continue

        if not np.isfinite(value):
            print("Please enter a finite numeric value.")
            continue

        if feature_name in CATEGORICAL_FEATURES:
            if value not in allowed_categories[feature_name]:
                accepted_codes = ", ".join(
                    f"{code:g}" for code in allowed_categories[feature_name]
                )
                print(f"Invalid code. Accepted values for {feature_name}: {accepted_codes}")
                continue
            if value.is_integer():
                return int(value)

        return value


# 4. Collect one complete patient record in the required order
def collect_patient_record(allowed_categories):
    print("\nEnter the patient's 13 feature values.")
    values = []
    for feature_name in FEATURE_NAMES:
        values.append(prompt_for_value(feature_name, allowed_categories))
    return values


# 5. Prepare the values and predict with the saved pipeline
def predict_patient(model, values):
    if len(values) != len(FEATURE_NAMES):
        raise ValueError(f"Exactly {len(FEATURE_NAMES)} feature values are required.")

    patient_array = np.array(values).reshape(1, -1)
    patient_data = pd.DataFrame(patient_array, columns=FEATURE_NAMES)

    prediction = int(model.predict(patient_data)[0])
    probability = float(model.predict_proba(patient_data)[0, 1])

    if prediction not in (0, 1):
        raise ValueError(f"Unexpected predicted class: {prediction}")
    if not 0 <= probability <= 1:
        raise ValueError(f"Unexpected predicted probability: {probability}")

    return prediction, probability, patient_data.shape


# 6. Test the saved model against the first record in the CSV
def run_self_test(model):
    dataset = pd.read_csv(DATASET_PATH)
    if dataset.empty:
        raise ValueError("The dataset does not contain any patient records.")

    first_record = dataset.iloc[0]
    sample_features = first_record[FEATURE_NAMES]
    actual_condition = int(first_record["condition"])
    values = sample_features.tolist()

    prediction, probability, input_shape = predict_patient(model, values)
    matches_actual = prediction == actual_condition

    print("\n=== Predictive System Self-Test ===")
    print("Input feature values (CSV row index 0):")
    print(sample_features.to_dict())
    print(f"Number of input features: {len(values)}")
    print(f"Input DataFrame shape: {input_shape}")
    print(f"Actual condition from CSV: {actual_condition}")
    print(f"Predicted numerical class: {prediction}")
    if prediction == 0:
        print("Prediction: No Heart Disease")
    else:
        print("Prediction: Heart Disease")
    print(f"Model-estimated probability of class 1: {probability:.2%}")
    print(f"Prediction matches CSV label: {matches_actual}")


# 7. Run the self-test or interactive prediction system
def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Predict heart disease from patient feature values."
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="test the saved model using the first record in the project CSV",
    )
    args = parser.parse_args(argv)

    if not MODEL_PATH.exists():
        print(
            "Saved model not found. Run 'python model_training.py' first "
            "to train and save the Logistic Regression model."
        )
        return

    if not DATASET_PATH.exists():
        print(f"Dataset not found: {DATASET_PATH}")
        return

    try:
        model = joblib.load(MODEL_PATH)
        print(f"Loaded saved model: {MODEL_PATH.name}")
    except Exception as error:
        print(f"Could not load the saved model: {error}")
        return

    if args.self_test:
        try:
            run_self_test(model)
        except Exception as error:
            print(f"Self-test failed: {error}")
        return

    try:
        allowed_categories = load_category_values(DATASET_PATH)
    except Exception as error:
        print(f"Could not load dataset category values: {error}")
        return

    print("\n=== Heart Disease Prediction System ===")
    while True:
        try:
            values = collect_patient_record(allowed_categories)
            prediction, probability, input_shape = predict_patient(model, values)
            print(f"\nInput DataFrame shape: {input_shape}")
            print(f"Predicted numerical class: {prediction}")
            if prediction == 0:
                print("Prediction: No Heart Disease")
            else:
                print("Prediction: Heart Disease")
            print(
                "Model-estimated probability of class 1: "
                f"{probability:.2%}"
            )
            print(
                "This probability is not a clinically calibrated personal "
                "risk estimate."
            )
        except (EOFError, KeyboardInterrupt):
            print("\nExiting the prediction system.")
            return
        except Exception as error:
            print(f"Could not generate a prediction: {error}")

        while True:
            again = input("\nEnter another patient record? (Y/N): ").strip().upper()
            if again in {"Y", "N"}:
                break
            print("Please enter Y to continue or N to exit.")

        if again == "N":
            print("Exiting the prediction system.")
            break


if __name__ == "__main__":
    main()
