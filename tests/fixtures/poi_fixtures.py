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

"""Shared test fixtures for POI sources, mandatory attributes, lists, and bulk operations."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

import pytest


def create_mock_poi_dict(
    name: str = "Test Scenic Overlook",
    lat: float = 47.6062,
    lon: float = -122.3321,
    hero_image_url: str = "https://example.com/scenic.jpg",
    source_type: str = "Manual",
    source_value: str | None = None,
    street_address: str | None = "100 Pike St",
    city: str | None = "Seattle",
    state_province: str | None = "Washington",
    postal_code: str | None = "98101",
    country: str | None = "United States",
    official_url: str | None = "https://example.com/overlook",
    no_address: bool = False,
    no_websites: bool = False,
    **kwargs: Any,
) -> dict[str, Any]:
    """Generates a mock POI dictionary fixture with full source and address parity."""
    poi_id = kwargs.get("id", uuid.uuid4())
    user_id = kwargs.get("user_id", uuid.uuid4())
    now = datetime.now(UTC)

    addresses = kwargs.get(
        "addresses",
        [
            {
                "street": street_address,
                "postal_code": postal_code,
                "locality": city,
                "admin_level_2": "King County",
                "admin_level_1": state_province,
                "country": country,
                "country_code": "US",
                "skip_address": False,
            }
        ]
        if street_address or not no_address
        else [],
    )

    return {
        "id": poi_id,
        "user_id": user_id,
        "name": name,
        "lat": lat,
        "lon": lon,
        "hero_image_url": hero_image_url,
        "source_type": source_type,
        "source_value": source_value,
        "created_at": kwargs.get("created_at", now),
        "updated_at": kwargs.get("updated_at", now),
        "street_address": street_address,
        "city": city,
        "state_province": state_province,
        "admin_level_1": state_province,
        "admin_level_2": "King County",
        "postal_code": postal_code,
        "country": country,
        "country_code": "US",
        "official_url": official_url,
        "wiki_url": kwargs.get("wiki_url"),
        "related_websites": kwargs.get("related_websites", []),
        "addresses": addresses,
        "no_address": no_address,
        "no_websites": no_websites,
        "recommended_duration_hours": kwargs.get("recommended_duration_hours", 2.0),
        "recommended_visit_days": kwargs.get("recommended_visit_days", 1),
        "visited_dates": kwargs.get("visited_dates", []),
        "tags": kwargs.get("tags", []),
    }


def create_mock_list_dict(
    title: str = "Pacific Northwest Road Trip",
    description: str | None = "Curated scenic viewpoints across Washington and Oregon",
    **kwargs: Any,
) -> dict[str, Any]:
    """Generates a mock curated List dictionary fixture."""
    list_id = kwargs.get("id", uuid.uuid4())
    user_id = kwargs.get("user_id", uuid.uuid4())
    now = datetime.now(UTC)
    return {
        "id": list_id,
        "user_id": user_id,
        "title": title,
        "description": description,
        "created_at": kwargs.get("created_at", now),
        "updated_at": kwargs.get("updated_at", now),
    }


@pytest.fixture
def sample_poi_dict() -> dict[str, Any]:
    """Provides a sample complete POI dictionary."""
    return create_mock_poi_dict()


@pytest.fixture
def sample_list_dict() -> dict[str, Any]:
    """Provides a sample curated list dictionary."""
    return create_mock_list_dict()
