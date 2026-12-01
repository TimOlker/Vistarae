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

"""Unit tests for completeness audit evaluation, filtering, and exemption flags (T036 / REQ-AUD-001 to REQ-AUD-005)."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock

import pytest
from vistarae_core.adapters.db.tables import POITable
from vistarae_core.adapters.repositories.poi_repo import SqlAlchemyPOIRepository


def _create_mock_poi_row(
    poi_id: uuid.UUID,
    user_id: uuid.UUID,
    name: str = "Test POI",
    hero_image_url: str = "https://example.com/photo.jpg",
    no_address: bool = False,
    no_websites: bool = False,
    street_address: str | None = None,
    official_url: str | None = None,
) -> MagicMock:
    row = MagicMock(spec=POITable)
    row.id = poi_id
    row.user_id = user_id
    row.name = name
    row.parent_poi_id = None
    row.hero_image_url = hero_image_url
    row.image_urls = [hero_image_url]
    row.no_address = no_address
    row.no_websites = no_websites
    row.street_address = street_address
    row.address = street_address
    row.city = "Seattle"
    row.state_province = "WA"
    row.country = "United States"
    row.postal_code = "98101"
    row.official_url = official_url
    row.wiki_url = None
    row.related_websites = []
    row.addresses = []
    row.dates_visited = []
    row.visited_dates = []
    row.tags = []
    row.created_at = datetime.now(UTC)
    row.updated_at = datetime.now(UTC)
    row.geom = "POINT(-122.3321 47.6062)"
    row.rating = 5
    row.recommended_duration_hours = 2.0
    row.recommended_visit_days = 1
    row.estimated_visit_time_notes = None
    row.want_to_visit_again = False
    row.already_visited = False
    row.visit_pending = True
    row.visit_state = "not_visited"
    row.source_type = "Manual"
    row.source_value = None
    row.description = None
    row.reason_to_visit = None
    row.locality = None
    row.admin_level_1 = None
    row.admin_level_2 = None
    row.country_code = "US"
    row.raw_geocoding = None
    row.directory_paths = []
    row.photo_directories = []
    row.states = ["WA"]
    row.countries = ["United States"]
    row.enrichment_status = "SUCCESS"
    return row


class TestPOIAuditFiltering:
    """Test suite for completeness audit query filtering."""

    @pytest.mark.asyncio
    async def test_audit_status_complete_filter_sql(self) -> None:
        session = AsyncMock()
        user_id = uuid.uuid4()
        poi_id = uuid.uuid4()

        row = _create_mock_poi_row(
            poi_id=poi_id,
            user_id=user_id,
            street_address="1st Ave",
            official_url="https://example.com",
        )

        count_res = MagicMock()
        count_res.scalar.return_value = 1
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = [row]
        data_res = MagicMock()
        data_res.scalars.return_value = scalars_mock

        session.execute.side_effect = [count_res, data_res]

        repo = SqlAlchemyPOIRepository(session)
        pois, total = await repo.list_pois(
            user_id=user_id,
            audit_status="complete",
        )

        assert total == 1
        assert len(pois) == 1

        # Check SQL compiled statements include audit filters
        calls = session.execute.call_args_list
        assert len(calls) == 2
        for call_item in calls:
            stmt = call_item[0][0]
            sql_str = str(stmt.compile(compile_kwargs={"literal_binds": False}))
            assert "pois.no_address" in sql_str
            assert "pois.no_websites" in sql_str

    @pytest.mark.asyncio
    async def test_audit_status_needs_action_filter_sql(self) -> None:
        session = AsyncMock()
        user_id = uuid.uuid4()
        poi_id = uuid.uuid4()

        row = _create_mock_poi_row(
            poi_id=poi_id,
            user_id=user_id,
            street_address=None,
            official_url=None,
        )

        count_res = MagicMock()
        count_res.scalar.return_value = 1
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = [row]
        data_res = MagicMock()
        data_res.scalars.return_value = scalars_mock

        session.execute.side_effect = [count_res, data_res]

        repo = SqlAlchemyPOIRepository(session)
        pois, total = await repo.list_pois(
            user_id=user_id,
            audit_status="needs_action",
        )

        assert total == 1
        assert len(pois) == 1

        calls = session.execute.call_args_list
        assert len(calls) == 2
        for call_item in calls:
            stmt = call_item[0][0]
            sql_str = str(stmt.compile(compile_kwargs={"literal_binds": False}))
            assert "pois.no_address" in sql_str
            assert "pois.no_websites" in sql_str

    @pytest.mark.asyncio
    async def test_audit_status_missing_address_filter_sql(self) -> None:
        session = AsyncMock()
        user_id = uuid.uuid4()
        poi_id = uuid.uuid4()

        row = _create_mock_poi_row(
            poi_id=poi_id,
            user_id=user_id,
            street_address=None,
        )

        count_res = MagicMock()
        count_res.scalar.return_value = 1
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = [row]
        data_res = MagicMock()
        data_res.scalars.return_value = scalars_mock

        session.execute.side_effect = [count_res, data_res]

        repo = SqlAlchemyPOIRepository(session)
        pois, total = await repo.list_pois(
            user_id=user_id,
            audit_status="missing_address",
        )

        assert total == 1
        assert len(pois) == 1

        calls = session.execute.call_args_list
        assert len(calls) == 2
        for call_item in calls:
            stmt = call_item[0][0]
            sql_str = str(stmt.compile(compile_kwargs={"literal_binds": False}))
            assert "pois.no_address" in sql_str

    @pytest.mark.asyncio
    async def test_audit_status_missing_websites_filter_sql(self) -> None:
        session = AsyncMock()
        user_id = uuid.uuid4()
        poi_id = uuid.uuid4()

        row = _create_mock_poi_row(
            poi_id=poi_id,
            user_id=user_id,
            official_url=None,
        )

        count_res = MagicMock()
        count_res.scalar.return_value = 1
        scalars_mock = MagicMock()
        scalars_mock.all.return_value = [row]
        data_res = MagicMock()
        data_res.scalars.return_value = scalars_mock

        session.execute.side_effect = [count_res, data_res]

        repo = SqlAlchemyPOIRepository(session)
        pois, total = await repo.list_pois(
            user_id=user_id,
            audit_status="missing_websites",
        )

        assert total == 1
        assert len(pois) == 1

        calls = session.execute.call_args_list
        assert len(calls) == 2
        for call_item in calls:
            stmt = call_item[0][0]
            sql_str = str(stmt.compile(compile_kwargs={"literal_binds": False}))
            assert "pois.no_websites" in sql_str
