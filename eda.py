import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
import os
df = pd.read_csv("heart_cleveland_upload.csv")
print(df.head())
print("\ndataframe shape:", df.shape)
df.info()
print("\ndataframe description:", df.describe())
print("\nmissing values:", df.isnull().sum())
print("\nTarget distribution:", df['condition'].value_counts())
print("\nTarget percentages:", df['condition'].value_counts(normalize=True)*100)
print("\nNumber of duplicates:", df.duplicated().sum())
features = ["age", "trestbps", "chol", "thalach", "oldpeak"]
for column in features:
    plt.figure(figsize=(8, 6))
    sns.histplot(data=df, x=column, bins=15, stat='density', color='pink', edgecolor='black')
    sns.kdeplot(data=df, x=column, color='red', linewidth=2)
    plt.title(f'Distribution of {column}')
    plt.xlabel(column)
    plt.ylabel('Density')
    plt.show(block=True)
    plt.figure(figsize=(8, 6))
    sns.boxplot(data=df, y=column, color='violet', width=0.5)
    plt.title(f'Boxplot of {column}')
    plt.ylabel(column)
    plt.show(block=True)
correlation_matrix = df.corr()
print("\nCorrelation matrix:\n", correlation_matrix)
plt.figure(figsize=(10, 8))
sns.heatmap(correlation_matrix, annot=True, cmap='viridis', fmt='.2f', linewidths=0.7, linecolor='black')
plt.title('Correlation Matrix Heatmap')
plt.tight_layout()
plt.show(block=True)
numerical_features = ["age","trestbps","chol","thalach","oldpeak"]
for column in numerical_features:

    plt.figure(figsize=(8, 6))

    sns.boxplot(data=df, x="condition", y=column, palette="Set3")

    plt.title(f"{column} vs Heart Disease Condition")
    plt.xlabel("Condition (0 = No Disease, 1 = Disease)")
    plt.ylabel(column)

    plt.tight_layout()
    plt.show(block=True)

categorical_features = [
    "sex",
    "cp",
    "fbs",
    "restecg",
    "exang",
    "slope",
    "ca",
    "thal"
]

for column in categorical_features:

    plt.figure(figsize=(8, 6))

    sns.countplot(
        data=df,
        x=column,
        hue="condition",
        hue_order=[0, 1],
        palette="Set2"
    )

    plt.title(f"{column} vs Heart Disease Condition")
    plt.xlabel(column)
    plt.ylabel("Number of Patients")

    plt.legend(
        title="Heart Disease",
        labels=["No Disease", "Disease"]
    )

    plt.tight_layout()
    plt.show(block=True)

print("\nData Types:")
print(df.dtypes)
categorical_features = [
    "sex",
    "cp",
    "fbs",
    "restecg",
    "exang",
    "slope",
    "ca",
    "thal"
]
for column in categorical_features:
    print(f"\nUnique values in {column}:")
    print(sorted(df[column].unique()))
