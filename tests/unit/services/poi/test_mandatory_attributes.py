# Copyright (c) 2026 Tim Olker
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# SPDX-License-Identifier: Apache-2.0

"""Unit tests for mandatory location coordinates and photo URL enforcement (REQ-INV-001..003)."""

from __future__ import annotations

import uuid
from decimal import Decimal
from unittest.mock import AsyncMock

import pytest
from pydantic import ValidationError
from vistarae_core.domain.entities import IngestCandidate
from vistarae_core.domain.enums import IngestDisposition
from vistarae_core.schemas.poi import POICreateRequest, POIUpdateRequest

from services.ingest.services.staging_service import StagingService


def test_poi_create_schema_requires_location_and_photo():
    """Verify POICreateRequest rejects payloads missing coordinates or photo."""
    # Missing hero_image_url
    with pytest.raises(ValidationError):
        POICreateRequest(
            name="No Photo Overlook",
            lat=47.6062,
            lon=-122.3321,
            hero_image_url="",
        )

    # Missing lat/lon
    with pytest.raises(ValidationError):
        POICreateRequest(  # type: ignore[call-arg]
            name="No Coords Overlook",
            hero_image_url="https://example.com/overlook.jpg",
        )


def test_poi_update_schema_rejects_empty_photo_or_coords():
    """Verify POIUpdateRequest rejects updates that attempt to clear hero_image_url."""
    # Attempting to set empty hero_image_url
    with pytest.raises(ValidationError):
        POIUpdateRequest(
            name="Updated Overlook",
            hero_image_url="",
        )


@pytest.mark.asyncio
async def test_staging_service_commit_rejects_candidate_without_location():
    """Verify StagingService.commit_job blocks candidate missing GPS coordinates."""
    user_id = uuid.uuid4()
    job_id = uuid.uuid4()

    mock_candidate_repo = AsyncMock()
    mock_poi_repo = AsyncMock()
    mock_ingest_repo = AsyncMock()

    candidate_no_coords = IngestCandidate(
        id=uuid.uuid4(),
        user_id=user_id,
        job_id=job_id,
        row_index=1,
        poi_name="Unlocated Summit",
        latitude=None,
        longitude=None,
        hero_image_url="https://example.com/summit.jpg",
        user_disposition=IngestDisposition.ACCEPT,
    )

    mock_candidate_repo.list_by_job.return_value = [candidate_no_coords]

    service = StagingService(
        candidate_repo=mock_candidate_repo,
        poi_repo=mock_poi_repo,
        ingest_repo=mock_ingest_repo,
    )

    with pytest.raises(
        ValueError, match="Cannot commit candidate .* without geographic coordinates"
    ):
        await service.commit_job(user_id=user_id, job_id=job_id)


@pytest.mark.asyncio
async def test_staging_service_commit_rejects_candidate_without_photo():
    """Verify StagingService.commit_job blocks candidate missing hero_image_url."""
    user_id = uuid.uuid4()
    job_id = uuid.uuid4()

    mock_candidate_repo = AsyncMock()
    mock_poi_repo = AsyncMock()
    mock_ingest_repo = AsyncMock()

    candidate_no_photo = IngestCandidate(
        id=uuid.uuid4(),
        user_id=user_id,
        job_id=job_id,
        row_index=1,
        poi_name="Photoless View",
        latitude=Decimal("47.6062"),
        longitude=Decimal("-122.3321"),
        hero_image_url=None,
        user_disposition=IngestDisposition.ACCEPT,
    )

    mock_candidate_repo.list_by_job.return_value = [candidate_no_photo]

    service = StagingService(
        candidate_repo=mock_candidate_repo,
        poi_repo=mock_poi_repo,
        ingest_repo=mock_ingest_repo,
    )

    with pytest.raises(ValueError, match="Cannot commit candidate .* without a photo URL"):
        await service.commit_job(user_id=user_id, job_id=job_id)
