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

"""Unit tests for ListRepository methods (T018 / REQ-LST-003, REQ-LST-004)."""

from __future__ import annotations

from datetime import UTC, datetime
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from vistarae_core.adapters.db.tables import ListTable
from vistarae_core.adapters.repositories.list_repo import SqlAlchemyListRepository


@pytest.mark.asyncio
async def test_get_or_create_by_title_existing() -> None:
    session = AsyncMock()
    user_id = uuid4()
    list_id = uuid4()

    existing_row = MagicMock(spec=ListTable)
    existing_row.id = list_id
    existing_row.user_id = user_id
    existing_row.title = "Pacific Northwest"
    existing_row.description = None
    existing_row.is_public = False
    existing_row.created_at = datetime.now(UTC)
    existing_row.updated_at = datetime.now(UTC)

    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = existing_row
    session.execute.return_value = mock_res

    repo = SqlAlchemyListRepository(session)
    result_list, created = await repo.get_or_create_by_title(user_id, "pacific northwest")

    assert created is False
    assert result_list.id == list_id
    assert result_list.title == "Pacific Northwest"
    assert not session.add.called


@pytest.mark.asyncio
async def test_get_or_create_by_title_new() -> None:
    session = AsyncMock()
    user_id = uuid4()

    mock_res = MagicMock()
    mock_res.scalar_one_or_none.return_value = None
    session.execute.return_value = mock_res

    repo = SqlAlchemyListRepository(session)
    result_list, created = await repo.get_or_create_by_title(user_id, "Southwest Desert Roadtrip")

    assert created is True
    assert result_list.title == "Southwest Desert Roadtrip"
    assert result_list.user_id == user_id
    assert session.add.called
    assert session.flush.called


@pytest.mark.asyncio
async def test_list_by_user_alphabetical() -> None:
    session = AsyncMock()
    user_id = uuid4()

    row_a = MagicMock(spec=ListTable)
    row_a.id = uuid4()
    row_a.user_id = user_id
    row_a.title = "Appalachian Trail"
    row_a.description = None
    row_a.is_public = False
    row_a.created_at = datetime.now(UTC)
    row_a.updated_at = datetime.now(UTC)

    row_z = MagicMock(spec=ListTable)
    row_z.id = uuid4()
    row_z.user_id = user_id
    row_z.title = "Zion Highlights"
    row_z.description = None
    row_z.is_public = False
    row_z.created_at = datetime.now(UTC)
    row_z.updated_at = datetime.now(UTC)

    mock_res = MagicMock()
    mock_res.scalars.return_value.all.return_value = [row_a, row_z]
    session.execute.return_value = mock_res

    repo = SqlAlchemyListRepository(session)
    lists = await repo.list_by_user(user_id)

    assert len(lists) == 2
    assert lists[0].title == "Appalachian Trail"
    assert lists[1].title == "Zion Highlights"
