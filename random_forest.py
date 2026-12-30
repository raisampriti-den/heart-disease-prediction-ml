import pandas as pd
import matplotlib.pyplot as plt
from sklearn.model_selection import train_test_split, GridSearchCV, StratifiedKFold
from sklearn.preprocessing import OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    roc_auc_score,
    ConfusionMatrixDisplay,
    RocCurveDisplay,
)


# 1. Load the dataset
df = pd.read_csv("heart_cleveland_upload.csv")


# 2. Separate independent and dependent variables
X = df.drop("condition", axis=1)
y = df["condition"]


# 3. Define feature groups
numerical_features = [
    "age", "trestbps", "chol", "thalach", "oldpeak", "ca"
]

categorical_features = [
    "sex", "cp", "fbs", "restecg", "exang", "slope", "thal"
]


# 4. Create the preprocessing transformer
preprocessor = ColumnTransformer(
    transformers=[
        ("numerical", "passthrough", numerical_features),
        (
            "categorical",
            OneHotEncoder(handle_unknown="ignore"),
            categorical_features,
        ),
    ]
)


# 5. Split the dataset into training and testing sets
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42,
    stratify=y,
)


# 6. Create the Random Forest pipeline
model_pipeline = Pipeline(
    steps=[
        ("preprocessor", preprocessor),
        (
            "classifier",
            RandomForestClassifier(
                n_estimators=100,
                random_state=42,
                n_jobs=1,
            ),
        ),
    ]
)


# 7. Define the hyperparameter combinations
param_grid = {
    "classifier__n_estimators": [100, 200],
    "classifier__max_depth": [None, 4, 6],
    "classifier__min_samples_split": [2, 5],
    "classifier__min_samples_leaf": [1, 2, 5],
    "classifier__max_features": ["sqrt"],
}


# 8. Create stratified cross-validation
cv = StratifiedKFold(
    n_splits=5,
    shuffle=True,
    random_state=42,
)


# 9. Tune the pipeline using only the training data
grid_search = GridSearchCV(
    estimator=model_pipeline,
    param_grid=param_grid,
    scoring="roc_auc",
    cv=cv,
    n_jobs=1,
    refit=True,
)

grid_search.fit(X_train, y_train)


# 10. Select the best estimator, refitted on all training data
model = grid_search.best_estimator_

print("\n--- Random Forest Tuning Results ---")
print("Best Parameters:")
print(grid_search.best_params_)
print("\nBest Cross-Validation ROC-AUC:")
print(grid_search.best_score_)


# 11. Make predictions on the test data using the tuned model
y_pred = model.predict(X_test)
y_prob = model.predict_proba(X_test)[:, 1]


# 12. Calculate and print model evaluation results
train_accuracy = model.score(X_train, y_train)
test_accuracy = accuracy_score(y_test, y_pred)
roc_auc = roc_auc_score(y_test, y_prob)

print("\n--- Random Forest Results ---")
print("Training Accuracy:", train_accuracy)
print("Testing Accuracy:", test_accuracy)
print("Accuracy Percentage:", test_accuracy * 100)

print("\nClassification Report:")
print(
    classification_report(
        y_test,
        y_pred,
        target_names=["No Disease", "Disease"],
    )
)

cm = confusion_matrix(y_test, y_pred)
print("\nConfusion Matrix:")
print(cm)

print("\nROC-AUC Score:", roc_auc)


# 13. Plot the confusion matrix heatmap
ConfusionMatrixDisplay.from_predictions(
    y_test,
    y_pred,
    display_labels=["No Disease", "Disease"],
    cmap="Blues",
    values_format="d",
)
plt.title("Random Forest - Confusion Matrix")
plt.tight_layout()
plt.show()


# 14. Plot the ROC curve
RocCurveDisplay.from_predictions(
    y_test,
    y_prob,
    name="Random Forest",
)
plt.title("Random Forest - ROC Curve")
plt.tight_layout()
plt.show()


# 15. Plot the 15 most important transformed features
feature_names = model.named_steps["preprocessor"].get_feature_names_out()
feature_importances = model.named_steps["classifier"].feature_importances_

importance_df = pd.DataFrame(
    {
        "Feature": feature_names,
        "Importance": feature_importances,
    }
).sort_values("Importance", ascending=False).head(15)

importance_df = importance_df.sort_values("Importance")
plt.figure(figsize=(10, 7))
plt.barh(importance_df["Feature"], importance_df["Importance"], color="teal")
plt.title("Random Forest - Top 15 Feature Importances")
plt.xlabel("Feature Importance")
plt.ylabel("Transformed Feature")
plt.tight_layout()
plt.show()
