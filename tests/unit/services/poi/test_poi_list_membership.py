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

"""Unit tests for single-POI list membership management (US5 / REQ-LST-009)."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from vistarae_core.domain.entities import POI, ListEntity, User
from vistarae_core.domain.value_objects import WGS84Point

from services.poi.dependencies import (
    get_current_user,
    get_db_session,
    get_list_repo,
    get_poi_repo,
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
    )


@pytest.fixture
def sample_list(mock_user: User) -> ListEntity:
    return ListEntity(
        id=uuid4(),
        user_id=mock_user.id,
        title="Pacific Northwest Escapes",
    )


@pytest.fixture
def mock_poi_repo(sample_poi: POI) -> AsyncMock:
    repo = AsyncMock()
    repo.get_by_id.return_value = sample_poi
    repo.bulk_attach_lists.return_value = 1
    repo.bulk_detach_lists.return_value = 1
    return repo


@pytest.fixture
def mock_list_repo(sample_list: ListEntity) -> AsyncMock:
    repo = AsyncMock()
    repo.get_by_id.return_value = sample_list
    return repo


@pytest.fixture
def mock_session() -> AsyncMock:
    session = AsyncMock()
    res_mock = MagicMock()
    res_mock.scalar.return_value = 0
    session.execute.return_value = res_mock
    return session


@pytest.fixture
def client(
    mock_user: User,
    mock_poi_repo: AsyncMock,
    mock_list_repo: AsyncMock,
    mock_session: AsyncMock,
) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: mock_user
    app.dependency_overrides[get_poi_repo] = lambda: mock_poi_repo
    app.dependency_overrides[get_list_repo] = lambda: mock_list_repo
    app.dependency_overrides[get_db_session] = lambda: mock_session
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_add_poi_to_list(
    client: TestClient, sample_poi: POI, sample_list: ListEntity, mock_poi_repo: AsyncMock
) -> None:
    """REQ-LST-009: POST /api/pois/{poi_id}/lists/{list_id} attaches POI to list."""
    resp = client.post(f"/api/pois/{sample_poi.id}/lists/{sample_list.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["modified_count"] == 1
    assert mock_poi_repo.bulk_attach_lists.called


def test_remove_poi_from_list(
    client: TestClient, sample_poi: POI, sample_list: ListEntity, mock_poi_repo: AsyncMock
) -> None:
    """REQ-LST-009: DELETE /api/pois/{poi_id}/lists/{list_id} detaches POI from list."""
    resp = client.delete(f"/api/pois/{sample_poi.id}/lists/{sample_list.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["modified_count"] == 1
    assert data["remaining_in_list_count"] == 0
    assert mock_poi_repo.bulk_detach_lists.called


def test_single_poi_list_not_found(
    client: TestClient, sample_poi: POI, mock_list_repo: AsyncMock
) -> None:
    """Returns 404 when list does not exist."""
    mock_list_repo.get_by_id.return_value = None
    resp = client.post(f"/api/pois/{sample_poi.id}/lists/{uuid4()}")
    assert resp.status_code == 404


def test_add_poi_not_found(
    client: TestClient, sample_list: ListEntity, mock_poi_repo: AsyncMock
) -> None:
    """Returns 404 when POI does not exist on add."""
    mock_poi_repo.get_by_id.return_value = None
    resp = client.post(f"/api/pois/{uuid4()}/lists/{sample_list.id}")
    assert resp.status_code == 404


def test_remove_poi_not_found(
    client: TestClient, sample_list: ListEntity, mock_poi_repo: AsyncMock
) -> None:
    """Returns 404 when POI does not exist on remove."""
    mock_poi_repo.get_by_id.return_value = None
    resp = client.delete(f"/api/pois/{uuid4()}/lists/{sample_list.id}")
    assert resp.status_code == 404


def test_remove_poi_list_not_found(
    client: TestClient, sample_poi: POI, mock_list_repo: AsyncMock
) -> None:
    """Returns 404 when list does not exist on remove."""
    mock_list_repo.get_by_id.return_value = None
    resp = client.delete(f"/api/pois/{sample_poi.id}/lists/{uuid4()}")
    assert resp.status_code == 404
