FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    MPLBACKEND=Agg \
    PORT=7860 \
    CARDIOVISION_ASSET_DIR=/tmp/cardiovision-assets

WORKDIR /app

COPY backend/requirements-huggingface.txt ./backend/requirements-huggingface.txt
RUN python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.16.0 \
    && python -m pip install --no-cache-dir -r backend/requirements-huggingface.txt \
    && useradd --create-home --uid 1000 --shell /usr/sbin/nologin cardiovision

COPY --chown=cardiovision:cardiovision backend ./backend
COPY --chown=cardiovision:cardiovision acdc_training.py ./

USER cardiovision

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=10s --start-period=30m --retries=3 \
    CMD python -c "import json, urllib.request; health=json.load(urllib.request.urlopen('http://127.0.0.1:7860/health', timeout=5)); assert health['status']=='ok' and health['clinical_model_available'] and health['mri_model_available']"

CMD ["sh", "-c", "exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
