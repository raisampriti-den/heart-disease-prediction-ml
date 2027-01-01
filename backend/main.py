"""FastAPI service for the separate Cleveland and ACDC analysis pipelines."""

import json
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.clinical import predict_clinical
from backend.configuration import (
    CATEGORICAL_OPTIONS,
    CORS_ORIGINS,
    FIELD_INFO,
    FEATURE_NAMES,
    MAX_UPLOAD_BYTES,
    THAL_MAPPING_STATUS,
)
from backend.model_loader import ModelRegistry, ensure_model_assets, load_models
from backend.mri import segment_volume, validate_hdf5_volume
from backend.schemas import ClinicalInput


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_model_assets()
    app.state.models = load_models()
    yield


app = FastAPI(
    title="CardioVision Cardiac Analysis API",
    description=(
        "Research-only API with separate Cleveland clinical classification and ACDC anatomical segmentation. "
        "The datasets are not patient-matched and their outputs are not a validated multimodal diagnosis. "
        "The local thal numeric codes are accepted unchanged; their clinical labels are unverified."
    ),
    version="1.0.0",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(CORS_ORIGINS),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)


def _registry(request: Request) -> ModelRegistry:
    return request.app.state.models


async def _save_upload_temporarily(upload: UploadFile) -> Path:
    suffix = Path(upload.filename or "").suffix.lower()
    if suffix not in {".h5", ".hdf5"}:
        raise HTTPException(status_code=415, detail="Only .h5 and .hdf5 uploads are currently supported.")

    temporary = tempfile.NamedTemporaryFile(prefix="cardiovision_", suffix=suffix, delete=False)
    path = Path(temporary.name)
    total_bytes = 0
    try:
        with temporary:
            while chunk := await upload.read(1024 * 1024):
                total_bytes += len(chunk)
                if total_bytes > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail="MRI upload exceeds the 64 MiB limit.")
                temporary.write(chunk)
        if total_bytes == 0:
            raise HTTPException(status_code=400, detail="Uploaded MRI file is empty.")
        return path
    except Exception:
        path.unlink(missing_ok=True)
        raise
    finally:
        await upload.close()


async def _segment_upload(request: Request, upload: UploadFile) -> dict:
    registry = _registry(request)
    if registry.mri_model is None:
        raise HTTPException(status_code=503, detail="ACDC segmentation model is unavailable.")
    path = await _save_upload_temporarily(upload)
    try:
        try:
            volume = validate_hdf5_volume(str(path))
            return segment_volume(registry, volume)
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error
        except Exception as error:
            raise HTTPException(status_code=500, detail="MRI segmentation could not be completed.") from error
    finally:
        path.unlink(missing_ok=True)


@app.exception_handler(Exception)
async def safe_unexpected_error(_request: Request, _error: Exception):
    return JSONResponse(status_code=500, content={"detail": "Request could not be completed."})


@app.get("/health", tags=["System"])
def health(request: Request):
    registry = _registry(request)
    return {
        "status": "ok",
        "clinical_model_available": registry.clinical_model is not None,
        "mri_model_available": registry.mri_model is not None,
        "random_forest_available": registry.random_forest_available,
        "research_only": True,
    }


@app.get("/api/models/info", tags=["System"])
def model_info(request: Request):
    registry = _registry(request)
    return {
        "clinical_model": {
            "name": "Saved Logistic Regression pipeline",
            "available": registry.clinical_model is not None,
            "feature_order": list(FEATURE_NAMES),
            "load_error": registry.clinical_error,
        },
        "random_forest": {"available": registry.random_forest_available, "optional": True},
        "mri_model": {
            "architecture": "compact 2D U-Net",
            "available": registry.mri_model is not None,
            "checkpoint": registry.mri_checkpoint,
            "load_error": registry.mri_error,
            "supported_uploads": [".h5", ".hdf5"],
            "classes": {"0": "Background", "1": "Right ventricle", "2": "Myocardium", "3": "Left ventricle"},
        },
        "categorical_options": CATEGORICAL_OPTIONS,
        "categorical_numeric_codes": registry.category_values or {},
        "mapping_basis": (
            "Configured label codes are checked against the local CSV at startup; fitted OneHotEncoder categories "
            "are checked for encoded categorical features. The existing Logistic Regression pipeline scales ca "
            "as a numerical feature, so its selected integer count is preserved unchanged as model input."
        ),
        "fields": FIELD_INFO,
        "input_feature_order": list(FEATURE_NAMES),
        "thal_mapping_status": THAL_MAPPING_STATUS,
        "disclaimer": "Research use only; not intended for diagnosis or medical decisions.",
    }


@app.post("/api/clinical/predict", response_model=None, tags=["Clinical"])
def clinical_predict(clinical_input: ClinicalInput, request: Request):
    registry = _registry(request)
    if registry.clinical_model is None:
        raise HTTPException(status_code=503, detail="Saved Logistic Regression pipeline is unavailable.")
    try:
        return predict_clinical(registry, clinical_input).model_dump()
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except Exception as error:
        raise HTTPException(status_code=500, detail="Clinical prediction could not be completed.") from error


@app.post("/api/mri/segment", tags=["MRI"])
async def mri_segment(request: Request, file: UploadFile = File(..., description="ACDC-style HDF5 volume with an `image` dataset (.h5 or .hdf5)")):
    return await _segment_upload(request, file)


@app.post("/api/combined/report", tags=["Combined"])
async def combined_report(
    request: Request,
    clinical: str | None = Form(default=None, description="Optional JSON object with the 13 clinical inputs. Use verified category descriptions or legacy integer codes; thal remains numeric."),
    file: UploadFile | None = File(default=None, description="Optional HDF5 MRI volume (.h5 or .hdf5)."),
):
    if clinical is None and file is None:
        raise HTTPException(status_code=422, detail="Provide clinical input, an MRI file, or both.")
    registry = _registry(request)
    clinical_result = None
    mri_result = None
    if clinical is not None:
        try:
            clinical_input = ClinicalInput.model_validate_json(clinical)
            clinical_result = predict_clinical(registry, clinical_input).model_dump()
        except ValueError as error:
            raise HTTPException(status_code=422, detail=f"Invalid clinical input: {error}") from error
        except Exception as error:
            raise HTTPException(status_code=503, detail="Clinical prediction model is unavailable.") from error
    if file is not None:
        mri_result = await _segment_upload(request, file)
    return {
        "clinical_result": clinical_result,
        "mri_result": mri_result,
        "interpretation": (
            "Separate Cleveland binary clinical prediction and ACDC anatomical MRI segmentation. "
            "The datasets do not contain matched patient records; outputs are not averaged and do not form a validated multimodal diagnosis."
        ),
    }
