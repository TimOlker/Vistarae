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

"""Unit tests for bulk list association, detachment, and empty list detection (US4)."""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from vistarae_core.domain.entities import User

from services.poi.dependencies import get_current_user, get_db_session, get_poi_repo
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
def mock_poi_repo() -> AsyncMock:
    repo = AsyncMock()
    repo.bulk_attach_lists.return_value = 2
    repo.bulk_detach_lists.return_value = 2
    return repo


@pytest.fixture
def mock_session() -> AsyncMock:
    session = AsyncMock()
    result_mock = MagicMock()
    result_mock.scalar.return_value = 0  # 0 remaining items
    session.execute.return_value = result_mock
    return session


@pytest.fixture
def client(mock_user: User, mock_poi_repo: AsyncMock, mock_session: AsyncMock) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: mock_user
    app.dependency_overrides[get_poi_repo] = lambda: mock_poi_repo
    app.dependency_overrides[get_db_session] = lambda: mock_session
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_bulk_lists_attach(client: TestClient, mock_poi_repo: AsyncMock) -> None:
    """REQ-LST-003 & REQ-LST-006: Associates multiple POIs with target lists."""
    poi_ids = [str(uuid4()), str(uuid4())]
    list_ids = [str(uuid4())]

    resp = client.post(
        "/api/pois/bulk-lists",
        json={"poi_ids": poi_ids, "list_ids": list_ids, "action": "attach"},
    )

    assert resp.status_code == 200
    data = resp.json()
    assert data["modified_count"] == 2
    assert data["remaining_in_list_count"] is None
    assert mock_poi_repo.bulk_attach_lists.called


def test_bulk_lists_detach_returns_remaining_in_list_count(
    client: TestClient, mock_poi_repo: AsyncMock, mock_session: AsyncMock
) -> None:
    """REQ-LST-006 & REQ-LST-007: Detaching returns remaining_in_list_count for empty list prompt."""
    poi_ids = [str(uuid4()), str(uuid4())]
    list_ids = [str(uuid4())]

    # Mock remaining count to 0
    res_mock = MagicMock()
    res_mock.scalar.return_value = 0
    mock_session.execute.return_value = res_mock

    resp = client.post(
        "/api/pois/bulk-lists",
        json={"poi_ids": poi_ids, "list_ids": list_ids, "action": "detach"},
    )

    assert resp.status_code == 200
    data = resp.json()
    assert data["modified_count"] == 2
    assert data["remaining_in_list_count"] == 0
    assert mock_poi_repo.bulk_detach_lists.called
