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
features = ["age", "trestbps", "chol", "thalach"]
for column in features:
    plt.figure(figsize=(8, 6))
    sns.histplot(data=df, x=column, kde=True, bins=15, stat='density', color='pink', edgecolor='black')
    sns.kdeplot(data=df, x=column, color='red', linewidth=2)
    plt.title(f'Distribution of {column}')
    plt.xlabel(column)
    plt.ylabel('Frequency')
    plt.show()
    sns.boxplot(data=df, y=column, color='violet', width=0.5)
    plt.title(f'Boxplot of {column}')
    plt.xlabel(column)
    plt.show()
correlation_matrix = df.corr()
print("\nCorrelation matrix:\n", correlation_matrix)
plt.figure(figsize=(10, 8))
sns.heatmap(correlation_matrix, annot=True, cmap='viridis', fmt='.2f', linewidths=0.7, linecolor='black')
plt.title('Correlation Matrix Heatmap')
plt.tight_layout()
plt.show()
    



