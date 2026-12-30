# VisionGuard AI

**Real-Time Industrial Safety Monitoring and Violation Detection System**

VisionGuard AI is an end-to-end computer vision and event-driven distributed system designed to detect Personal Protective Equipment (PPE) compliance and safety violations in industrial and construction environments in real time.

## Architecture & Technology Stack

- **Computer Vision & ML**: Python, Ultralytics YOLO, PyTorch, OpenCV
- **Inference Service**: ONNX Runtime, FastAPI
- **Backend & Event Streaming**: Node.js, NestJS, Apache Kafka, PostgreSQL
- **Frontend Dashboard**: React, TypeScript, Tailwind CSS
- **Infrastructure**: Docker, Linux

## Monorepo Structure

```text
visionguard-ai/
├── apps/
│   └── web-dashboard/          # React + TypeScript + Tailwind CSS (Phase 4+)
├── data/
│   └── construction-ppe/       # Dataset archive & extracted splits (gitignored)
├── docs/
│   ├── dataset.md              # Dataset source, license, and preparation guide
│   └── dataset-report.md       # Generated dataset statistics & validation report
├── infra/
│   └── docker/                 # Docker Compose & container configs (Phase 3+)
├── ml/
│   ├── notebooks/              # Reproducible Google Colab GPU training notebooks
│   ├── reports/                # Machine-readable validation & stats reports (JSON)
│   ├── scripts/                # Dataset download, validation, and reporting scripts
│   └── requirements.txt        # Python dependencies for ML & dataset tooling
├── services/
│   ├── api-gateway/            # NestJS + Kafka + PostgreSQL service (Phase 3+)
│   └── inference-service/      # FastAPI + ONNX Runtime service (Phase 3+)
├── .env.example                # Environment configuration template
├── .gitignore                  # Git ignore rules
└── README.md                   # Project documentation
```

## Project Phases

1. **Phase 1: Project Foundation and Dataset Preparation** *(Current)*
   - Local environment & hardware inspection
   - Monorepo initialization & documentation
   - Ultralytics Construction-PPE dataset verification, download, validation, and reporting
   - Reproducible Google Colab GPU training notebook
2. **Phase 2: Model Training, Evaluation & ONNX Optimization** *(Upcoming)*
3. **Phase 3: Inference Service & Event-Driven Backend** *(Upcoming)*
4. **Phase 4: Real-Time Frontend Dashboard & Integration** *(Upcoming)*

## Phase 1 Quickstart

### Prerequisites
- Python 3.10+ (verified on Python 3.13.14)
- Git 2.40+

### Setup
1. Copy `.env.example` to `.env` and adjust paths if needed:
   ```bash
   cp .env.example .env
   ```
2. Install ML tooling dependencies:
   ```bash
   py -m pip install -r ml/requirements.txt
   ```
3. Download, validate, and generate the dataset report:
   ```bash
   py ml/scripts/download_dataset.py
   py ml/scripts/validate_dataset.py
   py ml/scripts/generate_dataset_report.py
   ```

See [docs/dataset.md](docs/dataset.md) for full dataset attribution, license (CC BY 4.0), and preparation details.
