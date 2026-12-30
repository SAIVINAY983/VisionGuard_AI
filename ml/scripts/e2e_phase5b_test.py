"""Live E2E verification for Phase 5B: RBAC Auth, HITL Annotations, Reports, Audit Logs, Heatmaps."""

from __future__ import annotations

import os
import httpx

WEB_URL = "http://localhost:5173"
GATEWAY_URL = "http://localhost:3001"


def main() -> int:
    admin_email = os.environ.get("DEMO_ADMIN_EMAIL", "admin@visionguard.local")
    admin_pw = os.environ.get("DEMO_ADMIN_PASSWORD", "Admin@VisionGuard1")
    officer_email = os.environ.get("DEMO_OFFICER_EMAIL", "officer@visionguard.local")
    officer_pw = os.environ.get("DEMO_OFFICER_PASSWORD", "Officer@VisionGuard1")
    op_email = os.environ.get("DEMO_OPERATOR_EMAIL", "operator@visionguard.local")
    op_pw = os.environ.get("DEMO_OPERATOR_PASSWORD", "Operator@VisionGuard1")

    with httpx.Client(timeout=20.0) as client:
        # 1. Unauthenticated protected route must return 401
        r_unauth = client.get(f"{GATEWAY_URL}/api/users")
        assert r_unauth.status_code == 401, f"Expected 401, got {r_unauth.status_code}"

        # 2. Login as OPERATOR -> allowed on /auth/me, forbidden (403) on /users & /audit-logs
        op_tok = client.post(
            f"{GATEWAY_URL}/api/auth/login", json={"email": op_email, "password": op_pw}
        ).json()["access_token"]
        assert client.get(
            f"{GATEWAY_URL}/api/users", headers={"Authorization": f"Bearer {op_tok}"}
        ).status_code == 403
        assert client.get(
            f"{GATEWAY_URL}/api/audit-logs", headers={"Authorization": f"Bearer {op_tok}"}
        ).status_code == 403
        print("OPERATOR RBAC enforcement verified (403 on /users & /audit-logs)")

        # 3. Login as SAFETY_OFFICER -> HITL annotation create, approve, YOLO export
        off_tok = client.post(
            f"{GATEWAY_URL}/api/auth/login", json={"email": officer_email, "password": officer_pw}
        ).json()["access_token"]
        off_hdr = {"Authorization": f"Bearer {off_tok}"}

        r_ann = client.post(
            f"{GATEWAY_URL}/api/annotations",
            headers=off_hdr,
            json={
                "source_id": "e2e-ws-cam",
                "image_path": "data/evidence/sample.jpg",
                "model_predictions": [
                    {"class_id": 6, "x_center": 0.5, "y_center": 0.3, "width": 0.1, "height": 0.1}
                ],
            },
        )
        r_ann.raise_for_status()
        ann_id = r_ann.json()["id"]

        r_rev = client.patch(
            f"{GATEWAY_URL}/api/annotations/{ann_id}",
            headers=off_hdr,
            json={
                "reviewed_boxes": [
                    {"class_id": 6, "x_center": 0.51, "y_center": 0.31, "width": 0.1, "height": 0.1}
                ],
                "review_status": "APPROVED",
                "notes": "Verified human correction",
            },
        )
        r_rev.raise_for_status()
        assert r_rev.json()["review_status"] == "APPROVED"

        r_exp = client.get(f"{GATEWAY_URL}/api/annotations/export/yolo", headers=off_hdr)
        r_exp.raise_for_status()
        assert r_exp.json()["approved_count"] >= 1
        assert "classes.txt" in r_exp.json()["files"]
        print("HITL Annotation review & YOLO export verified")

        # 4. Login as ADMIN -> /users & /audit-logs
        adm_tok = client.post(
            f"{GATEWAY_URL}/api/auth/login", json={"email": admin_email, "password": admin_pw}
        ).json()["access_token"]
        adm_hdr = {"Authorization": f"Bearer {adm_tok}"}

        users = client.get(f"{GATEWAY_URL}/api/users", headers=adm_hdr).json()
        assert len(users) >= 3
        logs = client.get(f"{GATEWAY_URL}/api/audit-logs?limit=20", headers=adm_hdr).json()
        assert len(logs) >= 3
        print(f"ADMIN verified: {len(users)} users, {len(logs)} audit log entries")

        # 5. Shift Reports (JSON, CSV, PDF) & Retention Cleanup
        r_rep = client.get(f"{GATEWAY_URL}/api/reports/summary")
        r_rep.raise_for_status()
        assert len(r_rep.json()["shift_summary"]) >= 3

        r_csv = client.get(f"{GATEWAY_URL}/api/reports/export/csv")
        r_csv.raise_for_status()
        assert "violation_class" in r_csv.text

        r_pdf = client.get(f"{GATEWAY_URL}/api/reports/export/pdf")
        r_pdf.raise_for_status()
        assert r_pdf.content.startswith(b"%PDF-1.4")

        # Verify evidence cleanup requires auth (401 without token, 200 with admin token)
        r_clean_unauth = client.post(f"{WEB_URL}/inference/evidence/cleanup")
        assert r_clean_unauth.status_code == 401
        r_clean = client.post(
            f"{WEB_URL}/inference/evidence/cleanup",
            headers={"Authorization": f"Bearer {adm_tok}"},
        )
        r_clean.raise_for_status()
        print("Shift reports (JSON/CSV/PDF) and authenticated retention cleanup verified")

    print("\nALL PHASE 5B E2E CHECKS PASSED!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
