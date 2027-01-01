FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MPLBACKEND=Agg \
    PORT=8080

WORKDIR /app

COPY backend/requirements-cloudrun.txt ./backend/requirements-cloudrun.txt
RUN python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.16.0 \
    && python -m pip install --no-cache-dir -r backend/requirements-cloudrun.txt

COPY backend ./backend
COPY acdc_training.py heart_cleveland_upload.csv heart_disease_logistic_model.joblib \
    acdc_segmentation_best.pth acdc_segmentation_config.json ./

CMD ["sh", "-c", "exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
