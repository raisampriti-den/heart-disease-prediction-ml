"""Streamlit interface for separate Cleveland and ACDC analysis pipelines."""

import io
from pathlib import Path

import joblib
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import streamlit as st
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import train_test_split


PROJECT_FOLDER = Path(__file__).resolve().parent
CLINICAL_DATA_PATH = PROJECT_FOLDER / "heart_cleveland_upload.csv"
LOGISTIC_MODEL_PATH = PROJECT_FOLDER / "heart_disease_logistic_model.joblib"
RANDOM_FOREST_MODEL_PATH = PROJECT_FOLDER / "heart_disease_random_forest.joblib"
ACDC_BEST_MODEL_PATH = PROJECT_FOLDER / "acdc_segmentation_best.pth"
ACDC_PILOT_MODEL_PATH = PROJECT_FOLDER / "acdc_segmentation_pilot.pth"
ACDC_LEGACY_PILOT_PATH = PROJECT_FOLDER / "acdc_segmentation.pth"

FEATURE_NAMES = [
    "age", "sex", "cp", "trestbps", "chol", "fbs", "restecg",
    "thalach", "exang", "oldpeak", "slope", "ca", "thal",
]
CATEGORICAL_FEATURES = [
    "sex", "cp", "fbs", "restecg", "exang", "slope", "ca", "thal",
]
CATEGORY_LABELS = {
    "sex": {
        0: "Female",
        1: "Male",
    },
    "cp": {
        0: "Typical angina",
        1: "Atypical angina",
        2: "Non-anginal chest pain",
        3: "Asymptomatic",
    },
    "fbs": {
        0: "120 mg/dL or below",
        1: "Above 120 mg/dL",
    },
    "restecg": {
        0: "Normal",
        1: "ST-T wave abnormality",
        2: "Left ventricular hypertrophy",
    },
    "exang": {
        0: "No",
        1: "Yes",
    },
    "slope": {
        0: "Up-sloping",
        1: "Flat",
        2: "Down-sloping",
    },
}

@st.cache_data
def load_clinical_data():
    return pd.read_csv(CLINICAL_DATA_PATH)


@st.cache_resource
def load_joblib_model(model_path):
    return joblib.load(model_path)


def render_clinical_analysis():
    st.subheader("Cleveland clinical analysis")
    st.caption(
        "This pathway uses the saved Logistic Regression "
        "preprocessing and model pipeline."
    )

    data = load_clinical_data()

    display_names = {
        "age": "Age (years)",
        "sex": "Sex",
        "cp": "Chest pain type",
        "trestbps": "Resting blood pressure (mmHg)",
        "chol": "Serum cholesterol (mg/dL)",
        "fbs": "Fasting blood sugar",
        "restecg": "Resting ECG",
        "thalach": "Maximum heart rate achieved (bpm)",
        "exang": "Exercise-induced angina",
        "oldpeak": "ST depression (oldpeak)",
        "slope": "Slope of peak exercise ST segment",
        "ca": "Number of major vessels (0–3)",
        "thal": "Thal category",
    }

    with st.form("clinical_form"):
        values = {}
        left, right = st.columns(2)

        for index, feature in enumerate(FEATURE_NAMES):
            column = left if index % 2 == 0 else right
            label = display_names.get(feature, feature)

            if feature in CATEGORICAL_FEATURES:
                categories = sorted(
                    int(value)
                    for value in data[feature].dropna().unique()
                )

                labels = CATEGORY_LABELS.get(feature, {})

                values[feature] = column.selectbox(
                    label,
                    options=categories,
                    format_func=lambda code, labels=labels: (
                        labels.get(int(code), str(int(code)))
                    ),
                    key=f"clinical_{feature}",
                )

            else:
                values[feature] = column.number_input(
                    label,
                    value=float(data[feature].median()),
                    key=f"clinical_{feature}",
                )

        st.caption(
            "Thal uses numerical dataset categories because "
            "their descriptions have not yet been verified."
        )

        st.caption(
            "Use values from actual clinical, ECG, exercise-test, "
            "or fluoroscopy reports. Do not guess medical findings."
        )

        submitted = st.form_submit_button("Run clinical prediction")

    if submitted:
        if not LOGISTIC_MODEL_PATH.exists():
            st.error("The Logistic Regression pipeline is missing.")
            return

        try:
            model = load_joblib_model(str(LOGISTIC_MODEL_PATH))

            patient = pd.DataFrame(
                [[values[name] for name in FEATURE_NAMES]],
                columns=FEATURE_NAMES,
            )

            for feature in CATEGORICAL_FEATURES:
                patient[feature] = pd.to_numeric(
                    patient[feature], errors="raise"
                ).astype("int64")

            numerical_features = [
                name for name in FEATURE_NAMES
                if name not in CATEGORICAL_FEATURES
            ]

            for feature in numerical_features:
                patient[feature] = pd.to_numeric(
                    patient[feature], errors="raise"
                ).astype("float64")

            patient = patient[FEATURE_NAMES]

            prediction = int(model.predict(patient)[0])
            probability = float(model.predict_proba(patient)[0, 1])

            result = {
                "prediction": prediction,
                "probability": probability,
                "input": patient.iloc[0].to_dict(),
            }

            st.session_state["clinical_result"] = result

        except Exception as error:
            st.error(f"Could not run the clinical model: {error}")

    result = st.session_state.get("clinical_result")

    if result:
        label = (
            "No Heart Disease"
            if result["prediction"] == 0
            else "Heart Disease"
        )

        st.success(f"Clinical model prediction: {label}")

        st.metric("Predicted class", result["prediction"])

        st.metric(
            "Model-estimated probability of class 1",
            f"{result['probability']:.2%}",
        )

        st.caption(
            "This probability is not a clinically calibrated "
            "personal risk estimate."
        )

        st.write("Input features used:")

        st.dataframe(
            pd.DataFrame([result["input"]]),
            hide_index=True,
            width="stretch",
        )

        show_clinical_explanations(result["input"])

def show_clinical_explanations(input_values):
    try:
        logistic_model = load_joblib_model(str(LOGISTIC_MODEL_PATH))
        clinical_data = load_clinical_data()
        X = clinical_data.drop(columns=["condition"])
        y = clinical_data["condition"]
        _, X_test, _, y_test = train_test_split(
            X,
            y,
            test_size=0.2,
            random_state=42,
            stratify=y,
        )
        test_predictions = logistic_model.predict(X_test)
        test_probabilities = logistic_model.predict_proba(X_test)[:, 1]
        test_accuracy = accuracy_score(y_test, test_predictions)
        test_roc_auc = roc_auc_score(y_test, test_probabilities)
        st.markdown("**Saved Logistic Regression held-out evaluation**")
        metric_left, metric_right = st.columns(2)
        metric_left.metric("Test accuracy", f"{test_accuracy:.2%}")
        metric_right.metric("Test ROC-AUC", f"{test_roc_auc:.4f}")
        st.caption("Computed on the existing stratified 80:20 split (random_state=42); this does not retrain the model.")

        preprocessor = logistic_model.named_steps["preprocessor"]
        classifier = logistic_model.named_steps["classifier"]
        feature_names = preprocessor.get_feature_names_out()
        coefficients = classifier.coef_[0]
        coefficient_table = pd.DataFrame({"Feature": feature_names, "Coefficient": coefficients})
        coefficient_table["Absolute coefficient"] = coefficient_table["Coefficient"].abs()
        coefficient_table = coefficient_table.sort_values("Absolute coefficient", ascending=False).head(10)
        st.markdown("**Logistic Regression coefficient interpretation**")
        st.caption("Positive coefficients increase the model's class-1 log-odds; negative coefficients decrease them, conditional on the other model inputs.")
        st.dataframe(coefficient_table, hide_index=True, width="stretch")
    except Exception as error:
        st.info(f"Coefficient explanation is unavailable: {error}")

    if RANDOM_FOREST_MODEL_PATH.exists():
        try:
            forest_model = load_joblib_model(str(RANDOM_FOREST_MODEL_PATH))
            forest_prediction = int(forest_model.predict(pd.DataFrame([input_values], columns=FEATURE_NAMES))[0])
            forest_probability = float(forest_model.predict_proba(pd.DataFrame([input_values], columns=FEATURE_NAMES))[0, 1])
            forest_label = "No Heart Disease" if forest_prediction == 0 else "Heart Disease"
            st.markdown("**Saved Random Forest result**")
            st.write(f"Prediction: {forest_label} (class {forest_prediction})")
            st.write(f"Model-estimated probability of class 1: {forest_probability:.2%}")
            forest_classifier = forest_model.named_steps["classifier"]
            forest_names = forest_model.named_steps["preprocessor"].get_feature_names_out()
            importance = pd.DataFrame({"Feature": forest_names, "Importance": forest_classifier.feature_importances_})
            st.dataframe(importance.sort_values("Importance", ascending=False).head(10), hide_index=True, width="stretch")
        except Exception as error:
            st.warning(f"A Random Forest model file exists but could not be used: {error}")
    else:
        st.caption("No saved tuned Random Forest pipeline was found; its result and feature importance are unavailable.")


def load_acdc_model():
    import torch
    from acdc_training import UNet2D

    checkpoint_path = next(
        (
            path
            for path in (
                ACDC_BEST_MODEL_PATH,
                ACDC_PILOT_MODEL_PATH,
                ACDC_LEGACY_PILOT_PATH,
            )
            if path.exists()
        ),
        None,
    )
    if checkpoint_path is None:
        raise FileNotFoundError("No ACDC pilot or best checkpoint is available.")
    checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=True)
    config = checkpoint.get("config", {})
    model = UNet2D(num_classes=int(config.get("num_classes", 4)))
    model.load_state_dict(checkpoint["state_dict"])
    model.eval()
    return model, config, checkpoint_path


def segment_uploaded_volume(uploaded_file):
    import h5py
    import torch
    from torch.nn import functional as functional
    from acdc_training import preprocess_slice

    with h5py.File(io.BytesIO(uploaded_file.getvalue()), "r") as h5_file:
        if "image" not in h5_file:
            raise ValueError("The HDF5 file must contain an `image` dataset.")
        volume = np.asarray(h5_file["image"], dtype=np.float32)

    if volume.ndim != 3:
        raise ValueError(f"Expected a 3D volume (slices, height, width), received shape {volume.shape}.")
    model, config, checkpoint_path = load_acdc_model()
    predictions: list[torch.Tensor] = []
    confidence_values = []
    with torch.no_grad():
        for start in range(0, volume.shape[0], 4):
            slices = volume[start:start + 4]
            preprocessed_slices: list[torch.Tensor] = []
            for slice_image in slices:
                processed_slice = preprocess_slice(slice_image)
                if isinstance(processed_slice, tuple):
                    raise TypeError("MRI-only preprocessing unexpectedly returned a label tensor.")
                preprocessed_slices.append(processed_slice)
            batch = torch.stack(preprocessed_slices)
            probabilities = torch.softmax(model(batch), dim=1)
            confidence, predicted = probabilities.max(dim=1)
            confidence_values.extend(confidence.mean(dim=(1, 2)).tolist())
            predictions.append(predicted.cpu())

    predicted_volume = torch.cat(predictions, dim=0)[:, None].float()
    predicted_volume = functional.interpolate(
        predicted_volume,
        size=volume.shape[1:],
        mode="nearest",
    )[:, 0].byte().numpy()
    return (
        volume,
        predicted_volume,
        float(np.mean(confidence_values)),
        config,
        checkpoint_path,
    )


def render_mri_analysis():
    st.subheader("ACDC MRI segmentation")
    st.caption("This pathway segments stored HDF5 MRI volumes. It does not diagnose NOR, MINF, DCM, HCM, or ARV.")
    if not any(path.exists() for path in (ACDC_BEST_MODEL_PATH, ACDC_PILOT_MODEL_PATH, ACDC_LEGACY_PILOT_PATH)):
        st.info("No trained ACDC segmentation checkpoint is available yet. Run `python acdc_training.py` after reviewing its patient split and training settings.")
        uploaded_file = st.file_uploader("Upload an ACDC-style HDF5 volume", type=["h5", "hdf5"], key="mri_upload")
        if uploaded_file:
            st.caption("The upload is ready; segmentation requires an ACDC pilot or best checkpoint.")
        return

    uploaded_file = st.file_uploader("Upload an HDF5 cardiac MRI volume with an `image` dataset", type=["h5", "hdf5"], key="mri_upload")
    if uploaded_file is None:
        return

    try:
        volume, predicted_volume, mean_confidence, config, checkpoint_path = segment_uploaded_volume(uploaded_file)
        slice_index = st.slider("MRI slice", min_value=0, max_value=volume.shape[0] - 1, value=volume.shape[0] // 2)
        figure, axes = plt.subplots(1, 2, figsize=(10, 5))
        axes[0].imshow(volume[slice_index], cmap="gray")
        axes[0].set_title("Uploaded MRI")
        axes[1].imshow(volume[slice_index], cmap="gray")
        axes[1].imshow(predicted_volume[slice_index], alpha=0.5, vmin=0, vmax=3, cmap="viridis")
        axes[1].set_title("Predicted segmentation labels 0–3")
        for axis in axes:
            axis.axis("off")
        figure.tight_layout()
        st.pyplot(figure)
        plt.close(figure)
        st.metric("Mean maximum per-pixel softmax confidence", f"{mean_confidence:.2%}")
        st.caption("This is model confidence, not a diagnosis or calibrated clinical confidence. No physical voxel spacing is available in the supplied files.")
        st.write("Predicted segmentation codes:", sorted(np.unique(predicted_volume).tolist()))
        st.caption(f"Checkpoint used: {checkpoint_path.name}")
        st.write("Segmentation label map:", config.get("class_mapping", {
            "0": "background",
            "1": "right ventricle cavity",
            "2": "myocardium",
            "3": "left ventricle cavity",
        }))
        st.session_state["mri_result"] = {
            "shape": tuple(volume.shape),
            "mean_confidence": mean_confidence,
            "codes": sorted(np.unique(predicted_volume).tolist()),
            "config": config,
        }
    except Exception as error:
        st.error(f"Could not process this MRI volume: {error}")


def render_combined_report():
    st.subheader("Combined report")
    st.info("The Cleveland and ACDC datasets do not contain matched patient records or shared outcome labels. Their outputs remain separate and are not combined into a single diagnosis or risk score.")
    clinical = st.session_state.get("clinical_result")
    mri = st.session_state.get("mri_result")
    if clinical:
        clinical_label = "No Heart Disease" if clinical["prediction"] == 0 else "Heart Disease"
        st.markdown("**Cleveland clinical result**")
        st.write(f"Prediction: {clinical_label} (class {clinical['prediction']})")
        st.write(f"Class-1 probability: {clinical['probability']:.2%}")
    else:
        st.write("Cleveland clinical result: no clinical input has been submitted in this session.")

    if mri:
        st.markdown("**ACDC MRI result**")
        st.write(f"Segmentation volume shape: {mri['shape']}")
        st.write(f"Mean maximum per-pixel softmax confidence: {mri['mean_confidence']:.2%}")
        st.write(f"Predicted segmentation codes: {mri['codes']}")
    else:
        st.write("ACDC MRI result: no MRI segmentation has been completed in this session.")


def main():
    st.set_page_config(page_title="Cardiac Analysis System", layout="wide")
    st.title("Cardiac Analysis System")
    st.write("Separate clinical prediction and cardiac MRI segmentation workflows.")
    mode = st.sidebar.radio(
        "Input mode",
        ["Clinical Analysis", "MRI Analysis", "Combined Report"],
    )

    if mode == "Clinical Analysis":
        render_clinical_analysis()
    elif mode == "MRI Analysis":
        render_mri_analysis()
    else:
        render_clinical_analysis()
        st.divider()
        render_mri_analysis()
        st.divider()
        render_combined_report()

    st.divider()
    st.caption("Educational project only. Neither output is clinically validated or intended for medical decisions.")


if __name__ == "__main__":
    main()
