"""Patient-level training for the ACDC HDF5 segmentation data."""

import argparse
import json
import os
import random
import re
import shutil
import time
from pathlib import Path

import h5py
import numpy as np
import torch
from scipy.ndimage import distance_transform_edt
from torch import nn
from torch.nn import functional as F
from torch.utils.data import DataLoader, Dataset

try:
    import psutil
except ImportError:
    psutil = None


PROJECT_FOLDER = Path(__file__).resolve().parent
DEFAULT_DATA_FOLDER = PROJECT_FOLDER / "ACDC_preprocessed"
OUTPUT_FOLDER = PROJECT_FOLDER
PILOT_CHECKPOINT_PATH = OUTPUT_FOLDER / "acdc_segmentation_pilot.pth"
LATEST_CHECKPOINT_PATH = OUTPUT_FOLDER / "acdc_segmentation_latest.pth"
BEST_CHECKPOINT_PATH = OUTPUT_FOLDER / "acdc_segmentation_best.pth"
IMAGE_SIZE = (128, 128)
NUM_CLASSES = 4
CLASS_MAPPING = {
    "0": "background",
    "1": "right ventricle cavity",
    "2": "myocardium",
    "3": "left ventricle cavity",
}


def set_seed(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)
    torch.backends.cudnn.deterministic = True
    torch.backends.cudnn.benchmark = False


def patient_id_from_path(path):
    match = re.search(r"patient(\d+)", Path(path).name)
    if not match:
        raise ValueError(f"Could not find a patient ID in filename: {path}")
    return int(match.group(1))


def make_patient_split(patient_ids, held_out_patient_ids, seed=42, validation_fraction=0.2):
    shuffled_patient_ids = sorted(set(patient_ids))
    random.Random(seed).shuffle(shuffled_patient_ids)
    validation_count = max(1, round(len(shuffled_patient_ids) * validation_fraction))
    validation_ids = set(shuffled_patient_ids[:validation_count])
    training_ids = set(shuffled_patient_ids[validation_count:])
    held_out_ids = set(held_out_patient_ids)

    if training_ids & validation_ids:
        raise RuntimeError("Training and validation patient IDs overlap.")
    if (training_ids | validation_ids) & held_out_ids:
        raise RuntimeError("Training/validation patients overlap with held-out test patients.")
    return training_ids, validation_ids, held_out_ids


def read_volume(path):
    with h5py.File(path, "r") as h5_file:
        if "image" not in h5_file or "label" not in h5_file:
            raise ValueError(f"Expected image and label datasets in {path}")
        image = np.asarray(h5_file["image"], dtype=np.float32)
        label = np.asarray(h5_file["label"], dtype=np.uint8)

    if image.ndim != 3 or label.shape != image.shape:
        raise ValueError(f"Expected matching (slices, height, width) arrays: {path}")
    if not np.isfinite(image).all():
        raise ValueError(f"Non-finite MRI intensity found in {path}")
    label_values = set(np.unique(label).tolist())
    if not label_values.issubset(set(range(NUM_CLASSES))):
        raise ValueError(f"Unexpected segmentation codes in {path}: {label_values}")
    return image, label


def preprocess_slice(image_slice, label_slice=None):
    """Z-score one slice and resize it and its label to the model dimensions."""
    image_slice = np.asarray(image_slice, dtype=np.float32)
    mean = float(image_slice.mean())
    standard_deviation = float(image_slice.std())
    normalized = (image_slice - mean) / max(standard_deviation, 1e-6)

    image_tensor = torch.from_numpy(normalized.copy())[None, None, :, :]
    image_tensor = F.interpolate(
        image_tensor,
        size=IMAGE_SIZE,
        mode="bilinear",
        align_corners=False,
    )[0]

    if label_slice is None:
        return image_tensor

    label_tensor = torch.from_numpy(np.asarray(label_slice, dtype=np.float32).copy())
    label_tensor = F.interpolate(
        label_tensor[None, None, :, :],
        size=IMAGE_SIZE,
        mode="nearest",
    )[0, 0].long()
    return image_tensor, label_tensor


class DoubleConv(nn.Module):
    def __init__(self, input_channels, output_channels):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Conv2d(input_channels, output_channels, kernel_size=3, padding=1),
            nn.BatchNorm2d(output_channels),
            nn.ReLU(inplace=True),
            nn.Conv2d(output_channels, output_channels, kernel_size=3, padding=1),
            nn.BatchNorm2d(output_channels),
            nn.ReLU(inplace=True),
        )

    def forward(self, x):
        return self.layers(x)


class UNet2D(nn.Module):
    """Compact four-class 2D U-Net for the stored short-axis MRI slices."""

    def __init__(self, num_classes=NUM_CLASSES):
        super().__init__()
        self.encoder1 = DoubleConv(1, 8)
        self.encoder2 = DoubleConv(8, 16)
        self.encoder3 = DoubleConv(16, 32)
        self.bottleneck = DoubleConv(32, 64)
        self.pool = nn.MaxPool2d(2)
        self.up3 = nn.ConvTranspose2d(64, 32, kernel_size=2, stride=2)
        self.decoder3 = DoubleConv(64, 32)
        self.up2 = nn.ConvTranspose2d(32, 16, kernel_size=2, stride=2)
        self.decoder2 = DoubleConv(32, 16)
        self.up1 = nn.ConvTranspose2d(16, 8, kernel_size=2, stride=2)
        self.decoder1 = DoubleConv(16, 8)
        self.output = nn.Conv2d(8, num_classes, kernel_size=1)

    def forward(self, x):
        first = self.encoder1(x)
        second = self.encoder2(self.pool(first))
        third = self.encoder3(self.pool(second))
        center = self.bottleneck(self.pool(third))
        decoded = self.decoder3(torch.cat([self.up3(center), third], dim=1))
        decoded = self.decoder2(torch.cat([self.up2(decoded), second], dim=1))
        decoded = self.decoder1(torch.cat([self.up1(decoded), first], dim=1))
        return self.output(decoded)


class VolumeSliceDataset(Dataset):
    """Cache only the selected split's arrays; use no worker copies on Windows."""

    def __init__(self, volume_paths, patient_ids, augment=False):
        wanted_patients = set(patient_ids)
        self.samples = []
        self.volumes = []
        self.augment = augment

        for path in volume_paths:
            patient_id = patient_id_from_path(path)
            if patient_id not in wanted_patients:
                continue
            image, label = read_volume(path)
            volume_index = len(self.volumes)
            self.volumes.append((image, label))
            self.samples.extend((volume_index, slice_index) for slice_index in range(image.shape[0]))

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, index):
        volume_index, slice_index = self.samples[index]
        image_volume, label_volume = self.volumes[volume_index]
        image_slice = image_volume[slice_index]
        label_slice = label_volume[slice_index]
        image_tensor, label_tensor = preprocess_slice(image_slice, label_slice)

        if self.augment:
            if torch.rand(()) < 0.5:
                image_tensor = torch.flip(image_tensor, dims=[1])
                label_tensor = torch.flip(label_tensor, dims=[0])
            if torch.rand(()) < 0.5:
                image_tensor = torch.flip(image_tensor, dims=[2])
                label_tensor = torch.flip(label_tensor, dims=[1])

        return image_tensor, label_tensor


def create_pixel_confusion_matrix(target, prediction):
    encoded = NUM_CLASSES * target.reshape(-1) + prediction.reshape(-1)
    return np.bincount(encoded, minlength=NUM_CLASSES**2).reshape(NUM_CLASSES, NUM_CLASSES)


def segmentation_scores(confusion):
    true_positive = np.diag(confusion).astype(np.float64)
    target_count = confusion.sum(axis=1).astype(np.float64)
    predicted_count = confusion.sum(axis=0).astype(np.float64)
    denominator = target_count + predicted_count
    dice = np.divide(2 * true_positive, denominator, out=np.zeros_like(true_positive), where=denominator > 0)
    union = target_count + predicted_count - true_positive
    iou = np.divide(true_positive, union, out=np.zeros_like(true_positive), where=union > 0)
    return dice, iou


def segmentation_loss(logits, labels):
    """Combine foreground-weighted cross-entropy with a soft foreground Dice loss."""
    class_weights = torch.tensor([0.1, 1.0, 1.0, 1.0], device=logits.device)
    cross_entropy = F.cross_entropy(logits, labels, weight=class_weights)
    probabilities = torch.softmax(logits, dim=1)
    one_hot_labels = F.one_hot(labels, num_classes=NUM_CLASSES).permute(0, 3, 1, 2)
    one_hot_labels = one_hot_labels.to(dtype=probabilities.dtype)
    reduce_dimensions = (0, 2, 3)
    intersection = (probabilities * one_hot_labels).sum(dim=reduce_dimensions)
    denominator = probabilities.sum(dim=reduce_dimensions) + one_hot_labels.sum(dim=reduce_dimensions)
    dice_by_class = (2 * intersection + 1.0) / (denominator + 1.0)
    foreground_dice_loss = 1.0 - dice_by_class[1:].mean()
    return cross_entropy + foreground_dice_loss


def evaluate_model(model, data_loader, device, calculate_hausdorff=False):
    model.eval()
    total_loss = 0.0
    total_slices = 0
    confusion = np.zeros((NUM_CLASSES, NUM_CLASSES), dtype=np.int64)
    hausdorff_values = {class_id: [] for class_id in range(1, NUM_CLASSES)}

    with torch.no_grad():
        for images, labels in data_loader:
            images = images.to(device)
            labels = labels.to(device)
            logits = model(images)
            loss = segmentation_loss(logits, labels)
            predictions = logits.argmax(dim=1)
            total_loss += float(loss.item()) * images.shape[0]
            total_slices += images.shape[0]
            target_array = labels.cpu().numpy()
            prediction_array = predictions.cpu().numpy()
            confusion += create_pixel_confusion_matrix(target_array, prediction_array)

            if calculate_hausdorff:
                for target_slice, predicted_slice in zip(target_array, prediction_array):
                    for class_id in range(1, NUM_CLASSES):
                        target_mask = target_slice == class_id
                        predicted_mask = predicted_slice == class_id
                        if not target_mask.any() and not predicted_mask.any():
                            continue
                        if not target_mask.any() or not predicted_mask.any():
                            hausdorff_values[class_id].append(float(np.hypot(*IMAGE_SIZE)))
                            continue
                        distance_to_prediction = distance_transform_edt(~predicted_mask)
                        distance_to_target = distance_transform_edt(~target_mask)
                        if distance_to_prediction is None or distance_to_target is None:
                            raise RuntimeError("Hausdorff distance transform returned no distance array.")
                        hausdorff = max(
                            float(distance_to_prediction[target_mask].max()),
                            float(distance_to_target[predicted_mask].max()),
                        )
                        hausdorff_values[class_id].append(hausdorff)

    dice, iou = segmentation_scores(confusion)
    hausdorff = {
        class_id: float(np.mean(values)) if values else float("nan")
        for class_id, values in hausdorff_values.items()
    }
    return total_loss / max(total_slices, 1), confusion, dice, iou, hausdorff


def run_smoke_test(data_folder):
    sample_paths = sorted((data_folder / "ACDC_training_volumes").glob("*.h5"))
    if not sample_paths:
        raise FileNotFoundError(f"No training volume files found in {data_folder}")
    image, label = read_volume(sample_paths[0])
    image_tensor, label_tensor = preprocess_slice(image[0], label[0])
    model = UNet2D().eval()
    with torch.no_grad():
        output = model(image_tensor.unsqueeze(0))
    print("Smoke test file:", sample_paths[0].name)
    print("Source volume shape:", image.shape)
    print("Model input shape:", tuple(image_tensor.unsqueeze(0).shape))
    print("Model output shape:", tuple(output.shape))
    print("Observed segmentation codes:", sorted(np.unique(label).tolist()))


def plot_training_history(training_losses, validation_losses, output_path):
    import matplotlib.pyplot as plt

    plt.figure(figsize=(8, 5))
    plt.plot(training_losses, label="Training loss")
    plt.plot(validation_losses, label="Validation loss")
    plt.xlabel("Epoch")
    plt.ylabel("Cross-entropy loss")
    plt.title("ACDC U-Net Training History")
    plt.legend()
    plt.tight_layout()
    plt.savefig(output_path, dpi=150)
    plt.close()


def save_example_overlay(model, dataset, device, output_path):
    import matplotlib.pyplot as plt

    if len(dataset) == 0:
        return
    image, reference = dataset[0]
    with torch.no_grad():
        predicted = model(image.unsqueeze(0).to(device)).argmax(dim=1)[0].cpu().numpy()
    figure, axes = plt.subplots(1, 3, figsize=(13, 4))
    axes[0].imshow(image[0].numpy(), cmap="gray")
    axes[0].set_title("MRI slice")
    axes[1].imshow(image[0].numpy(), cmap="gray")
    axes[1].imshow(reference.numpy(), alpha=0.45, vmin=0, vmax=NUM_CLASSES - 1)
    axes[1].set_title("Reference labels")
    axes[2].imshow(image[0].numpy(), cmap="gray")
    axes[2].imshow(predicted, alpha=0.45, vmin=0, vmax=NUM_CLASSES - 1)
    axes[2].set_title("Predicted labels")
    for axis in axes:
        axis.axis("off")
    figure.tight_layout()
    figure.savefig(output_path, dpi=150)
    plt.close(figure)


def atomic_torch_save(payload, output_path):
    temporary_path = output_path.with_suffix(output_path.suffix + ".tmp")
    torch.save(payload, temporary_path)
    os.replace(temporary_path, output_path)


def preserve_existing_pilot_checkpoint():
    legacy_checkpoint = OUTPUT_FOLDER / "acdc_segmentation.pth"
    if legacy_checkpoint.exists() and not PILOT_CHECKPOINT_PATH.exists():
        shutil.copy2(legacy_checkpoint, PILOT_CHECKPOINT_PATH)
        print("Preserved existing pilot checkpoint:", PILOT_CHECKPOINT_PATH.name)


def resource_summary():
    if psutil is None:
        return "CPU/RAM monitor unavailable (psutil is not installed)."
    memory = psutil.virtual_memory()
    return (
        f"CPU={psutil.cpu_percent(interval=None):.0f}%, "
        f"RAM available={memory.available / 1024**3:.2f} GB, "
        f"RAM used={memory.percent:.0f}%"
    )


def make_checkpoint_config(seed, train_ids, validation_ids, test_patient_ids, batch_size, num_workers):
    return {
        "architecture": "compact 2D U-Net",
        "input_channels": 1,
        "num_classes": NUM_CLASSES,
        "class_mapping": CLASS_MAPPING,
        "image_size": list(IMAGE_SIZE),
        "intensity_normalization": "per-slice z-score",
        "stored_array_layout": "slices, height, width; physical orientation/spacing unavailable",
        "seed": seed,
        "batch_size": batch_size,
        "num_workers": num_workers,
        "patient_split": {
            "training_patient_ids": sorted(train_ids),
            "validation_patient_ids": sorted(validation_ids),
            "testing_patient_ids": sorted(test_patient_ids),
        },
    }


def train(data_folder, epochs=100, batch_size=4, seed=42, patience=10, num_workers=0, resume=False):
    set_seed(seed)
    training_folder = data_folder / "ACDC_training_volumes"
    testing_folder = data_folder / "ACDC_testing_volumes"
    volume_paths = sorted(training_folder.glob("*.h5"))
    testing_paths = sorted(testing_folder.glob("*.h5"))
    if not volume_paths or not testing_paths:
        raise FileNotFoundError("Expected training and testing HDF5 volume files.")

    patient_ids = sorted({patient_id_from_path(path) for path in volume_paths})
    test_patient_ids = {patient_id_from_path(path) for path in testing_paths}
    train_ids, validation_ids, test_patient_ids = make_patient_split(
        patient_ids,
        test_patient_ids,
        seed=seed,
        validation_fraction=0.2,
    )

    print(
        "Patient counts — training:", len(train_ids),
        "validation:", len(validation_ids),
        "held-out testing:", len(test_patient_ids),
    )
    print("Patient overlap check: passed")

    if num_workers != 0:
        print("Using num_workers=0: split arrays are cached in-process to avoid Windows worker copies.")
        num_workers = 0

    training_data = VolumeSliceDataset(volume_paths, train_ids, augment=True)
    validation_data = VolumeSliceDataset(volume_paths, validation_ids, augment=False)
    training_generator = torch.Generator().manual_seed(seed)
    training_loader = DataLoader(
        training_data,
        batch_size=batch_size,
        shuffle=True,
        num_workers=num_workers,
        generator=training_generator,
    )
    validation_loader = DataLoader(
        validation_data,
        batch_size=batch_size,
        shuffle=False,
        num_workers=num_workers,
    )

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print("Training device:", device)
    print("DataLoader workers:", num_workers)
    print("Held-out testing volumes remain unloaded until final evaluation.")
    print("Initial resources:", resource_summary())
    model = UNet2D().to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    best_validation_loss = float("inf")
    best_state = None
    epochs_without_improvement = 0
    training_losses = []
    validation_losses = []
    start_epoch = 1
    completed_epoch = 0
    best_epoch = 0
    config = make_checkpoint_config(
        seed, train_ids, validation_ids, test_patient_ids, batch_size, num_workers
    )

    if resume:
        if not LATEST_CHECKPOINT_PATH.exists():
            raise FileNotFoundError(f"Latest checkpoint not found: {LATEST_CHECKPOINT_PATH}")
        latest = torch.load(LATEST_CHECKPOINT_PATH, map_location="cpu", weights_only=True)
        if latest.get("config", {}).get("patient_split") != config["patient_split"]:
            raise ValueError("Saved checkpoint patient split differs from the current split.")
        model.load_state_dict(latest["model_state_dict"])
        optimizer.load_state_dict(latest["optimizer_state_dict"])
        best_state = latest.get("best_state_dict")
        best_validation_loss = float(latest.get("best_validation_loss", float("inf")))
        epochs_without_improvement = int(latest.get("epochs_without_improvement", 0))
        training_losses = list(latest.get("training_losses", []))
        validation_losses = list(latest.get("validation_losses", []))
        completed_epoch = int(latest.get("completed_epoch", 0))
        start_epoch = completed_epoch + 1
        best_epoch = int(latest.get("best_epoch", 0))
        if "torch_rng_state" in latest:
            torch.set_rng_state(latest["torch_rng_state"])
        if "train_generator_state" in latest:
            training_generator.set_state(latest["train_generator_state"])
        if BEST_CHECKPOINT_PATH.exists():
            best_checkpoint = torch.load(BEST_CHECKPOINT_PATH, map_location="cpu", weights_only=True)
            if best_checkpoint.get("config", {}).get("patient_split") != config["patient_split"]:
                raise ValueError("Best checkpoint patient split differs from the current split.")
            best_state = best_checkpoint["state_dict"]
            best_validation_loss = float(best_checkpoint["best_validation_loss"])
            best_epoch = int(best_checkpoint["best_epoch"])
        elif best_state is not None:
            atomic_torch_save(
                {
                    "state_dict": best_state,
                    "config": config,
                    "best_epoch": best_epoch,
                    "best_validation_loss": best_validation_loss,
                    "training_losses": training_losses,
                    "validation_losses": validation_losses,
                },
                BEST_CHECKPOINT_PATH,
            )
        print(f"Resuming after completed epoch {completed_epoch}.")
    elif LATEST_CHECKPOINT_PATH.exists():
        raise FileExistsError(
            f"A latest checkpoint already exists at {LATEST_CHECKPOINT_PATH}. "
            "Use --resume to continue or move it aside before starting fresh."
        )

    if not resume:
        initial_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}
        atomic_torch_save(
            {
                "completed_epoch": 0,
                "model_state_dict": initial_state,
                "optimizer_state_dict": optimizer.state_dict(),
                "best_state_dict": None,
                "best_epoch": 0,
                "best_validation_loss": best_validation_loss,
                "epochs_without_improvement": 0,
                "training_losses": training_losses,
                "validation_losses": validation_losses,
                "torch_rng_state": torch.get_rng_state(),
                "train_generator_state": training_generator.get_state(),
                "config": config,
            },
            LATEST_CHECKPOINT_PATH,
        )

    training_started = time.perf_counter()
    stopped_early = False
    try:
        for epoch in range(start_epoch, epochs + 1):
            epoch_started = time.perf_counter()
            model.train()
            total_loss = 0.0
            total_slices = 0
            for images, labels in training_loader:
                images = images.to(device)
                labels = labels.to(device)
                optimizer.zero_grad(set_to_none=True)
                loss = segmentation_loss(model(images), labels)
                loss.backward()
                optimizer.step()
                total_loss += float(loss.item()) * images.shape[0]
                total_slices += images.shape[0]

            training_loss = total_loss / max(total_slices, 1)
            validation_loss, _, validation_dice, validation_iou, _ = evaluate_model(
                model, validation_loader, device
            )
            training_losses.append(training_loss)
            validation_losses.append(validation_loss)
            improved = validation_loss < best_validation_loss
            if improved:
                best_validation_loss = validation_loss
                best_state = {key: value.detach().cpu().clone() for key, value in model.state_dict().items()}
                best_epoch = epoch
                epochs_without_improvement = 0
                atomic_torch_save(
                    {
                        "state_dict": best_state,
                        "config": config,
                        "best_epoch": best_epoch,
                        "best_validation_loss": best_validation_loss,
                        "training_losses": training_losses,
                        "validation_losses": validation_losses,
                    },
                    BEST_CHECKPOINT_PATH,
                )
            else:
                epochs_without_improvement += 1

            completed_epoch = epoch
            atomic_torch_save(
                {
                    "completed_epoch": completed_epoch,
                    "model_state_dict": {key: value.detach().cpu() for key, value in model.state_dict().items()},
                    "optimizer_state_dict": optimizer.state_dict(),
                    "best_state_dict": best_state,
                    "best_epoch": best_epoch,
                    "best_validation_loss": best_validation_loss,
                    "epochs_without_improvement": epochs_without_improvement,
                    "training_losses": training_losses,
                    "validation_losses": validation_losses,
                    "torch_rng_state": torch.get_rng_state(),
                    "train_generator_state": training_generator.get_state(),
                    "config": config,
                },
                LATEST_CHECKPOINT_PATH,
            )

            print(
                f"Epoch {epoch:03d}/{epochs}: "
                f"train_loss={training_loss:.4f}, val_loss={validation_loss:.4f}, "
                f"val_mean_foreground_dice={float(np.mean(validation_dice[1:])):.4f}, "
                f"val_mean_foreground_iou={float(np.mean(validation_iou[1:])):.4f}, "
                f"seconds={time.perf_counter() - epoch_started:.1f}, {resource_summary()}"
            )

            if epochs_without_improvement >= patience:
                stopped_early = True
                print(f"Early stopping after {epoch} epochs without validation improvement.")
                break
    except KeyboardInterrupt:
        print(
            f"\nTraining interrupted. Latest valid checkpoint covers completed epoch {completed_epoch}: "
            f"{LATEST_CHECKPOINT_PATH.name}"
        )
        if BEST_CHECKPOINT_PATH.exists():
            print("Best validation checkpoint retained:", BEST_CHECKPOINT_PATH.name)
        return

    if best_state is None:
        raise RuntimeError("Training did not produce a valid model checkpoint.")

    model.load_state_dict(best_state)
    model.to(device)
    print("Loading held-out testing volumes only for final evaluation.")
    testing_data = VolumeSliceDataset(testing_paths, test_patient_ids, augment=False)
    testing_loader = DataLoader(
        testing_data,
        batch_size=batch_size,
        shuffle=False,
        num_workers=num_workers,
    )
    test_loss, test_confusion, test_dice, test_iou, test_hausdorff = evaluate_model(
        model,
        testing_loader,
        device,
        calculate_hausdorff=True,
    )
    config.update({
        "best_epoch": best_epoch,
        "epochs_requested": epochs,
        "stopped_early": stopped_early,
        "held_out_test_metrics": {
            "loss": test_loss,
            "dice_by_label": {str(key): float(value) for key, value in enumerate(test_dice)},
            "iou_by_label": {str(key): float(value) for key, value in enumerate(test_iou)},
            "hausdorff_mean_pixels_by_foreground_label": {
                str(key): value for key, value in test_hausdorff.items()
            },
            "pixel_confusion_matrix": test_confusion.tolist(),
        },
    })
    atomic_torch_save(
        {
            "state_dict": best_state,
            "config": config,
            "best_epoch": best_epoch,
            "best_validation_loss": best_validation_loss,
            "training_losses": training_losses,
            "validation_losses": validation_losses,
        },
        BEST_CHECKPOINT_PATH,
    )
    config_path = OUTPUT_FOLDER / "acdc_segmentation_best_config.json"
    config_path.write_text(json.dumps(config, indent=2), encoding="utf-8")

    plot_training_history(
        training_losses,
        validation_losses,
        OUTPUT_FOLDER / "acdc_training_curves.png",
    )
    print("\nHeld-out segmentation results (testing patients only):")
    print("Test loss:", round(test_loss, 4))
    for class_id in range(NUM_CLASSES):
        suffix = "" if class_id == 0 else f", Hausdorff={test_hausdorff[class_id]:.2f} pixels"
        print(
            f"Label {class_id}: Dice={test_dice[class_id]:.4f}, "
            f"IoU={test_iou[class_id]:.4f}{suffix}"
        )
    print("Pixel confusion matrix (rows=reference, columns=prediction):")
    print(test_confusion)
    save_example_overlay(
        model,
        testing_data,
        device,
        OUTPUT_FOLDER / "acdc_test_segmentation_example.png",
    )
    print("Total training-loop seconds:", round(time.perf_counter() - training_started, 1))
    print("Saved best checkpoint:", BEST_CHECKPOINT_PATH.name)
    print("Saved latest checkpoint:", LATEST_CHECKPOINT_PATH.name)
    print("Saved preprocessing and split config:", config_path.name)


def main():
    parser = argparse.ArgumentParser(description="Train a patient-split ACDC 2D U-Net segmentation model.")
    parser.add_argument("--data-folder", type=Path, default=DEFAULT_DATA_FOLDER)
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--batch-size", type=int, default=4)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--patience", type=int, default=10)
    parser.add_argument(
        "--num-workers",
        type=int,
        default=0,
        help="Windows-safe default is 0 because split arrays are cached in-process.",
    )
    parser.add_argument("--resume", action="store_true", help="resume from acdc_segmentation_latest.pth")
    parser.add_argument("--smoke-test", action="store_true", help="load one image and run one untrained model inference")
    args = parser.parse_args()

    if args.smoke_test:
        run_smoke_test(args.data_folder)
    else:
        preserve_existing_pilot_checkpoint()
        train(
            args.data_folder,
            args.epochs,
            args.batch_size,
            args.seed,
            args.patience,
            args.num_workers,
            args.resume,
        )


if __name__ == "__main__":
    main()
