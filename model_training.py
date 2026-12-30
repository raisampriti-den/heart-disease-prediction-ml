import pandas as pd
import joblib
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    roc_auc_score
)
import matplotlib.pyplot as plt

from sklearn.metrics import (
    ConfusionMatrixDisplay,
    RocCurveDisplay
)
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LogisticRegression
df = pd.read_csv("heart_cleveland_upload.csv")
X = df.drop("condition", axis=1)
y = df["condition"]
numerical_features = [
    "age", "trestbps", "chol",
    "thalach", "oldpeak", "ca"
]

categorical_features = [
    "sex", "cp", "fbs", "restecg",
    "exang", "slope", "thal"
]
numerical_pipeline = Pipeline(
    steps=[
        ("scaler", StandardScaler())
    ]
)
categorical_pipeline = Pipeline(
    steps=[
        ("one_hot_encoder", OneHotEncoder(drop="first"))
    ]
)
preprocessor = ColumnTransformer(
    transformers=[
        ("numerical", numerical_pipeline, numerical_features),
        ("categorical", categorical_pipeline, categorical_features)
    ]
)
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42,
    stratify=y
)
model = Pipeline(
    steps=[
        ("preprocessor", preprocessor),
        ("classifier", LogisticRegression(max_iter=1000))
    ]
)
model.fit(X_train, y_train)
joblib.dump(model, "heart_disease_logistic_model.joblib")
print("Saved fitted Logistic Regression pipeline to heart_disease_logistic_model.joblib")
y_pred = model.predict(X_test)
# 11. Display model results

print("\nModel training completed!")

print("Number of predictions:", len(y_pred))

print("\nPredicted outcomes:")
print(y_pred)

print("\nActual outcomes:")
print(y_test.values)
accuracy = accuracy_score(y_test, y_pred)

print("\n--- Model Evaluation ---")
print("Accuracy:", accuracy)
print("Accuracy percentage:", accuracy * 100)


# Classification Report
print("\nClassification Report:")

print(
    classification_report(
        y_test,
        y_pred,
        target_names=["No Disease", "Disease"]
    )
) # type: ignore
# Confusion Matrix

print("\nConfusion Matrix:")

cm = confusion_matrix(y_test, y_pred)

print(cm)


# ROC-AUC Score

y_prob = model.predict_proba(X_test)[:, 1]

roc_auc = roc_auc_score(y_test, y_prob)

print("\nROC-AUC Score:", roc_auc)
# 13. Confusion Matrix Visualization

ConfusionMatrixDisplay.from_predictions(
    y_test,
    y_pred,
    display_labels=["No Disease", "Disease"],
    cmap="Blues"
)

plt.title("Logistic Regression - Confusion Matrix")
plt.tight_layout()
plt.show()


# 14. ROC Curve Visualization

RocCurveDisplay.from_predictions(
    y_test,
    y_prob,
    name="Logistic Regression"
)

plt.title("Logistic Regression - ROC Curve")
plt.tight_layout()
plt.show()
# 15. Logistic Regression Coefficient Analysis

# Extract feature names
feature_names = model.named_steps["preprocessor"].get_feature_names_out()

# Extract model coefficients
coefficients = model.named_steps["classifier"].coef_[0]

# Create a DataFrame
coefficient_df = pd.DataFrame({
    "Feature": feature_names,
    "Coefficient": coefficients
})

# Calculate absolute coefficient values
coefficient_df["Absolute_Coefficient"] = (
    coefficient_df["Coefficient"].abs()
)

# Sort features by coefficient magnitude
coefficient_df = coefficient_df.sort_values(
    by="Absolute_Coefficient",
    ascending=False
)

print("\n--- Logistic Regression Coefficients ---")

print(coefficient_df.to_string(index=False))
