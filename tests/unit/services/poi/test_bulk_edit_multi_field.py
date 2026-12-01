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

"""Unit tests for Explorer multi-select bulk edit multi_field action (US10 / REQ-BLK-001 to REQ-BLK-005)."""

from __future__ import annotations

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from vistarae_core.adapters.repositories.poi_repo import SqlAlchemyPOIRepository


@pytest.fixture
def mock_session():
    session = AsyncMock()
    session.add = MagicMock()
    session.flush = AsyncMock()
    return session


@pytest.mark.asyncio
async def test_bulk_edit_multi_field_mutations(mock_session):
    """REQ-BLK-001 to REQ-BLK-005: Atomic multi-field bulk editing preserves GPS and mutates core fields."""
    user_id = uuid4()
    poi1_id = uuid4()

    poi1 = MagicMock()
    poi1.id = poi1_id
    poi1.user_id = user_id
    poi1.name = "Kyoto Shrine"
    poi1.geom = "POINT(135.7681 35.0116)"
    poi1.street_address = "Old Street"
    poi1.city = "Old City"
    poi1.state_province = "Old State"
    poi1.admin_level_1 = "Old State"
    poi1.admin_level_2 = "Old County"
    poi1.country = "Japan"
    poi1.postal_code = "600-0000"
    poi1.addresses = [{"street": "Old Street", "city": "Old City", "country": "Japan"}]
    poi1.states = ["Old State"]
    poi1.countries = ["Japan"]
    poi1.recommended_duration_hours = 1.0
    poi1.recommended_visit_days = 1
    poi1.visited_dates = []
    poi1.already_visited = False
    poi1.want_to_visit_again = False
    poi1.visit_state = "not_visited"
    poi1.visit_pending = True
    poi1.updated_at = datetime.now(UTC)

    # Mock execute for query POIs
    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = [poi1]

    # Mock execute queries for tag lookup and tag attachment
    tag_result_mock = MagicMock()
    tag_result_mock.scalar_one_or_none.return_value = None

    mock_session.execute.side_effect = [
        result_mock,  # select pois
        tag_result_mock,  # lookup add_tag
        tag_result_mock,  # exists add_tag for poi1
        MagicMock(),  # delete tag
    ]

    repo = SqlAlchemyPOIRepository(mock_session)

    payload = {
        "street_address": "456 Main St",
        "city": "Kyoto",
        "state_province": "Kyoto Prefecture",
        "admin_level_1": "Kyoto Prefecture",
        "admin_level_2": "Nakagyo Ward",
        "country": "Japan",
        "postal_code": "604-8001",
        "recommended_duration_hours": 3.5,
        "recommended_visit_days": 2,
        "visited_date": "2026-04-15",
        "add_tag": "Must See",
        "delete_tag": "Draft",
    }

    count = await repo.bulk_edit(
        user_id=user_id,
        poi_ids=[poi1_id],
        action="multi_field",
        payload=payload,
    )

    assert count == 1
    assert poi1.street_address == "456 Main St"
    assert poi1.city == "Kyoto"
    assert poi1.state_province == "Kyoto Prefecture"
    assert poi1.admin_level_1 == "Kyoto Prefecture"
    assert poi1.admin_level_2 == "Nakagyo Ward"
    assert poi1.country == "Japan"
    assert poi1.postal_code == "604-8001"
    assert float(poi1.recommended_duration_hours) == 3.5
    assert poi1.recommended_visit_days == 2
    assert "2026-04-15" in poi1.visited_dates
    assert poi1.already_visited is True
    assert poi1.addresses[0]["city"] == "Kyoto"
    assert poi1.addresses[0]["street"] == "456 Main St"
    # Ensure coordinates were NOT changed
    assert poi1.geom == "POINT(135.7681 35.0116)"


def test_bulk_edit_multi_field_route():
    """REQ-BLK-001: POST /api/pois/bulk-edit validates BulkMultiFieldPayload with action=multi_field."""
    from fastapi.testclient import TestClient
    from vistarae_core.domain.entities import User

    from services.poi.dependencies import get_current_user, get_poi_repo
    from services.poi.main import app

    mock_user = User(
        id=uuid4(),
        cognito_sub="sub-traveler",
        email="traveler@example.com",
        full_name="Explorer Traveler",
        is_active=True,
    )
    mock_poi_repo = AsyncMock()
    mock_poi_repo.bulk_edit.return_value = 3

    app.dependency_overrides[get_current_user] = lambda: mock_user
    app.dependency_overrides[get_poi_repo] = lambda: mock_poi_repo

    client = TestClient(app)
    poi_ids = [str(uuid4()), str(uuid4()), str(uuid4())]
    resp = client.post(
        "/api/pois/bulk-edit",
        json={
            "poi_ids": poi_ids,
            "action": "multi_field",
            "payload": {
                "multi_field": {
                    "city": "Tokyo",
                    "country": "Japan",
                    "recommended_duration_hours": 2.0,
                    "recommended_visit_days": 1,
                    "visited_date": "2026-05-01",
                    "add_tag": "Tokyo 2026",
                }
            },
        },
    )

    app.dependency_overrides.clear()
    assert resp.status_code == 200
    assert resp.json()["modified_count"] == 3
    assert mock_poi_repo.bulk_edit.called
