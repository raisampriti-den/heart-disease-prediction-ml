"""Patient-level evaluation and visual review for a trained ACDC U-Net."""

import argparse
import json
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import torch
from scipy.ndimage import distance_transform_edt
from torch.nn import functional as F

from acdc_training import (
    BEST_CHECKPOINT_PATH,
    CLASS_MAPPING,
    DEFAULT_DATA_FOLDER,
    NUM_CLASSES,
    PROJECT_FOLDER,
    UNet2D,
    create_pixel_confusion_matrix,
    patient_id_from_path,
    preprocess_slice,
    read_volume,
    segmentation_scores,
)


DEFAULT_OUTPUT_FOLDER = PROJECT_FOLDER / "acdc_evaluation_outputs"
VISUAL_PATIENT_IDS = (101, 110, 120, 130, 140, 150)


def predict_volume(model, image, device, batch_size):
    """Predict one HDF5 volume and resize labels back to its stored dimensions."""
    predicted_slices = []
    model.eval()
    with torch.no_grad():
        for start in range(0, image.shape[0], batch_size):
            image_batch = image[start:start + batch_size]
            processed_slices: list[torch.Tensor] = []
            for slice_image in image_batch:
                processed_slice = preprocess_slice(slice_image)
                if isinstance(processed_slice, tuple):
                    raise TypeError("MRI-only preprocessing unexpectedly returned a label tensor.")
                processed_slices.append(processed_slice)
            model_batch = torch.stack(processed_slices).to(device)
            prediction = model(model_batch).argmax(dim=1).cpu()
            predicted_slices.extend(prediction[index] for index in range(prediction.shape[0]))

    prediction_volume = torch.stack(predicted_slices)[:, None].float()
    prediction_volume = F.interpolate(
        prediction_volume,
        size=image.shape[1:],
        mode="nearest",
    )[:, 0].byte().numpy()
    return prediction_volume


def volume_hausdorff_distances(target, prediction):
    """Return 3D voxel-space Hausdorff distances where both masks exist."""
    distances = {}
    invalid_classes = []
    for class_id in range(1, NUM_CLASSES):
        target_mask = target == class_id
        prediction_mask = prediction == class_id
        if not target_mask.any() or not prediction_mask.any():
            invalid_classes.append(class_id)
            continue
        distance_to_prediction = distance_transform_edt(~prediction_mask)
        distance_to_target = distance_transform_edt(~target_mask)
        distances[class_id] = max(
            float(distance_to_prediction[target_mask].max()),
            float(distance_to_target[prediction_mask].max()),
        )
    return distances, invalid_classes


def save_patient_visual(patient_id, example, output_folder):
    image, target, prediction, slice_index, source_name = example
    figure, axes = plt.subplots(1, 4, figsize=(16, 4))
    axes[0].imshow(image[slice_index], cmap="gray")
    axes[0].set_title("Original MRI")
    axes[1].imshow(target[slice_index], cmap="viridis", vmin=0, vmax=NUM_CLASSES - 1)
    axes[1].set_title("Ground-truth mask")
    axes[2].imshow(prediction[slice_index], cmap="viridis", vmin=0, vmax=NUM_CLASSES - 1)
    axes[2].set_title("Predicted mask")
    axes[3].imshow(image[slice_index], cmap="gray")
    axes[3].imshow(prediction[slice_index], alpha=0.45, cmap="viridis", vmin=0, vmax=NUM_CLASSES - 1)
    axes[3].set_title("Prediction overlay")
    for axis in axes:
        axis.axis("off")
    figure.suptitle(f"Patient {patient_id}, {source_name}, slice {slice_index}")
    figure.tight_layout()
    output_path = output_folder / f"patient{patient_id:03d}_segmentation_review.png"
    figure.savefig(output_path, dpi=160)
    plt.close(figure)
    return output_path


def evaluate(checkpoint_path, data_folder, output_folder, batch_size=4):
    checkpoint = torch.load(checkpoint_path, map_location="cpu", weights_only=True)
    config = checkpoint.get("config", {})
    saved_split = config.get("patient_split", {})
    training_ids = set(saved_split.get("training_patient_ids", []))
    validation_ids = set(saved_split.get("validation_patient_ids", []))
    expected_test_ids = set(saved_split.get("testing_patient_ids", []))

    testing_paths = sorted((data_folder / "ACDC_testing_volumes").glob("*.h5"))
    if not testing_paths:
        raise FileNotFoundError(f"No held-out test volumes were found in {data_folder}")
    paths_by_patient = {}
    for path in testing_paths:
        paths_by_patient.setdefault(patient_id_from_path(path), []).append(path)
    test_ids = set(paths_by_patient)
    if training_ids & test_ids or validation_ids & test_ids:
        raise ValueError("Held-out testing patients overlap the saved training or validation split.")
    if expected_test_ids and expected_test_ids != test_ids:
        raise ValueError("Testing patient IDs differ from those saved in the checkpoint config.")
    if len(test_ids) != 50:
        raise ValueError(f"Expected 50 held-out testing patients, found {len(test_ids)}.")

    model = UNet2D(num_classes=int(config.get("num_classes", NUM_CLASSES)))
    model.load_state_dict(checkpoint["state_dict"])
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)
    output_folder.mkdir(parents=True, exist_ok=True)

    patient_results = []
    hausdorff_by_class = {class_id: [] for class_id in range(1, NUM_CLASSES)}
    hausdorff_invalid_volume_counts = {class_id: 0 for class_id in range(1, NUM_CLASSES)}
    visual_examples = {}

    for patient_id in sorted(test_ids):
        patient_confusion = np.zeros((NUM_CLASSES, NUM_CLASSES), dtype=np.int64)
        best_visual_example = None
        best_visual_foreground = -1

        for path in paths_by_patient[patient_id]:
            image, target = read_volume(path)
            prediction = predict_volume(model, image, device, batch_size)
            if prediction.shape != target.shape:
                raise ValueError(f"Prediction shape {prediction.shape} does not match target {target.shape} in {path}")
            if not set(np.unique(prediction).tolist()).issubset(set(range(NUM_CLASSES))):
                raise ValueError(f"Invalid predicted class code in {path}")

            patient_confusion += create_pixel_confusion_matrix(target, prediction)
            volume_hausdorff, invalid_classes = volume_hausdorff_distances(target, prediction)
            for class_id, distance in volume_hausdorff.items():
                hausdorff_by_class[class_id].append(distance)
            for class_id in invalid_classes:
                hausdorff_invalid_volume_counts[class_id] += 1

            foreground_per_slice = np.count_nonzero(target > 0, axis=(1, 2))
            slice_index = int(np.argmax(foreground_per_slice))
            foreground_count = int(foreground_per_slice[slice_index])
            if foreground_count > best_visual_foreground:
                best_visual_foreground = foreground_count
                best_visual_example = (image, target, prediction, slice_index, path.name)

        dice, iou = segmentation_scores(patient_confusion)
        patient_results.append({
            "patient_id": patient_id,
            "dice_by_class": dice.tolist(),
            "iou_by_class": iou.tolist(),
            "mean_foreground_dice": float(np.mean(dice[1:])),
            "mean_foreground_iou": float(np.mean(iou[1:])),
        })
        if patient_id in VISUAL_PATIENT_IDS and best_visual_example is not None:
            visual_examples[patient_id] = best_visual_example

    dice_matrix = np.asarray([item["dice_by_class"] for item in patient_results], dtype=np.float64)
    iou_matrix = np.asarray([item["iou_by_class"] for item in patient_results], dtype=np.float64)
    mean_dice = dice_matrix.mean(axis=0)
    mean_iou = iou_matrix.mean(axis=0)
    mean_foreground_dice = float(np.mean(mean_dice[1:]))
    mean_foreground_iou = float(np.mean(mean_iou[1:]))

    visual_paths = [
        str(save_patient_visual(patient_id, example, output_folder))
        for patient_id, example in visual_examples.items()
    ]
    summary = {
        "checkpoint": str(checkpoint_path),
        "best_epoch": checkpoint.get("best_epoch"),
        "best_validation_loss": checkpoint.get("best_validation_loss"),
        "device": str(device),
        "patient_count": len(patient_results),
        "volume_count": len(testing_paths),
        "aggregation": (
            "Within each patient, pixel confusion counts are pooled across all held-out HDF5 frames and slices. "
            "Per-patient Dice and IoU are then macro-averaged across 50 patients. Hausdorff is computed in 3D "
            "voxel coordinates per HDF5 volume for classes present in both target and prediction, then averaged "
            "over valid volumes; no physical spacing metadata is available."
        ),
        "class_mapping": CLASS_MAPPING,
        "mean_patient_dice_by_class": {str(i): float(mean_dice[i]) for i in range(NUM_CLASSES)},
        "mean_patient_iou_by_class": {str(i): float(mean_iou[i]) for i in range(NUM_CLASSES)},
        "mean_foreground_dice": mean_foreground_dice,
        "mean_foreground_iou": mean_foreground_iou,
        "mean_hausdorff_voxels_by_foreground_class": {
            str(class_id): (float(np.mean(values)) if values else None)
            for class_id, values in hausdorff_by_class.items()
        },
        "valid_hausdorff_volume_count_by_foreground_class": {
            str(class_id): len(values) for class_id, values in hausdorff_by_class.items()
        },
        "invalid_hausdorff_volume_count_by_foreground_class": {
            str(class_id): count for class_id, count in hausdorff_invalid_volume_counts.items()
        },
        "patient_metrics": patient_results,
        "visualisations": visual_paths,
    }
    metrics_path = output_folder / "metrics.json"
    metrics_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")

    print("Best validation checkpoint:", checkpoint_path)
    print("Testing patients:", len(patient_results), "volumes:", len(testing_paths))
    print("Aggregation:", summary["aggregation"])
    for class_id in range(NUM_CLASSES):
        print(
            f"{CLASS_MAPPING[str(class_id)]}: "
            f"Dice={mean_dice[class_id]:.4f}, IoU={mean_iou[class_id]:.4f}"
        )
    print(f"Mean foreground Dice={mean_foreground_dice:.4f}")
    print(f"Mean foreground IoU={mean_foreground_iou:.4f}")
    for class_id in range(1, NUM_CLASSES):
        values = hausdorff_by_class[class_id]
        value = f"{np.mean(values):.2f} voxels" if values else "not valid"
        print(f"{CLASS_MAPPING[str(class_id)]} mean 3D Hausdorff: {value} ({len(values)} valid volumes)")
    print("Metrics saved:", metrics_path)
    print("Visualisations saved:", len(visual_paths), "files in", output_folder)
    return summary


def main():
    parser = argparse.ArgumentParser(description="Evaluate a trained ACDC U-Net on held-out test patients.")
    parser.add_argument("--checkpoint", type=Path, default=BEST_CHECKPOINT_PATH)
    parser.add_argument("--data-folder", type=Path, default=DEFAULT_DATA_FOLDER)
    parser.add_argument("--output-folder", type=Path, default=DEFAULT_OUTPUT_FOLDER)
    parser.add_argument("--batch-size", type=int, default=4)
    args = parser.parse_args()
    if not args.checkpoint.exists():
        raise FileNotFoundError(f"Best validation checkpoint not found: {args.checkpoint}")
    evaluate(args.checkpoint, args.data_folder, args.output_folder, args.batch_size)


if __name__ == "__main__":
    main()
