# Third-Party Notices & Attributions

This document distinguishes **original VisionGuard AI source code** (licensed under **GNU AGPL-3.0**, see [LICENSE](LICENSE)) from third-party model weights, datasets, media assets, and software dependencies.

---

## 1. Original Project Code
- **License**: **GNU Affero General Public License v3.0 (AGPL-3.0)** — complete official text in [LICENSE](LICENSE)
- **Scope**: Original application source code under `apps/`, `services/`, `ml/inference/`, `ml/scripts/`, `ml/tests/`, `ml/notebooks/`, `infra/`, and `docs/` (excluding third-party artifacts listed below).

---

## 2. Pretrained & Fine-Tuned Model Weights
- **Ultralytics YOLO11 (`yolo11n.pt`, `yolo11s.pt`)**:
  - **Upstream**: [Ultralytics](https://github.com/ultralytics/ultralytics) — **AGPL-3.0** (or separate commercial Ultralytics Enterprise License).
  - **Derived Trained Weights (`v1_yolo11n_25ep`, `v2_yolo11n_60ep`, `v3_yolo11s_40ep` — `.pt` and exported `.onnx`)**: Fine-tuned from Ultralytics AGPL-3.0 checkpoints. **Exporting a PyTorch checkpoint to ONNX format does NOT remove upstream AGPL-3.0 licensing obligations.**
  - **Distribution & Network Use Obligation**: Trained weight binaries are excluded from Git history (`*.pt`, `*.onnx` in `.gitignore`). If redistributed or deployed as a public network service (AGPL-3.0 Section 13), corresponding source code and licensing notices must be made available to users interacting remotely with the service.

---

## 3. Training & Sample Dataset
- **Ultralytics Construction-PPE Dataset**:
  - **Source**: [Ultralytics Construction-PPE](https://docs.ultralytics.com/datasets/detect/construction-ppe/)
  - **License**: **Creative Commons Attribution 4.0 International (CC BY 4.0)** — [creativecommons.org/licenses/by/4.0](https://creativecommons.org/licenses/by/4.0/)
  - **Use in Repository**: Used for training/validation (`800` train / `200` val, 12 classes) and sample images/video under `apps/web-dashboard/public/landing/`, `apps/web-dashboard/public/artifacts/samples/`, and `apps/web-dashboard/public/samples/`.

---

## 4. Runtime & Key Software Dependencies
| Component | License | Source |
| --- | --- | --- |
| **ONNX Runtime** | MIT License | https://github.com/microsoft/onnxruntime |
| **OpenCV (`opencv-python-headless`)** | Apache-2.0 | https://github.com/opencv/opencv-python |
| **FastAPI / Pydantic / Uvicorn** | MIT / BSD-3-Clause | PyPI |
| **confluent-kafka** | Apache-2.0 | https://github.com/confluentinc/confluent-kafka-python |
| **NestJS / React / Vite / Tailwind CSS / Socket.IO** | MIT | npm |
| **Apache Kafka 3.9.0** | Apache-2.0 | https://kafka.apache.org/ |
| **PostgreSQL 16** | PostgreSQL License | https://www.postgresql.org/ |
| **Google Fonts (`Space Grotesk`, `Inter`, `JetBrains Mono`)** | SIL Open Font License 1.1 (OFL) | https://fonts.google.com/ |

---

## 5. Independent External Test Images (Wikimedia Commons)
The 25 independent external evaluation images (`data/external-test/images/ext_001.jpg`–`ext_025.jpg`, excluded from Git history) remain under their original image-specific licenses below:

| File | Wikimedia Source | Attribution | License |
| --- | --- | --- | --- |
| `ext_001.jpg` | [File:Finishing up - geograph.org.uk - 1095403.jpg](https://commons.wikimedia.org/wiki/File:Finishing_up_-_geograph.org.uk_-_1095403.jpg) | brian lee | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| `ext_002.jpg` | [File:A worker wears a helmet and visor at a Hong Kong construction site during a heatwave.jpg](https://commons.wikimedia.org/wiki/File:A_worker_wears_a_helmet_and_visor_at_a_Hong_Kong_construction_site_during_a_heatwave.jpg) | Hong Kong Free Press | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `ext_003.jpg` | [File:CONSTRUCTION WORKERS TAKE LUNCH BREAK AT SITE OF EXPO '74 SITE OVERLOOKS THE COLUMBIA RIVER - NARA - 548120.jpg](https://commons.wikimedia.org/wiki/File:CONSTRUCTION_WORKERS_TAKE_LUNCH_BREAK_AT_SITE_OF_EXPO_'74_SITE_OVERLOOKS_THE_COLUMBIA_RIVER_-_NARA_-_548120.jpg) | David Falconer | Public domain |
| `ext_004.jpg` | [File:Chinese construction workers in Israel.jpg](https://commons.wikimedia.org/wiki/File:Chinese_construction_workers_in_Israel.jpg) | דוד שי | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `ext_005.jpg` | [File:Construction Site and a Worker.jpg](https://commons.wikimedia.org/wiki/File:Construction_Site_and_a_Worker.jpg) | Aayushadangol3 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `ext_006.jpg` | [File:Construction site of L3 Workers' Stadium Station (20180110174056).jpg](https://commons.wikimedia.org/wiki/File:Construction_site_of_L3_Workers'_Stadium_Station_(20180110174056).jpg) | N509FZ | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
| `ext_007.jpg` | [File:Construction site workers Seychelles.jpg](https://commons.wikimedia.org/wiki/File:Construction_site_workers_Seychelles.jpg) | Seychelles Nation | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `ext_008.jpg` | [File:Herman Heijenbrock, Sphinxfabriek Maastricht (2).jpg](https://commons.wikimedia.org/wiki/File:Herman_Heijenbrock,_Sphinxfabriek_Maastricht_(2).jpg) | Herman Heijenbrock | Public domain |
| `ext_009.jpg` | [File:La Industrial Madrileña, taller de modelado de galletas y bizcochos, de Compañy.jpg](https://commons.wikimedia.org/wiki/File:La_Industrial_Madrileña,_taller_de_modelado_de_galletas_y_bizcochos,_de_Compañy.jpg) | Manuel Compañy | Public domain |
| `ext_010.jpg` | [File:StateLibQld 1 153479 Industrial machinery in a factory in Brisbane, ca. 1915.jpg](https://commons.wikimedia.org/wiki/File:StateLibQld_1_153479_Industrial_machinery_in_a_factory_in_Brisbane,_ca._1915.jpg) | Unknown | Public domain |
| `ext_011.jpg` | [File:StateLibQld 1 51548 Machinists seated at industrial sewing machines at a Brisbane factory, ca. 1943.jpg](https://commons.wikimedia.org/wiki/File:StateLibQld_1_51548_Machinists_seated_at_industrial_sewing_machines_at_a_Brisbane_factory,_ca._1943.jpg) | Unknown | Public domain |
| `ext_012.jpg` | [File:Worker adjusts machinery in a workshop.jpg](https://commons.wikimedia.org/wiki/File:Worker_adjusts_machinery_in_a_workshop.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| `ext_013.jpg` | [File:'London Policemen' on duty at 'St James Park' in London. (cropped).jpg](https://commons.wikimedia.org/wiki/File:'London_Policemen'_on_duty_at_'St_James_Park'_in_London._(cropped).jpg) | Rudolph.A.furtado | Public domain |
| `ext_014.jpg` | [File:Archaeologist augering at an Archaeological Excavation at Crown Quarry, Old Ipswich Road, Ardleigh, Essex, January - February 2022.jpg](https://commons.wikimedia.org/wiki/File:Archaeologist_augering_at_an_Archaeological_Excavation_at_Crown_Quarry,_Old_Ipswich_Road,_Ardleigh,_Essex,_January_-_February_2022.jpg) | Colchester Archaeological Trust | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `ext_015.jpg` | [File:Archaeologists excavating a ring gully, at a watching brief at Poughill Road, Poughill, Bude, Cornwall, 2021-2022.jpg](https://commons.wikimedia.org/wiki/File:Archaeologists_excavating_a_ring_gully,_at_a_watching_brief_at_Poughill_Road,_Poughill,_Bude,_Cornwall,_2021-2022.jpg) | ISCA Archaeology | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `ext_016.jpg` | [File:Archaeologists excavating at Crown Quarry, Old Ipswich Road, Ardleigh, Essex, January - February 2022.jpg](https://commons.wikimedia.org/wiki/File:Archaeologists_excavating_at_Crown_Quarry,_Old_Ipswich_Road,_Ardleigh,_Essex,_January_-_February_2022.jpg) | Colchester Archaeological Trust. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `ext_017.jpg` | [File:Archaeologists surveying in a trench.jpg](https://commons.wikimedia.org/wiki/File:Archaeologists_surveying_in_a_trench.jpg) | LP B, Oxford Archaeology | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0) |
| `ext_018.jpg` | [File:"Exhaustion" and Sadness (4934343751).jpg](https://commons.wikimedia.org/wiki/File:"Exhaustion"_and_Sadness_(4934343751).jpg) | Pedro Ribeiro Simões from Lisboa, Portugal | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| `ext_019.jpg` | [File:'Opbouwwerker' Plein Den Haag (4959355985).jpg](https://commons.wikimedia.org/wiki/File:'Opbouwwerker'_Plein_Den_Haag_(4959355985).jpg) | FaceMePLS from The Hague, The Netherlands | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) |
| `ext_020.jpg` | [File:01 Hormigón para muestras.jpg](https://commons.wikimedia.org/wiki/File:01_Hormigón_para_muestras.jpg) | Tano4595 | [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5) |
| `ext_021.png` | [File:07307 Gwoździec.png](https://commons.wikimedia.org/wiki/File:07307_Gwoździec.png) | Silar | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `ext_022.jpg` | [File:07314 Gwoździec Projekt, sanok.jpg](https://commons.wikimedia.org/wiki/File:07314_Gwoździec_Projekt,_sanok.jpg) | Silar | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) |
| `ext_023.jpg` | [File:08-30-1955 13575 Arbeiders met krant (6305807855).jpg](https://commons.wikimedia.org/wiki/File:08-30-1955_13575_Arbeiders_met_krant_(6305807855).jpg) | IISG | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| `ext_024.jpg` | [File:110705-F-8384J-001 (6440545501).jpg](https://commons.wikimedia.org/wiki/File:110705-F-8384J-001_(6440545501).jpg) | NATO Training Mission-Afghanistan | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0) |
| `ext_025.jpg` | [File:111A1407.jpg](https://commons.wikimedia.org/wiki/File:111A1407.jpg) | Abubaker Elshikh | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) |
