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

