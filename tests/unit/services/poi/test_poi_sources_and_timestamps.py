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

"""Unit tests for POI source tracking and timestamp immutability (US1)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from vistarae_core.adapters.repositories.poi_repo import SqlAlchemyPOIRepository
from vistarae_core.domain.entities import POI
from vistarae_core.domain.value_objects import SourceType, WGS84Point


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.add = MagicMock()
    session.flush = AsyncMock()
    return session


@pytest.mark.asyncio
async def test_poi_creation_persists_source_type_and_source_value(mock_session):
    """REQ-SRC-001 & REQ-SRC-002: Verify source_type and source_value are persisted."""
    repo = SqlAlchemyPOIRepository(mock_session)

    user_id = uuid4()
    poi = POI(
        id=uuid4(),
        user_id=user_id,
        name="Source Test POI",
        geom=WGS84Point(lat=47.6062, lon=-122.3321),
        hero_image_url="https://example.com/photo.jpg",
        source_type=SourceType.CSV,
        source_value="vacation_itinerary.csv",
    )

    _ = await repo.create(poi)

    assert mock_session.add.called
    added_row = mock_session.add.call_args[0][0]
    assert added_row.source_type == "CSV"
    assert added_row.source_value == "vacation_itinerary.csv"
    assert added_row.created_at is not None
    assert added_row.updated_at is not None


@pytest.mark.asyncio
async def test_poi_creation_defaults_to_manual_source(mock_session):
    """REQ-SRC-003: Manual creation defaults to Manual source with None value."""
    repo = SqlAlchemyPOIRepository(mock_session)

    user_id = uuid4()
    poi = POI(
        id=uuid4(),
        user_id=user_id,
        name="Manual Test POI",
        geom=WGS84Point(lat=47.6062, lon=-122.3321),
        hero_image_url="https://example.com/photo.jpg",
    )

    await repo.create(poi)

    added_row = mock_session.add.call_args[0][0]
    assert added_row.source_type == "Manual"
    assert added_row.source_value is None


@pytest.mark.asyncio
async def test_poi_update_preserves_created_at_and_bumps_updated_at(mock_session):
    """REQ-SRC-004 & REQ-SRC-005: created_at is immutable and updated_at updates."""
    repo = SqlAlchemyPOIRepository(mock_session)

    poi_id = uuid4()
    user_id = uuid4()
    initial_created = datetime.now(UTC) - timedelta(days=5)
    initial_updated = datetime.now(UTC) - timedelta(days=5)

    mock_row = MagicMock()
    mock_row.id = poi_id
    mock_row.user_id = user_id
    mock_row.name = "Old Name"
    mock_row.geom = "POINT(-122.3321 47.6062)"
    mock_row.hero_image_url = "https://example.com/old.jpg"
    mock_row.source_type = "Manual"
    mock_row.source_value = None
    mock_row.created_at = initial_created
    mock_row.updated_at = initial_updated
    mock_row.parent_poi_id = None
    mock_row.addresses = []
    mock_row.city = None
    mock_row.states = []
    mock_row.countries = []
    mock_row.address = None
    mock_row.street_address = None
    mock_row.state_province = None
    mock_row.postal_code = None
    mock_row.country = None
    mock_row.official_url = None
    mock_row.wiki_url = None
    mock_row.image_urls = []
    mock_row.directory_paths = []
    mock_row.creation_metadata = {}
    mock_row.related_websites = []
    mock_row.no_address = False
    mock_row.no_websites = False
    mock_row.visit_state = "not_visited"
    mock_row.visited_dates = []
    mock_row.want_to_visit_again = False
    mock_row.already_visited = False
    mock_row.visit_pending = True
    mock_row.rating = None
    mock_row.estimated_cost = None
    mock_row.pricing_unit = None
    mock_row.recommended_duration_hours = None
    mock_row.recommended_visit_days = 1
    mock_row.estimated_visit_time_notes = None
    mock_row.enrichment_status = "SUCCESS"
    mock_row.region_geom = None
    mock_row.embedding = None
    mock_row.embedding_md5 = None

    result_mock = MagicMock()
    result_mock.scalar_one_or_none.return_value = mock_row
    mock_session.execute.return_value = result_mock

    # Update POI
    updated_poi = POI(
        id=poi_id,
        user_id=user_id,
        name="New Updated Name",
        geom=WGS84Point(lat=47.6062, lon=-122.3321),
        hero_image_url="https://example.com/new.jpg",
        created_at=datetime.now(UTC),  # attempted override
    )

    await repo.update(updated_poi)

    # created_at on row must NOT have changed
    assert mock_row.created_at == initial_created
    # updated_at on row must be recent
    assert mock_row.updated_at > initial_updated
    assert mock_row.name == "New Updated Name"
    assert mock_row.hero_image_url == "https://example.com/new.jpg"
