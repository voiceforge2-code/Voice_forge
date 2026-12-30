"""Optional Object Storage (AWS S3 / Cloudflare R2 / GCS) adapter with automatic local fallback.

When S3_BUCKET (or GCS_BUCKET) is configured in environment variables, exported files
are uploaded to cloud object storage and their public/presigned URL is returned.
When unconfigured (or if the optional SDK is not installed), files remain safely served
from local FastAPI StaticFiles (/outputs and /separated) with zero errors.
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path
from typing import Any


def get_storage_status() -> dict[str, Any]:
    """Return active object storage configuration for /health (no network calls)."""
    s3_bucket = os.getenv("S3_BUCKET", "").strip()
    gcs_bucket = os.getenv("GCS_BUCKET", "").strip()
    if s3_bucket:
        return {
            "backend": "s3",
            "bucket": s3_bucket,
            "endpoint": os.getenv("S3_ENDPOINT_URL", "").strip() or "aws-default",
            "configured": True,
        }
    if gcs_bucket:
        return {
            "backend": "gcs",
            "bucket": gcs_bucket,
            "configured": True,
        }
    return {
        "backend": "local",
        "bucket": None,
        "configured": False,
    }


def upload_artifact(
    local_path: Path,
    object_key: str,
    local_url: str,
) -> dict[str, Any]:
    """Upload a generated file to S3/R2/GCS if configured; otherwise return local_url."""
    content_type = mimetypes.guess_type(local_path.name)[0] or "application/octet-stream"
    s3_bucket = os.getenv("S3_BUCKET", "").strip()
    gcs_bucket = os.getenv("GCS_BUCKET", "").strip()

    if s3_bucket:
        try:
            import boto3  # type: ignore[import-not-found]

            client_kwargs: dict[str, Any] = {}
            endpoint = os.getenv("S3_ENDPOINT_URL", "").strip()
            region = os.getenv("S3_REGION", "").strip() or os.getenv("AWS_REGION", "").strip()
            if endpoint:
                client_kwargs["endpoint_url"] = endpoint
            if region:
                client_kwargs["region_name"] = region
            if os.getenv("S3_ACCESS_KEY_ID") and os.getenv("S3_SECRET_ACCESS_KEY"):
                client_kwargs["aws_access_key_id"] = os.environ["S3_ACCESS_KEY_ID"]
                client_kwargs["aws_secret_access_key"] = os.environ["S3_SECRET_ACCESS_KEY"]

            s3 = boto3.client("s3", **client_kwargs)
            s3.upload_file(
                str(local_path),
                s3_bucket,
                object_key,
                ExtraArgs={"ContentType": content_type},
            )
            public_base = os.getenv("S3_PUBLIC_BASE_URL", "").strip().rstrip("/")
            if public_base:
                url = f"{public_base}/{object_key.lstrip('/')}"
            else:
                url = s3.generate_presigned_url(
                    "get_object",
                    Params={"Bucket": s3_bucket, "Key": object_key},
                    ExpiresIn=int(os.getenv("S3_PRESIGN_EXPIRY_SEC", "86400")),
                )
            return {"url": url, "storage_backend": "s3", "object_key": object_key}
        except Exception as exc:
            return {
                "url": local_url,
                "storage_backend": "local-fallback",
                "storage_warning": f"S3 upload skipped ({exc}); served locally.",
            }

    if gcs_bucket:
        try:
            from google.cloud import storage as gcs_storage  # type: ignore[import-not-found]

            client = gcs_storage.Client()
            bucket = client.bucket(gcs_bucket)
            blob = bucket.blob(object_key)
            blob.upload_from_filename(str(local_path), content_type=content_type)
            public_base = os.getenv("GCS_PUBLIC_BASE_URL", "").strip().rstrip("/")
            url = f"{public_base}/{object_key.lstrip('/')}" if public_base else blob.public_url
            return {"url": url, "storage_backend": "gcs", "object_key": object_key}
        except Exception as exc:
            return {
                "url": local_url,
                "storage_backend": "local-fallback",
                "storage_warning": f"GCS upload skipped ({exc}); served locally.",
            }

    return {"url": local_url, "storage_backend": "local", "object_key": object_key}
