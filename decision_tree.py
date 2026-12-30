
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.model_selection import (
    train_test_split,
    GridSearchCV,
    StratifiedKFold
)
from sklearn.preprocessing import OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeClassifier, plot_tree
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    ConfusionMatrixDisplay,
    roc_auc_score,
    RocCurveDisplay
)


# 1. Load the dataset

df = pd.read_csv("heart_cleveland_upload.csv")


# 2. Separate independent and dependent variables

X = df.drop("condition", axis=1)
y = df["condition"]


# 3. Define feature groups

numerical_features = [
    "age", "trestbps", "chol",
    "thalach", "oldpeak", "ca"
]

categorical_features = [
    "sex", "cp", "fbs", "restecg",
    "exang", "slope", "thal"
]


# 4. Create the preprocessing transformer

# Decision Trees do not require feature scaling.
# Numerical features are passed through unchanged.

preprocessor = ColumnTransformer(
    transformers=[
        ("numerical", "passthrough", numerical_features),
        ("categorical", OneHotEncoder(handle_unknown="ignore"),
         categorical_features)
    ]
)


# 5. Split the dataset

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.2,
    random_state=42,
    stratify=y
)



# 6. Create the Decision Tree Pipeline

model_pipeline = Pipeline(
    steps=[
        ("preprocessor", preprocessor),
        ("classifier", DecisionTreeClassifier(random_state=42))
    ]
)


# 7. Define hyperparameter combinations

param_grid = {
    "classifier__criterion": ["gini", "entropy"],
    "classifier__max_depth": [2, 3, 4, 5, None],
    "classifier__min_samples_split": [2, 5, 10],
    "classifier__min_samples_leaf": [1, 2, 5, 10]
}


# 8. Create stratified cross-validation

cv = StratifiedKFold(
    n_splits=5,
    shuffle=True,
    random_state=42
)


# 9. Initialise GridSearchCV

grid_search = GridSearchCV(
    estimator=model_pipeline,
    param_grid=param_grid,
    scoring="roc_auc",
    cv=cv,
    n_jobs=1,
    refit=True
)


# 10. Fit GridSearchCV on training data

grid_search.fit(X_train, y_train)


# 11. Select the best model

model = grid_search.best_estimator_


# 12. Display tuning results

print("\n--- Hyperparameter Tuning Results ---")

print("Best Parameters:")
print(grid_search.best_params_)

print("\nBest Cross-Validation ROC-AUC:")
print(grid_search.best_score_)


# GridSearchCV refits the best estimator on all of X_train and y_train.


# 13. Make predictions

y_pred = model.predict(X_test)


# 14. Calculate training and testing accuracy

train_accuracy = model.score(X_train, y_train)
test_accuracy = accuracy_score(y_test, y_pred)

print("\n--- Decision Tree Results ---")

print("Training Accuracy:", train_accuracy)
print("Testing Accuracy:", test_accuracy)


# 15. Classification Report

print("\nClassification Report:")

print(
    classification_report(
        y_test,
        y_pred,
        target_names=["No Disease", "Disease"]
    )
)


# 16. Confusion Matrix

cm = confusion_matrix(y_test, y_pred)

print("\nConfusion Matrix:")
print(cm)


# 17. ROC-AUC Score

y_prob = model.predict_proba(X_test)[:, 1]

roc_auc = roc_auc_score(y_test, y_prob)

print("\nROC-AUC Score:", roc_auc)


# 18. Confusion Matrix Visualization

ConfusionMatrixDisplay.from_predictions(
    y_test,
    y_pred,
    display_labels=["No Disease", "Disease"],
    cmap="Blues"
)

plt.title("Decision Tree - Confusion Matrix")
plt.tight_layout()
plt.show()


# 19. ROC Curve Visualization

RocCurveDisplay.from_predictions(
    y_test,
    y_prob,
    name="Decision Tree"
)

plt.title("Decision Tree - ROC Curve")
plt.tight_layout()
plt.show()
# 20. Decision Tree Visualization

feature_names = model.named_steps[
    "preprocessor"
].get_feature_names_out()

tree_classifier = model.named_steps["classifier"]

plt.figure(figsize=(22, 12))

plot_tree(
    tree_classifier,
    feature_names=feature_names,
    class_names=["No Disease", "Disease"],
    filled=True,
    rounded=True,
    max_depth=3,
    fontsize=8
)

plt.title("Decision Tree Classification")
plt.tight_layout()
plt.show()
