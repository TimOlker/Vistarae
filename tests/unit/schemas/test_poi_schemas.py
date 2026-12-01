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

"""Unit tests for Pydantic v2 schemas for POI source, address parity, and bulk operations."""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from pydantic import ValidationError
from vistarae_core.schemas.list import ListCreateRequest, ListSummaryResponse
from vistarae_core.schemas.poi import (
    BulkEditAction,
    BulkEditPayload,
    BulkEditRequest,
    BulkMultiFieldPayload,
    BulkOperationResponse,
    POICreateRequest,
)


def test_poi_create_mandatory_coordinates_and_photo():
    """Verify POICreateRequest requires lat, lon, and non-empty hero_image_url."""
    # Valid creation payload
    payload = POICreateRequest(
        name="Scenic Lookout",
        lat=47.6062,
        lon=-122.3321,
        hero_image_url="https://example.com/lookout.jpg",
        street_address="100 Scenic Dr",
        city="Seattle",
        state_province="Washington",
        postal_code="98101",
        country="United States",
    )
    assert payload.name == "Scenic Lookout"
    assert payload.lat == 47.6062
    assert payload.lon == -122.3321
    assert payload.hero_image_url == "https://example.com/lookout.jpg"
    assert payload.street_address == "100 Scenic Dr"
    assert payload.state_province == "Washington"
    assert payload.country == "United States"

    # Missing hero_image_url should fail validation
    with pytest.raises(ValidationError):
        POICreateRequest(
            name="No Photo Lookout",
            lat=47.6062,
            lon=-122.3321,
            hero_image_url="",
        )


def test_bulk_multi_field_payload_validation():
    """Verify BulkMultiFieldPayload accepts address fields, durations, and tag changes."""
    multi = BulkMultiFieldPayload(
        street_address="200 New St",
        city="Kyoto",
        state_province="Kyoto Prefecture",
        country="Japan",
        postal_code="600-0000",
        recommended_duration_hours=Decimal("2.5"),
        recommended_visit_days=1,
        visited_date="2026-05-15",
        add_tag="UNESCO",
        delete_tag="Draft",
    )
    assert multi.city == "Kyoto"
    assert multi.add_tag == "UNESCO"
    assert multi.delete_tag == "Draft"
    assert multi.visited_date == "2026-05-15"

    request = BulkEditRequest(
        poi_ids=[uuid.uuid4()],
        action=BulkEditAction.MULTI_FIELD,
        payload=BulkEditPayload(multi_field=multi),
    )
    assert request.action == BulkEditAction.MULTI_FIELD
    assert request.payload.multi_field is not None


def test_bulk_operation_response_remaining_count():
    """Verify BulkOperationResponse supports remaining_in_list_count."""
    resp = BulkOperationResponse(modified_count=3, remaining_in_list_count=0)
    assert resp.modified_count == 3
    assert resp.remaining_in_list_count == 0


def test_list_schemas():
    """Verify ListResponse and ListSummaryResponse schemas."""
    list_id = uuid.uuid4()
    user_id = uuid.uuid4()
    req = ListCreateRequest(title="Tokyo Trip", description="Sites in Tokyo")
    assert req.title == "Tokyo Trip"

    summary = ListSummaryResponse(
        id=list_id,
        user_id=user_id,
        title="Tokyo Trip",
        poi_count=5,
    )
    assert summary.poi_count == 5
