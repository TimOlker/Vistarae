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

"""Unit tests for CSV list assignment and dual-attachment on commit (T017 / REQ-LST-001, REQ-LST-003, REQ-LST-004, REQ-LST-005)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock

import pytest
from vistarae_core.domain.entities import POI, IngestCandidate, IngestJob
from vistarae_core.domain.value_objects import (
    IngestCandidatePhaseState,
    IngestDisposition,
    IngestJobStatus,
    WGS84Point,
)

from services.ingest.services.staging_service import StagingService


@pytest.mark.asyncio
async def test_commit_job_attaches_created_and_merged_pois_to_target_list() -> None:
    """Verifies candidate commit dual-attaches both created and updated POIs to job.target_list_id."""
    user_id = uuid.uuid4()
    job_id = uuid.uuid4()
    target_list_id = uuid.uuid4()
    created_poi_id = uuid.uuid4()
    existing_poi_id = uuid.uuid4()

    # Candidate 1: Accept -> Create New POI
    new_candidate = IngestCandidate(
        id=uuid.uuid4(),
        user_id=user_id,
        job_id=job_id,
        row_index=0,
        poi_name="Cascade Pass Trailhead",
        recommended_disposition=IngestDisposition.ACCEPT,
        user_disposition=IngestDisposition.ACCEPT,
        latitude=Decimal("48.5112"),
        longitude=Decimal("-121.0594"),
        hero_image_url="https://example.com/cascade.jpg",
        phase_state=IngestCandidatePhaseState.PHASE_1_TRIAGE,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )

    # Candidate 2: Update Existing -> Merge with existing POI
    merged_candidate = IngestCandidate(
        id=uuid.uuid4(),
        user_id=user_id,
        job_id=job_id,
        row_index=1,
        poi_name="Sahale Arm Viewpoint",
        recommended_disposition=IngestDisposition.UPDATE_EXISTING,
        user_disposition=IngestDisposition.UPDATE_EXISTING,
        matched_existing_poi_id=existing_poi_id,
        latitude=Decimal("48.5150"),
        longitude=Decimal("-121.0500"),
        hero_image_url="https://example.com/sahale.jpg",
        phase_state=IngestCandidatePhaseState.PHASE_1_TRIAGE,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )

    mock_candidate_repo = MagicMock()
    mock_candidate_repo.list_by_job = AsyncMock(return_value=[new_candidate, merged_candidate])
    mock_candidate_repo.purge_by_job = AsyncMock(return_value=2)

    created_poi = POI(
        id=created_poi_id,
        user_id=user_id,
        name="Cascade Pass Trailhead",
        hero_image_url="https://example.com/cascade.jpg",
        geom=WGS84Point(lat=48.5112, lon=-121.0594),
    )

    existing_poi = POI(
        id=existing_poi_id,
        user_id=user_id,
        name="Sahale Arm Viewpoint",
        hero_image_url="https://example.com/sahale.jpg",
        geom=WGS84Point(lat=48.5150, lon=-121.0500),
    )

    mock_poi_repo = MagicMock()
    mock_poi_repo.create = AsyncMock(return_value=created_poi)
    mock_poi_repo.get_by_id = AsyncMock(return_value=existing_poi)
    mock_poi_repo.update = AsyncMock(return_value=existing_poi)
    mock_poi_repo.bulk_attach_lists = AsyncMock()

    job = IngestJob(
        id=job_id,
        user_id=user_id,
        job_status=IngestJobStatus.PENDING,
        total_rows=2,
        processed_rows=2,
        duplicate_payloads=[],
        target_list_id=target_list_id,
        error_summary=[],
    )

    mock_ingest_repo = MagicMock()
    mock_ingest_repo.get_job_by_id = AsyncMock(return_value=job)

    service = StagingService(
        candidate_repo=mock_candidate_repo,
        poi_repo=mock_poi_repo,
        ingest_repo=mock_ingest_repo,
    )

    total, created, merged = await service.commit_job(user_id, job_id)

    assert total == 2
    assert created == [created_poi_id]
    assert merged == [existing_poi_id]

    # Verify dual-attachment was called with both created and merged IDs
    mock_poi_repo.bulk_attach_lists.assert_awaited_once_with(
        user_id=user_id,
        poi_ids=[created_poi_id, existing_poi_id],
        list_ids=[target_list_id],
    )


@pytest.mark.asyncio
async def test_commit_job_without_target_list_does_not_attach() -> None:
    """Verifies candidate commit skips bulk_attach_lists when target_list_id is None."""
    user_id = uuid.uuid4()
    job_id = uuid.uuid4()
    created_poi_id = uuid.uuid4()

    candidate = IngestCandidate(
        id=uuid.uuid4(),
        user_id=user_id,
        job_id=job_id,
        row_index=0,
        poi_name="Diablo Lake Overlook",
        recommended_disposition=IngestDisposition.ACCEPT,
        user_disposition=IngestDisposition.ACCEPT,
        latitude=Decimal("48.7123"),
        longitude=Decimal("-121.1345"),
        hero_image_url="https://example.com/diablo.jpg",
        phase_state=IngestCandidatePhaseState.PHASE_1_TRIAGE,
        created_at=datetime.now(UTC),
        updated_at=datetime.now(UTC),
    )

    mock_candidate_repo = MagicMock()
    mock_candidate_repo.list_by_job = AsyncMock(return_value=[candidate])
    mock_candidate_repo.purge_by_job = AsyncMock(return_value=1)

    created_poi = POI(
        id=created_poi_id,
        user_id=user_id,
        name="Diablo Lake Overlook",
        hero_image_url="https://example.com/diablo.jpg",
        geom=WGS84Point(lat=48.7123, lon=-121.1345),
    )

    mock_poi_repo = MagicMock()
    mock_poi_repo.create = AsyncMock(return_value=created_poi)
    mock_poi_repo.bulk_attach_lists = AsyncMock()

    job = IngestJob(
        id=job_id,
        user_id=user_id,
        job_status=IngestJobStatus.PENDING,
        total_rows=1,
        processed_rows=1,
        duplicate_payloads=[],
        target_list_id=None,
        error_summary=[],
    )

    mock_ingest_repo = MagicMock()
    mock_ingest_repo.get_job_by_id = AsyncMock(return_value=job)

    service = StagingService(
        candidate_repo=mock_candidate_repo,
        poi_repo=mock_poi_repo,
        ingest_repo=mock_ingest_repo,
    )

    total, created, merged = await service.commit_job(user_id, job_id)

    assert total == 1
    assert created == [created_poi_id]
    assert merged == []
    assert not mock_poi_repo.bulk_attach_lists.called
