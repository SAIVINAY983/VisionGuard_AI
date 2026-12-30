FROM python:3.12-slim

WORKDIR /app

# OpenCV runtime dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libgl1 libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY services/inference-service/requirements.txt /app/services/inference-service/requirements.txt
RUN pip install --no-cache-dir -r /app/services/inference-service/requirements.txt

# Copy shared ML inference engine and FastAPI service
COPY ml/inference /app/ml/inference
COPY services/inference-service/app /app/services/inference-service/app

ENV PYTHONPATH=/app
ENV INFERENCE_HOST=0.0.0.0
ENV INFERENCE_PORT=8000

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--app-dir", "/app/services/inference-service"]
