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

"""Unit tests for POI address field parity and list membership filtering (US6 / REQ-GEO-001, REQ-LST-010)."""

from __future__ import annotations

from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from vistarae_core.domain.entities import POI, User
from vistarae_core.domain.value_objects import WGS84Point

from services.poi.dependencies import (
    get_current_user,
    get_embedding_port,
    get_poi_repo,
    get_tag_repo,
)
from services.poi.main import app


@pytest.fixture
def mock_user() -> User:
    return User(
        id=uuid4(),
        cognito_sub="sub-traveler",
        email="traveler@example.com",
        full_name="Explorer Traveler",
        is_active=True,
    )


@pytest.fixture
def sample_poi(mock_user: User) -> POI:
    return POI(
        id=uuid4(),
        user_id=mock_user.id,
        name="Scenic Peak",
        geom=WGS84Point(lat=47.6062, lon=-122.3321),
        hero_image_url="https://example.com/scenic.jpg",
        street_address="100 Pike St",
        city="Seattle",
        state_province="Washington",
        admin_level_1="Washington",
        admin_level_2="King County",
        country="United States",
        postal_code="98101",
    )


@pytest.fixture
def mock_poi_repo(sample_poi: POI) -> AsyncMock:
    repo = AsyncMock()
    repo.list_pois.return_value = ([sample_poi], 1)
    return repo


@pytest.fixture
def mock_tag_repo() -> AsyncMock:
    repo = AsyncMock()
    repo.get_tags_for_pois.return_value = {}
    return repo


@pytest.fixture
def mock_embedding_port() -> AsyncMock:
    port = AsyncMock()
    return port


@pytest.fixture
def client(
    mock_user: User,
    mock_poi_repo: AsyncMock,
    mock_tag_repo: AsyncMock,
    mock_embedding_port: AsyncMock,
) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: mock_user
    app.dependency_overrides[get_poi_repo] = lambda: mock_poi_repo
    app.dependency_overrides[get_tag_repo] = lambda: mock_tag_repo
    app.dependency_overrides[get_embedding_port] = lambda: mock_embedding_port
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_poi_query_returns_all_7_address_fields(client: TestClient, sample_poi: POI) -> None:
    """REQ-GEO-001: Exposes all 7 address fields in response."""
    resp = client.get("/api/pois")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) == 1
    item = data["items"][0]
    assert item["street_address"] == "100 Pike St"
    assert item["city"] == "Seattle"
    assert item["state_province"] == "Washington"
    assert item["admin_level_1"] == "Washington"
    assert item["admin_level_2"] == "King County"
    assert item["country"] == "United States"
    assert item["postal_code"] == "98101"


def test_poi_query_filters_by_list_id(client: TestClient, mock_poi_repo: AsyncMock) -> None:
    """REQ-LST-010: Passes list_id to repository query."""
    target_list_id = uuid4()
    resp = client.get(f"/api/pois?list_id={target_list_id}")
    assert resp.status_code == 200
    assert mock_poi_repo.list_pois.called
    kwargs = mock_poi_repo.list_pois.call_args[1]
    assert kwargs["list_id"] == target_list_id
