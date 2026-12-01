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

"""Unit tests for SQLAlchemy ORM table definitions and column parity."""

from __future__ import annotations

from vistarae_core.adapters.db.tables import POITable


def test_poi_table_address_and_hero_columns():
    """Verify POITable contains top-level address columns, hero_image_url, and parity fields."""
    columns = {c.name for c in POITable.__table__.columns}

    required_columns = {
        "id",
        "user_id",
        "name",
        "geom",
        "source_type",
        "source_value",
        "street_address",
        "city",
        "state_province",
        "admin_level_1",
        "admin_level_2",
        "postal_code",
        "country",
        "country_code",
        "hero_image_url",
        "no_address",
        "no_websites",
        "created_at",
        "updated_at",
    }

    missing = required_columns - columns
    assert not missing, f"POITable missing required columns: {missing}"


def test_poi_table_lists_relationship():
    """Verify POITable has lists relationship."""
    assert hasattr(POITable, "lists"), "POITable must have lists relationship"
