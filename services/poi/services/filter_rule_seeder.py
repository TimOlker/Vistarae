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

"""Default filter rules seeder for newly created users and tenant onboarding."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession
from vistarae_core.adapters.repositories.filter_rule_repo import (
    SqlAlchemyFilterRuleRepository,
)
from vistarae_core.domain.entities import FilterRuleEntity
from vistarae_core.ports.repositories import IFilterRuleRepository

DEFAULT_FILTER_RULES: list[dict[str, Any]] = [
    {
        "name": "Audit Status == Needs Action",
        "query_tree": {
            "id": "default-needs-action",
            "conjunction": "AND",
            "rules": [
                {
                    "id": "clause-needs-action",
                    "field": "audit_status",
                    "operator": "equals",
                    "value": "needs_action",
                }
            ],
        },
        "table_config": {
            "visible_columns": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "audit_status",
            ],
            "column_order": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "audit_status",
            ],
            "sort": {"column": "name", "direction": "asc"},
        },
        "pin_color_scheme": {
            "mode": "uniform",
            "default_color": "#2563EB",
            "palette": {},
            "rule_mappings": [],
        },
    },
    {
        "name": "Audit Status == Complete",
        "query_tree": {
            "id": "default-complete",
            "conjunction": "AND",
            "rules": [
                {
                    "id": "clause-complete",
                    "field": "audit_status",
                    "operator": "equals",
                    "value": "complete",
                }
            ],
        },
        "table_config": {
            "visible_columns": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "audit_status",
            ],
            "column_order": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "audit_status",
            ],
            "sort": {"column": "name", "direction": "asc"},
        },
        "pin_color_scheme": {
            "mode": "uniform",
            "default_color": "#16A34A",
            "palette": {},
            "rule_mappings": [],
        },
    },
    {
        "name": "Missing Address",
        "query_tree": {
            "id": "default-missing-address",
            "conjunction": "AND",
            "rules": [
                {
                    "id": "clause-missing-address",
                    "field": "audit_status",
                    "operator": "equals",
                    "value": "missing_address",
                }
            ],
        },
        "table_config": {
            "visible_columns": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "audit_status",
            ],
            "column_order": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "audit_status",
            ],
            "sort": {"column": "name", "direction": "asc"},
        },
        "pin_color_scheme": {
            "mode": "uniform",
            "default_color": "#EA580C",
            "palette": {},
            "rule_mappings": [],
        },
    },
    {
        "name": "Date Added: Last 30 Days",
        "query_tree": {
            "id": "default-last-30-days",
            "conjunction": "AND",
            "rules": [
                {
                    "id": "clause-last-30-days",
                    "field": "date_added",
                    "operator": "preset",
                    "value": "last_30_days",
                }
            ],
        },
        "table_config": {
            "visible_columns": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "date_added",
            ],
            "column_order": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "date_added",
            ],
            "sort": {"column": "name", "direction": "asc"},
        },
        "pin_color_scheme": {
            "mode": "uniform",
            "default_color": "#2563EB",
            "palette": {},
            "rule_mappings": [],
        },
    },
    {
        "name": "Unvisited POIs",
        "query_tree": {
            "id": "default-unvisited",
            "conjunction": "AND",
            "rules": [
                {
                    "id": "clause-unvisited",
                    "field": "visit_state",
                    "operator": "equals",
                    "value": "not_visited",
                }
            ],
        },
        "table_config": {
            "visible_columns": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "visit_state",
            ],
            "column_order": [
                "name",
                "city",
                "state_province",
                "country",
                "rating",
                "visit_state",
            ],
            "sort": {"column": "name", "direction": "asc"},
        },
        "pin_color_scheme": {
            "mode": "uniform",
            "default_color": "#9333EA",
            "palette": {},
            "rule_mappings": [],
        },
    },
]


async def seed_default_filter_rules(
    user_id: UUID,
    repo_or_session: IFilterRuleRepository | AsyncSession,
) -> list[FilterRuleEntity]:
    """Prepopulates default custom queries for a traveler.

    Args:
        user_id: Target traveler tenant UUID.
        repo_or_session: Active IFilterRuleRepository or AsyncSession.

    Returns:
        List of created FilterRuleEntity instances.
    """
    if isinstance(repo_or_session, AsyncSession):
        repo: IFilterRuleRepository = SqlAlchemyFilterRuleRepository(repo_or_session)
    else:
        repo = repo_or_session

    now = datetime.now(UTC)
    created_rules: list[FilterRuleEntity] = []

    for rule_def in DEFAULT_FILTER_RULES:
        existing = await repo.get_by_name(rule_def["name"], user_id)
        if existing is not None:
            continue
        entity = FilterRuleEntity(
            id=uuid4(),
            user_id=user_id,
            name=rule_def["name"],
            query_tree=dict(rule_def["query_tree"]),
            table_config=dict(rule_def["table_config"]),
            pin_color_scheme=dict(rule_def["pin_color_scheme"]),
            created_at=now,
            updated_at=now,
        )
        created = await repo.create(entity)
        created_rules.append(created)

    return created_rules
