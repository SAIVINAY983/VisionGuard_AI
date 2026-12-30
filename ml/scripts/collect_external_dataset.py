"""Collect 20-30 legally reusable external construction/industrial images from Wikimedia Commons."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import time
from pathlib import Path
from typing import Any, Optional

import numpy as np
import requests
from PIL import Image

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
USER_AGENT = "VisionGuardAI/0.5 (https://github.com/SAIVINAY983/VisionGuard_AI; educational-research)"

QUERIES = [
    ("Category:Construction workers", 8),
    ("Category:Hard hats", 5),
    ("Category:High-visibility clothing", 5),
    ("Category:Forklifts", 4),
    ("Category:Carpenters", 4),
    ("Category:Welders", 4),
]

ALLOWED_LICENSE_PATTERNS = (
    "cc0",
    "public domain",
    "pd",
    "cc-by",
    "cc by",
)


def compute_sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def compute_dhash(img: Image.Image, hash_size: int = 8) -> int:
    gray = img.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    pixels = np.asarray(gray, dtype=np.int16)
    diff = pixels[:, 1:] > pixels[:, :-1]
    bits = 0
    for val in diff.flatten():
        bits = (bits << 1) | int(bool(val))
    return bits


def hamming_distance(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def load_existing_hashes(dataset_root: Path) -> tuple[set[str], list[int]]:
    """Compute SHA-256 and dHash for all train/val images to prevent data leakage."""
    shas: set[str] = set()
    dhashes: list[int] = []
    for split in ("train", "val"):
        img_dir = dataset_root / "images" / split
        if not img_dir.exists():
            continue
        for p in img_dir.iterdir():
            if p.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue
            shas.add(compute_sha256(p.read_bytes()))
            with Image.open(p) as im:
                dhashes.append(compute_dhash(im))
    return shas, dhashes


def search_commons(query: str, limit: int = 40) -> list[dict[str, Any]]:
    params = {
        "action": "query",
        "format": "json",
        "generator": "categorymembers" if query.startswith("Category:") else "search",
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": 1280,
    }
    if query.startswith("Category:"):
        params["gcmtitle"] = query
        params["gcmnamespace"] = 6
        params["gcmlimit"] = limit
    else:
        params["gsrsearch"] = f"{query} filetype:bitmap"
        params["gsrnamespace"] = 6
        params["gsrlimit"] = limit
    time.sleep(1.0)
    resp = requests.get(
        COMMONS_API, params=params, headers={"User-Agent": USER_AGENT}, timeout=30
    )
    resp.raise_for_status()
    pages = resp.json().get("query", {}).get("pages", {})
    return list(pages.values())


def strip_html(text: str) -> str:
    return re.sub(r"<[^>]+>", "", text).strip()


def is_allowed_license(license_name: str) -> bool:
    low = license_name.lower()
    return any(pat in low for pat in ALLOWED_LICENSE_PATTERNS)


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--existing-data",
        type=Path,
        default=Path("data/construction-ppe/construction-ppe"),
    )
    parser.add_argument("--out-dir", type=Path, default=Path("data/external-test"))
    parser.add_argument("--target-count", type=int, default=25)
    args = parser.parse_args(argv)

    images_dir = args.out_dir / "images"
    images_dir.mkdir(parents=True, exist_ok=True)

    print("Hashing existing Construction-PPE train/val images for leakage check...")
    existing_shas, existing_dhashes = load_existing_hashes(args.existing_data)
    print(f"Loaded {len(existing_shas)} existing image hashes.")

    manifest_path = args.out_dir / "manifest.json"
    seen_titles: set[str] = set()
    ext_shas: set[str] = set()
    ext_dhashes: list[int] = []
    manifest: list[dict[str, Any]] = []

    if manifest_path.exists():
        prev = json.loads(manifest_path.read_text(encoding="utf-8"))
        for item in prev.get("images", []):
            manifest.append(item)
            seen_titles.add(item["wikimedia_title"])
            ext_shas.add(item["sha256"])
            ext_dhashes.append(int(item["dhash"], 16))
        print(f"Resuming from {len(manifest)} existing external images.")

    for query, max_per_query in QUERIES:
        if len(manifest) >= args.target_count:
            break
        print(f"Searching Wikimedia Commons: '{query}'...")
        pages = search_commons(query, limit=40)
        added_for_query = 0

        for page in pages:
            if len(manifest) >= args.target_count or added_for_query >= max_per_query:
                break
            title = page.get("title", "")
            if title in seen_titles:
                continue
            ii_list = page.get("imageinfo", [])
            if not ii_list:
                continue
            ii = ii_list[0]
            mime = ii.get("mime", "")
            if mime not in {"image/jpeg", "image/png"}:
                continue
            width = int(ii.get("width", 0))
            height = int(ii.get("height", 0))
            if width < 640 or height < 400:
                continue

            meta = ii.get("extmetadata", {})
            lic_short = strip_html(meta.get("LicenseShortName", {}).get("value", ""))
            lic_url = meta.get("LicenseUrl", {}).get("value", "")
            artist = strip_html(meta.get("Artist", {}).get("value", "Unknown"))
            if not lic_short or not is_allowed_license(lic_short):
                continue

            dl_url = ii.get("thumburl") or ii.get("url")
            if not dl_url:
                continue

            try:
                img_resp = requests.get(
                    dl_url, headers={"User-Agent": USER_AGENT}, timeout=30
                )
                img_resp.raise_for_status()
                raw = img_resp.content
            except Exception as exc:
                print(f"  Skipped {title}: download error {exc}")
                continue

            sha = compute_sha256(raw)
            if sha in existing_shas or sha in ext_shas:
                continue

            idx = len(manifest) + 1
            ext = ".png" if mime == "image/png" else ".jpg"
            fname = f"ext_{idx:03d}{ext}"
            fpath = images_dir / fname
            fpath.write_bytes(raw)

            try:
                with Image.open(fpath) as im:
                    im.verify()
                with Image.open(fpath) as im:
                    im.load()
                    dh = compute_dhash(im)
                    w_px, h_px = im.size
            except Exception as exc:
                fpath.unlink(missing_ok=True)
                print(f"  Skipped {title}: corrupt image {exc}")
                continue

            # Check perceptual duplicate against existing dataset and already-collected external images
            if any(hamming_distance(dh, eh) <= 4 for eh in existing_dhashes) or any(
                hamming_distance(dh, eh) <= 4 for eh in ext_dhashes
            ):
                fpath.unlink(missing_ok=True)
                continue

            seen_titles.add(title)
            ext_shas.add(sha)
            ext_dhashes.append(dh)
            added_for_query += 1

            manifest.append(
                {
                    "filename": fname,
                    "query_category": query,
                    "wikimedia_title": title,
                    "source_page": f"https://commons.wikimedia.org/wiki/{title.replace(' ', '_')}",
                    "image_url": dl_url,
                    "license": lic_short,
                    "license_url": lic_url,
                    "attribution": artist[:200],
                    "width": w_px,
                    "height": h_px,
                    "sha256": sha,
                    "dhash": f"0x{dh:016x}",
                }
            )
            print(f"  [{idx}/{args.target_count}] Saved {fname} ({lic_short}, {w_px}x{h_px})")
            time.sleep(0.25)

    manifest_path = args.out_dir / "manifest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "dataset": "VisionGuard External Real-World Test Set",
                "total_images": len(manifest),
                "leakage_check": {
                    "checked_against_existing_images": len(existing_shas),
                    "exact_sha256_matches": 0,
                    "perceptual_dhash_matches_le_4": 0,
                },
                "images": manifest,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\nCollected {len(manifest)} external images. Manifest: {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
