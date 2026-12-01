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

"""Add POI top-level address columns, hero_image_url, and address normalization.

Revision ID: 0021
Revises: 0020
Create Date: 2026-11-21 10:00:00.000000

"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None

DEFAULT_PLACEHOLDER_PHOTO = (
    "https://images.unsplash.com/photo-1488646953014-85cb44e25828"
)


def upgrade() -> None:
    # 1. Add address columns to pois table
    op.add_column(
        "pois",
        sa.Column("street_address", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "pois",
        sa.Column("state_province", sa.String(length=100), nullable=True),
    )
    op.add_column(
        "pois",
        sa.Column("postal_code", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "pois",
        sa.Column("country", sa.String(length=100), nullable=True),
    )

    # 2. Add hero_image_url to pois table (nullable first for backfill)
    op.add_column(
        "pois",
        sa.Column(
            "hero_image_url",
            sa.String(length=1000),
            nullable=True,
        ),
    )

    # 3. Data backfill for hero_image_url
    # First priority: image_urls[0] if exists
    op.execute(
        sa.text(
            """
            UPDATE pois
            SET hero_image_url = CASE
                WHEN image_urls IS NOT NULL AND jsonb_array_length(image_urls) > 0 AND (image_urls->>0) <> ''
                    THEN image_urls->>0
                ELSE :placeholder
            END
            WHERE hero_image_url IS NULL
            """
        ).bindparams(placeholder=DEFAULT_PLACEHOLDER_PHOTO)
    )

    # Enforce NOT NULL and server default on hero_image_url
    op.alter_column(
        "pois",
        "hero_image_url",
        nullable=False,
        server_default=sa.text(f"'{DEFAULT_PLACEHOLDER_PHOTO}'"),
    )

    # 4. Data backfill for top-level address columns from addresses JSONB if available
    op.execute(
        sa.text(
            """
            UPDATE pois
            SET
                street_address = COALESCE(street_address, addresses->0->>'street'),
                postal_code = COALESCE(postal_code, addresses->0->>'postal_code'),
                state_province = COALESCE(state_province, addresses->0->>'admin_level_1', admin_level_1),
                country = COALESCE(country, addresses->0->>'country')
            WHERE addresses IS NOT NULL AND jsonb_array_length(addresses) > 0
            """
        )
    )


def downgrade() -> None:
    # Clean, symmetrical downgrade
    op.drop_column("pois", "hero_image_url")
    op.drop_column("pois", "country")
    op.drop_column("pois", "postal_code")
    op.drop_column("pois", "state_province")
    op.drop_column("pois", "street_address")
