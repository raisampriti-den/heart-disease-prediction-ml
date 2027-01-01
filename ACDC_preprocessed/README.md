# ACDC preprocessed data

This directory contains preprocessed HDF5 derivatives, not the original ACDC archive. The local HDF5 files store `image` and `label` arrays, and many also store `scribble` annotations. No original DICOM or NIfTI files were found in this project directory.

The local files have the same aggregate byte size (324,623,234 bytes) and matching sample paths and sizes in the [Kaggle preprocessed ACDC dataset listing](https://www.kaggle.com/datasets/anhoangvo/acdc-dataset). Kaggle lists that copy as MIT, but the ACDC `LICENSE_TERMS.md` specifies CC BY-NC-SA 4.0 and non-commercial scientific research use. Do not rely on the Kaggle listing as permission to relicense the upstream ACDC data.

## Required citation

Bernard O, Lalande A, Zotti C, Cervenansky F, et al. (2018). Deep Learning Techniques for Automatic MRI Cardiac Multi-structures Segmentation and Diagnosis: Is the Problem Solved? IEEE Transactions on Medical Imaging, 37(11), 2514–2525. DOI: 10.1109/TMI.2018.2837502.

The terms file was retrieved from matching public copies of the ACDC terms. The official CREATIS endpoints could not be reached during this review, so verify this copy against the original archive before redistributing the HDF5 derivatives.
