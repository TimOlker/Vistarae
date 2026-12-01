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

"""Pydantic v2 schemas for curated Lists and list memberships."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import Field

from vistarae_core.domain.base import StrictBaseModel


class ListCreateRequest(StrictBaseModel):
    """Request payload for creating a curated POI list."""

    title: str = Field(..., min_length=1, max_length=100, description="List title")
    description: str | None = Field(default=None, max_length=500, description="List description")
    is_public: bool = Field(default=False, description="Public list visibility flag")


class ListUpdateRequest(StrictBaseModel):
    """Request payload for updating a curated POI list."""

    title: str | None = Field(default=None, min_length=1, max_length=100, description="New title")
    description: str | None = Field(default=None, max_length=500, description="New description")
    is_public: bool | None = Field(default=None, description="Public visibility flag")


class ListResponse(StrictBaseModel):
    """Detailed response model for a curated list."""

    id: UUID = Field(..., description="List unique UUID")
    user_id: UUID = Field(..., description="Owner user UUID")
    title: str = Field(..., description="List title")
    description: str | None = Field(default=None, description="List description")
    is_public: bool = Field(default=False, description="Public visibility flag")
    created_at: datetime = Field(..., description="Timezone-aware creation timestamp")
    updated_at: datetime = Field(..., description="Timezone-aware last updated timestamp")


class ListSummaryResponse(StrictBaseModel):
    """Summary representation of a curated list including POI member count."""

    id: UUID = Field(..., description="List unique UUID")
    user_id: UUID = Field(..., description="Owner user UUID")
    title: str = Field(..., description="List title")
    description: str | None = Field(default=None, description="List description")
    is_public: bool = Field(default=False, description="Public visibility flag")
    poi_count: int = Field(default=0, description="Number of associated POIs in this list")
    created_at: datetime | None = Field(default=None, description="Creation timestamp")
    updated_at: datetime | None = Field(default=None, description="Last updated timestamp")
