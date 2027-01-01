"""HDF5 MRI segmentation using the existing ACDC U-Net and preprocessing."""

import base64
import io
from typing import Any

import numpy as np

from backend.configuration import MAX_MRI_PIXELS, MRI_BATCH_SIZE, SEGMENTATION_CLASSES


def validate_hdf5_volume(path: str) -> np.ndarray:
    """Read and validate the expected ACDC-style HDF5 image volume."""
    import h5py

    try:
        with h5py.File(path, "r") as h5_file:
            if "image" not in h5_file:
                raise ValueError("HDF5 input must contain an `image` dataset.")
            image_dataset = h5_file["image"]
            if not isinstance(image_dataset, h5py.Dataset):
                raise ValueError("HDF5 input must contain an `image` dataset.")
            shape = image_dataset.shape
            if len(shape) != 3 or any(int(dimension) <= 0 for dimension in shape):
                raise ValueError("The `image` dataset must be a non-empty (slices, height, width) volume.")
            if int(np.prod(shape, dtype=np.int64)) > MAX_MRI_PIXELS:
                raise ValueError("MRI volume exceeds the supported pixel limit.")
            volume = np.asarray(image_dataset, dtype=np.float32)
    except OSError as error:
        raise ValueError("Upload is not a readable HDF5 file.") from error

    if not np.isfinite(volume).all():
        raise ValueError("MRI image values must all be finite.")
    return volume


def _png_data_uri(figure: Any) -> str:
    from matplotlib.backends.backend_agg import FigureCanvasAgg

    buffer = io.BytesIO()
    FigureCanvasAgg(figure).print_png(buffer)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


def _make_slice_previews(volume: np.ndarray, segmentation: np.ndarray) -> list[dict]:
    from matplotlib.figure import Figure

    previews: list[dict] = []
    for index in range(int(volume.shape[0])):
        original_figure = Figure(figsize=(5, 5), tight_layout=True)
        original_axis = original_figure.subplots()
        original_axis.imshow(volume[index], cmap="gray")
        original_axis.set_title(f"Original MRI, slice {index + 1}")
        original_axis.axis("off")

        overlay_figure = Figure(figsize=(5, 5), tight_layout=True)
        overlay_axis = overlay_figure.subplots()
        overlay_axis.imshow(volume[index], cmap="gray")
        overlay_axis.imshow(segmentation[index], alpha=0.5, vmin=0, vmax=3, cmap="viridis")
        overlay_axis.set_title("Predicted four-class segmentation")
        overlay_axis.axis("off")

        previews.append(
            {
                "index": index,
                "image": _png_data_uri(original_figure),
                "overlay": _png_data_uri(overlay_figure),
            }
        )
    return previews


def segment_volume(registry, volume: np.ndarray) -> dict:
    if registry.mri_model is None:
        raise RuntimeError("The ACDC segmentation model is unavailable.")

    import torch
    from torch.nn import functional as functional
    from acdc_training import preprocess_slice

    model = registry.mri_model
    prediction_batches = []
    confidence_values = []
    with torch.inference_mode():
        for start in range(0, volume.shape[0], MRI_BATCH_SIZE):
            image_batch = volume[start:start + MRI_BATCH_SIZE]
            tensors: list[torch.Tensor] = []
            for image_slice in image_batch:
                tensor = preprocess_slice(image_slice)
                if not isinstance(tensor, torch.Tensor):
                    raise TypeError("Image-only preprocessing unexpectedly returned a label tensor.")
                tensors.append(tensor)
            batch = torch.stack(tensors)
            probabilities = torch.softmax(model(batch), dim=1)
            confidence, labels = probabilities.max(dim=1)
            confidence_values.extend(confidence.mean(dim=(1, 2)).tolist())
            prediction_batches.append(labels.cpu())

    resized = torch.cat(prediction_batches, dim=0)[:, None].float()
    restored = functional.interpolate(resized, size=volume.shape[1:], mode="nearest")[:, 0]
    segmentation = restored.byte().numpy()
    slice_previews = _make_slice_previews(volume, segmentation)
    slice_index = int(volume.shape[0] // 2)
    middle_preview = slice_previews[slice_index]
    return {
        "original_mri_preview": middle_preview["image"],
        "segmentation_overlay": middle_preview["overlay"],
        "preview_slice_index": slice_index,
        "slices": slice_previews,
        "num_slices": int(volume.shape[0]),
        "segmentation_dimensions": list(segmentation.shape),
        "predicted_classes_present": sorted(int(value) for value in np.unique(segmentation)),
        "anatomical_classes": {str(key): value for key, value in SEGMENTATION_CLASSES.items()},
        "mean_max_pixel_probability": float(np.mean(confidence_values)),
        "checkpoint_used": registry.mri_checkpoint,
        "disclaimer": "Anatomical segmentation only; this output is not a disease diagnosis.",
    }
