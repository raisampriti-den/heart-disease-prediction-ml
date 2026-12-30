# Heart Disease Prediction Using Machine Learning

## Overview
This project explores the application of machine learning techniques to predict the presence of heart disease using clinical patient data.

The project is being developed incrementally, beginning with Exploratory Data Analysis (EDA), followed by data preprocessing, model development and evaluation.

## Dataset
- **Source:** UCI Machine Learning Repository
- **Dataset:** Heart Disease (Cleveland)
- **Observations:** 297
- **Features:** 13
- **Target variable:** `condition`
- **Classification:** Binary (0 = No disease, 1 = Disease)

Dataset reference:

Janosi, Steinbrunn, Pfisterer & Detrano (1989). Heart Disease Dataset. UCI Machine Learning Repository.

https://doi.org/10.24432/C52P4X

Dataset licence: CC BY 4.0.

## Predictive System

The Logistic Regression model is saved as a fitted scikit-learn pipeline. It
contains both the preprocessing transformer and the classifier, so the
predictive system applies the same transformations automatically.

### Train the Logistic Regression model

From the project folder, run:

```bash
python model_training.py
```

This fits the model using the existing training split, prints the existing
evaluation results and saves `heart_disease_logistic_model.joblib` in the
project folder.

### Run the interactive prediction system

After training, run:

```bash
python predictive_system.py
```

The command-line system asks for these 13 values in order:

1. `age`
2. `sex`
3. `cp`
4. `trestbps`
5. `chol`
6. `fbs`
7. `restecg`
8. `thalach`
9. `exang`
10. `oldpeak`
11. `slope`
12. `ca`
13. `thal`

For categorical inputs, the program displays and checks the codes found in
`heart_cleveland_upload.csv`. In this project dataset the codes include
`sex` (0, 1), `cp` (0, 1, 2, 3), `fbs` (0, 1), `restecg` (0, 1, 2),
`exang` (0, 1), `slope` (0, 1, 2), `ca` (0, 1, 2, 3), and `thal` (0, 1, 2).
The target `condition` is not entered; it is 0 for no disease and 1 for
disease in the dataset.

The output includes the predicted class, a human-readable prediction, and the
model-estimated probability for class 1. That probability is not a clinically
calibrated personal risk estimate.

## Technologies
- Python
- Pandas
- NumPy
- Matplotlib
- Seaborn
- Scikit-learn
- Git and GitHub

## Disclaimer
This is an educational machine learning project, not a clinically validated diagnostic tool. Its predictions should not be used for medical decisions.

The dataset is the Cleveland Heart Disease dataset from the UCI Machine
Learning Repository (Janosi, Steinbrunn, Pfisterer & Detrano, 1989), licensed
under CC BY 4.0. See the dataset reference above for the source and DOI.
