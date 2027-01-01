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

## Cleveland workflow

`eda.py` summarizes the 297-row dataset, checks missing values and duplicate
records, and plots numerical distributions, categorical counts, and feature
relationships. `preprocessing.py` separates the 13 predictors from `condition`
and demonstrates standardization for numerical features and one-hot encoding
for categorical features. The Logistic Regression, Decision Tree, and Random
Forest scripts use the same stratified 80:20 split (`random_state=42`) for
their reported held-out comparisons.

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

## Comprehensive Cardiac Analysis System

The project keeps two independent analysis paths in `cardiac_analysis_app.py`:

- The Cleveland path predicts binary `condition` from the 13 clinical features
  using the saved Logistic Regression pipeline. It also reports held-out
  accuracy and ROC-AUC from the same stratified 80:20 split used by
  `model_training.py`, plus Logistic Regression coefficients.
- The ACDC path performs four-code cardiac structure segmentation using a
  separate 2D U-Net. It does not predict the five ACDC diagnostic groups.

The Cleveland and ACDC datasets do not have matched records or a common target.
The app shows their outputs separately and never averages their probabilities
or creates a combined diagnosis. A tuned Random Forest pipeline is used only if
`heart_disease_random_forest.joblib` exists. The model scripts report their
results but do not currently save separate Decision Tree or Random Forest
pipelines.

### ACDC dataset audit

The local `ACDC_preprocessed` directory contains:

- `ACDC_training_volumes/`: 200 HDF5 volumes for 100 patients (IDs 001–100),
  with two cardiac frames per patient.
- `ACDC_training_slices/`: 1,912 2D HDF5 slices for those 100 patients. Ten
  pairs of files with `(1)` suffixes were byte-identical in the audit.
- `ACDC_testing_volumes/`: 100 HDF5 volumes for 50 patients (IDs 101–150),
  with two frames per patient.

All files opened successfully in the audit. Volume files contain 3D `image`
and `label` arrays; training files also contain `scribble`. Slice files
contain 2D `image`, `label`, and `scribble` arrays. The `label` arrays use
codes 0–3: background, right ventricle cavity, myocardium, and left ventricle
cavity. These are segmentation codes, never diagnostic labels. The files do
not contain patient-level NOR, MINF, DCM, HCM, or ARV labels, so this local copy
does not support training or evaluating a five-class diagnostic classifier.

The supplied HDF5 files have varying in-plane dimensions and slice counts, and
contain no voxel-spacing or orientation metadata. The segmentation pipeline
therefore preserves each stored slice orientation, z-score normalizes each
slice, resizes images to 128 × 128 with bilinear interpolation, and resizes
masks with nearest-neighbor interpolation. Physical-space resampling and
orientation verification cannot be performed from these files.

### Train and evaluate the ACDC segmentation model

First, check that one volume loads and that an untrained U-Net can run inference
without starting training:

```bash
python acdc_training.py --smoke-test
```

To explicitly start training:

```bash
python acdc_training.py --epochs 100 --batch-size 4
```

If a run is interrupted, continue from the most recent completed epoch with:

```bash
python acdc_training.py --epochs 100 --batch-size 4 --resume
```

The script splits the 100 training patient IDs into 80 training and 20
validation patients before expanding them into slices. Both cardiac frames and
all slices for a patient stay in the same split. It keeps patient IDs 101–150
in the separate `ACDC_testing_volumes` folder for final segmentation
evaluation. The script prints patient counts and checks split overlap.

Training uses a compact 2D U-Net, per-slice z-score intensity normalization,
128 × 128 image resizing, nearest-neighbor label resizing, and random flips on
training slices only. The volumes for the 80 training and 20 validation
patients are cached once; the 50 held-out testing patients are not loaded until final
evaluation. On Windows, `num_workers=0` avoids spawn-time copies of the cached
arrays. The script reports CPU and RAM use after each epoch. It combines
foreground-weighted cross-entropy with soft Dice loss, tracks Dice and IoU,
uses early stopping on validation loss, and reports held-out test Dice, IoU,
pixel-space Hausdorff distance, and a pixel confusion matrix. Hausdorff
distances are in pixels because physical spacing is unavailable.

The existing pilot is preserved as `acdc_segmentation_pilot.pth` (with its
config in `acdc_segmentation_pilot_config.json`). The full run writes
`acdc_segmentation_latest.pth` atomically after every epoch for resuming and
`acdc_segmentation_best.pth` separately whenever validation loss improves.
`acdc_segmentation_best_config.json`, a loss plot, and a sample
reference/prediction overlay are also saved. Generated checkpoints and raw
ACDC files are ignored by Git.

### Launch the unified app

Create a virtual environment and install the project requirements:

```bash
python -m venv .venv
```

In Windows PowerShell, activate it with:

```powershell
.\.venv\Scripts\Activate.ps1
```

Then install:

```bash
python -m pip install -r requirements.txt
```

Launch the app from the project folder:

```bash
streamlit run cardiac_analysis_app.py
```

The app has Clinical Analysis, MRI Analysis, and Combined Report modes. MRI
inference accepts an HDF5 volume with a 3D `image` dataset and uses the best
validation checkpoint when available, otherwise the preserved pilot. The
combined view retains separate predictions and confidence values and clearly
indicates when one modality has not been supplied. MRI segmentation confidence
is a model score, not a diagnosis or calibrated clinical confidence.
The clinical form, MRI upload and overlay, and combined report were exercised
with Streamlit AppTest using the saved Logistic Regression model and the final
best ACDC checkpoint. The combined report keeps both results separate.

### Evaluation status and hardware

The saved Logistic Regression pipeline and the two tuned tree models were
evaluated using the same fixed test split:

| Model | Train accuracy | Test accuracy | Test ROC-AUC | Best CV ROC-AUC |
| --- | ---: | ---: | ---: | ---: |
| Logistic Regression | 0.8565 | 0.9000 | 0.9643 | — |
| Decision Tree | 0.8565 | 0.8667 | 0.8945 | 0.8116 |
| Random Forest | 0.8776 | 0.8667 | 0.9598 | 0.8920 |

Decision Tree best parameters were entropy, depth 4, minimum leaf size 5,
and minimum split size 2. Random Forest selected 200 trees, depth 4, minimum
leaf size 5, minimum split size 2, and square-root feature selection. These
are measurements from the existing fixed split and scripts, not clinical
validation.

A 3-epoch CPU pilot produced a best validation checkpoint at epoch 2. Its
pilot held-out results were: Dice 0.6471 / IoU 0.4783 / Hausdorff 56.63 pixels
for label 1; Dice 0.6427 / IoU 0.4735 / Hausdorff 30.22 pixels for label 2;
and Dice 0.8748 / IoU 0.7775 / Hausdorff 23.84 pixels for label 3. These are
pilot results and are separate from the final full-training results below.

The CPU run completed all 100 requested epochs. Its best validation checkpoint
is epoch 97 with validation loss 0.2236. An initial run early-stopped at epoch
60 with its original patience of 10; it was resumed with patience 100 to
complete the requested 100 epochs. The first 16 epochs took about 38
minutes between the epoch-0 and epoch-16 checkpoint timestamps. The two
resumed segments reported 4,297.6 seconds (epochs 17–60, including that
segment's final test pass) and 1,041.3 seconds (epochs 61–100, including the
final test pass). The observed active run segments total about 2 hours 7
minutes; this excludes initial data-loading time and the idle gap between
resume sessions.

The best checkpoint was evaluated on all 50 held-out patients (100 HDF5
volumes). Within each patient, pixel counts are pooled across both cardiac
frames and all slices; Dice and IoU are then macro-averaged across patients.
The table reports mean patient-level metrics:

| Label | Structure | Dice | IoU | Mean 3D Hausdorff |
| --- | --- | ---: | ---: | ---: |
| 0 | Background | 0.9971 | 0.9943 | — |
| 1 | Right ventricle | 0.8437 | 0.7359 | 22.89 voxels |
| 2 | Myocardium | 0.7877 | 0.6516 | 16.68 voxels |
| 3 | Left ventricle | 0.9134 | 0.8417 | 9.79 voxels |

Mean foreground Dice is 0.8483 and mean foreground IoU is 0.7431. Hausdorff
distance is computed in 3D voxel coordinates per HDF5 volume for foreground
classes present in both the reference and prediction, then averaged over
valid volumes (100 per foreground class). No physical voxel spacing is
available, so distances are not in millimetres. `acdc_training.py` also prints
pixel-pooled test metrics on its 128 × 128 model grid; those are a different
aggregation from the patient-level table above.

Six review figures are saved under `acdc_evaluation_outputs/` for patients
101, 110, 120, 130, 140, and 150. The selected foreground-rich slices show the
three structures roughly aligned, with local contour and boundary differences
in some examples. All 50 patient-level records had nonzero Dice for each
foreground class; this does not mean every individual slice contains every
structure. These generated MRI-derived figures and metrics stay local and are
ignored by Git.

The app and training pipeline resize each input slice to 128 × 128 and resize
the predicted mask back to the stored image dimensions. This preserves output
array dimensions but can change in-plane aspect ratio during model inference.
Changing that preprocessing now would make it inconsistent with the trained
checkpoint; a geometry-preserving model would need its own training run and
evaluation plan.

The compact U-Net uses 8 base channels and caches the selected volume arrays
for a training run to avoid reopening HDF5 files for every slice. The pilot
uses batch size 2; the full command defaults to batch size 4.

The audit environment was Windows 11 with Python 3.14.1, 10 physical/16
logical CPUs, 31.6 GB RAM (about 12.2 GB available at audit time), and no
detected CUDA GPU. The 2D model supports CPU execution, but full training may
take a long time on CPU. Batch size 4 is the default; reduce it if memory is
limited. Raw MRI files should remain local and should not be committed to
GitHub.

The active environment has Streamlit 1.58.0 and Pillow 13.0.0; `pip check`
reports that Streamlit requires Pillow below 13. Clinical, MRI-upload, and
combined Streamlit tests passed with the installed versions, so no package
was changed. To resolve the package metadata mismatch if desired, use
`python -m pip install "Pillow<13"` after reviewing that dependency change.

### Dataset attribution

The Cleveland dataset attribution is listed above. The ACDC data source asks
users to cite O. Bernard et al., “Deep Learning Techniques for Automatic MRI
Cardiac Multi-Structures Segmentation and Diagnosis: Is the Problem Solved?”
*IEEE Transactions on Medical Imaging*, 37(11), 2514–2525, 2018,
[doi:10.1109/TMI.2018.2837502](https://doi.org/10.1109/TMI.2018.2837502).
See the [official ACDC challenge site](https://www.creatis.insa-lyon.fr/Challenge/acdc/)
for dataset access and citation requirements.

## Technologies
- Python
- Pandas
- NumPy
- Matplotlib
- Seaborn
- Scikit-learn
- Git and GitHub

## Local FastAPI backend

The independent backend lives in `backend/` and loads the existing saved
Logistic Regression pipeline and best ACDC U-Net checkpoint at startup. It
does not train either model. Supported routes are `GET /health`,
`GET /api/models/info`, `POST /api/clinical/predict`, `POST /api/mri/segment`,
and `POST /api/combined/report`. Interactive request and response schemas are
available from `/docs` after the server starts.

The MRI endpoint accepts `.h5` and `.hdf5` files containing a three-dimensional
`image` dataset. DICOM, NIfTI, JPG, and PNG uploads are not supported. The
clinical endpoint accepts human-readable answers for `sex`, `cp`, `fbs`,
`restecg`, `exang`, `slope`, and `ca`, and also accepts their legacy integer
codes. The API converts either form to the same numeric feature values in the
existing pipeline order. `/api/models/info` provides field labels, descriptions,
units, category options, and the internal mappings. Local `thal` values 0, 1,
and 2 remain numeric because their transformation provenance is not
independently verified; no written `thal` categories are accepted.

The backend checks fitted OneHotEncoder categories against the configured
category-code contract. Numeric `ca` remains in the fitted numerical scaling
branch, and `thal` remains restricted to codes 0, 1, and 2. This avoids needing
the Cleveland CSV at runtime and does not change the model's feature order or
preprocessing. The API schema examples in `/docs` include both readable and
legacy numeric request payloads.

Install only the missing API/test packages into the selected environment:

```bash
python -m pip install "pydantic>=2" fastapi uvicorn python-multipart httpx
```

Run from the project root:

```bash
python -m uvicorn backend.main:app --reload --port 8000
```

Then open `http://localhost:8000/health` or `http://localhost:8000/docs`.
The default CORS allowlist is limited to local Vite origins. Set
`CARDIOVISION_CORS_ORIGINS` to a comma-separated list of exact frontend origins
when integrating another local or deployed frontend; do not use `*` for
production. Uploaded MRI data is processed in a temporary file and deleted
after the request. The API is for research/education only and is not a
diagnostic service.

Run the backend smoke tests after installing the listed dependencies:

```bash
python -m unittest backend.tests.test_api -v
```

### Deploy the backend to Google Cloud Run

The root `Dockerfile` builds only the FastAPI backend and its runtime assets.
The Logistic Regression joblib, ACDC checkpoint, Cleveland CSV, ACDC config,
and `acdc_training.py` must be present in the project root when building. The
`.gcloudignore` explicitly includes those runtime assets in the Cloud Build
source. The raw MRI volumes are not needed for this build and should not be
included.

After installing the Google Cloud CLI and authenticating with an account that
can access project `cardiovision-519515`, check billing and enable the required
APIs:

```powershell
gcloud config set project cardiovision-519515
gcloud billing projects describe cardiovision-519515
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

If billing is disabled, link an existing billing account in Cloud Console
under **Billing > My projects** or with
`gcloud billing projects link cardiovision-519515 --billing-account=EXISTING_BILLING_ACCOUNT_ID`.
Linking billing can incur charges; do not activate a trial or link an account
without approval.

Deploy from the project root to Mumbai (`asia-south1`):

```powershell
gcloud run deploy cardiovision-api `
  --source . `
  --project cardiovision-519515 `
  --region asia-south1 `
  --memory 2Gi `
  --cpu 2 `
  --concurrency 1 `
  --min 0 `
  --max 2 `
  --timeout 300 `
  --no-allow-unauthenticated
```

`--source .` uses Google Cloud Build and the root Dockerfile; Docker Desktop is
not required. The service remains private, scales to zero, and is limited to
two instances with one concurrent request per instance. Do not replace
`--no-allow-unauthenticated` with `--allow-unauthenticated` without an explicit
access-control decision: this API has no application-level authentication.
The default CORS allowlist remains local-only until a production frontend
origin is explicitly configured. CORS is not authentication.

When deployment completes, use the service URL printed by `gcloud` to check
`/health` and `/docs`. The health response should report both saved models as
available.

### Deploy the frontend to Vercel

Configure the Vercel project with root directory `frontend`, framework preset
Vite, build command `npm run build`, and output directory `dist`. Set
`VITE_API_BASE_URL` to the deployed FastAPI backend URL before building. After
the Vercel domain is assigned, add that exact origin to the backend's
`CARDIOVISION_CORS_ORIGINS` variable. The frontend keeps its loopback default
for development only; a production build without `VITE_API_BASE_URL` reports a
configuration error rather than calling localhost.

## Disclaimer
This is an educational machine learning project, not a clinically validated diagnostic tool. Its predictions should not be used for medical decisions.

The dataset is the Cleveland Heart Disease dataset from the UCI Machine
Learning Repository (Janosi, Steinbrunn, Pfisterer & Detrano, 1989), licensed
under CC BY 4.0. See the dataset reference above for the source and DOI.
