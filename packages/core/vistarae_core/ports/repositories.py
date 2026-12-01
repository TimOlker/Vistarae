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

"""Abstract repository port interfaces.

Isolates external persistence dependencies behind typing.Protocol contracts per
Constitution Principle 2 (Ports & Adapters). No ORM or driver imports allowed.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date, datetime
from typing import Any, Protocol
from uuid import UUID

from vistarae_core.domain.entities import (
    POI,
    BulkEnrichmentResult,
    FilterRuleEntity,
    GeocodingCacheEntry,
    IdempotencyRecord,
    IngestCandidate,
    IngestJob,
    ListEntity,
    PotentialDuplicateMatch,
    TagEntity,
    User,
    UserExclusionZone,
    UserMetric,
    UserPreferences,
    UserPrompt,
    UserQuota,
)
from vistarae_core.domain.value_objects import (
    BoundingBox,
    IdempotencyStatus,
    IngestCandidatePhaseState,
    IngestJobStatus,
    MergeResolutionRule,
    PromptType,
    UserTier,
    VisitState,
    WGS84Point,
)


class IUserRepository(Protocol):
    """Persistence contract for tenant identity management."""

    async def get_by_id(self, user_id: UUID) -> User | None:
        """Retrieves a user by primary key.

        Args:
            user_id: UUID of the target user.

        Returns:
            User entity or None if not found.
        """
        ...

    async def get_by_cognito_sub(self, sub: str) -> User | None:
        """Resolves a user entity from a Cognito JWT subject claim.

        Args:
            sub: Cognito unique subject identifier.

        Returns:
            Matched User entity or None.
        """
        ...

    async def get_by_email(self, email: str) -> User | None:
        """Resolves a user entity by registered email address.

        Args:
            email: User's registered email address.

        Returns:
            Matched User entity or None.
        """
        ...

    async def create(
        self,
        user: User,
        preferences: UserPreferences,
        quotas: UserQuota,
        metrics: UserMetric,
    ) -> User:
        """Inserts a new tenant with all sub-tables atomically.

        Args:
            user: Core user aggregate.
            preferences: Partitioned tenant preferences.
            quotas: Initial quota allocation.
            metrics: Zero-initialized utilization metrics.

        Returns:
            Persisted User entity with database-assigned defaults.
        """
        ...

    async def update_profile(self, user_id: UUID, full_name: str) -> None:
        """Updates user display name.

        Args:
            user_id: UUID of the tenant.
            full_name: New display name value.
        """
        ...

    async def delete(self, user_id: UUID) -> None:
        """Permanently removes a tenant and all cascaded sub-records.

        Args:
            user_id: UUID of the tenant to delete.
        """
        ...

    async def get_preferences(self, user_id: UUID) -> UserPreferences | None:
        """Retrieves the preferences record for a tenant.

        Args:
            user_id: UUID of the target tenant.

        Returns:
            UserPreferences entity or None if not found.
        """
        ...

    async def update_preferences(self, user_id: UUID, updates: dict[str, Any]) -> None:
        """Applies a partial update to tenant preferences.

        Args:
            user_id: UUID of the target tenant.
            updates: Dict of column names to new values.
        """
        ...

    async def get_metrics(self, user_id: UUID) -> UserMetric | None:
        """Retrieves aggregate metrics for a tenant.

        Args:
            user_id: UUID of the target tenant.

        Returns:
            UserMetric entity or None.
        """
        ...

    async def get_quota(self, user_id: UUID) -> UserQuota | None:
        """Retrieves the quota record for a tenant.

        Args:
            user_id: UUID of the target tenant.

        Returns:
            UserQuota entity or None.
        """
        ...


class IQuotaRepository(Protocol):
    """Persistence contract for rolling rate limiting and token budgeting."""

    async def get_quota(self, user_id: UUID) -> UserQuota | None:
        """Retrieves current quota state for a tenant.

        Args:
            user_id: UUID of the target tenant.

        Returns:
            UserQuota entity or None.
        """
        ...

    async def increment_request_count(
        self,
        user_id: UUID,
        tier: UserTier,
        window_seconds: int = 60,
    ) -> tuple[int, int, bool]:
        """Atomically increments rolling window request count.

        Args:
            user_id: UUID of the requesting tenant.
            tier: Current tenant governance tier.
            window_seconds: Rolling window duration in seconds.

        Returns:
            Tuple of (current_count, limit_for_tier, limit_exceeded).
        """
        ...

    async def check_token_budget(self, user_id: UUID, required_tokens: int) -> bool:
        """Verifies available token budget without mutating state.

        Args:
            user_id: UUID of the target tenant.
            required_tokens: Tokens required for the prospective operation.

        Returns:
            True if budget is available, False if exhausted.
        """
        ...

    async def increment_tokens(self, user_id: UUID, tokens: int) -> None:
        """Atomically adds consumed token count to quota and lifetime metrics.

        Args:
            user_id: UUID of the target tenant.
            tokens: Number of tokens consumed in the operation.
        """
        ...

    async def update_quota(self, user_id: UUID, updates: dict[str, Any]) -> None:
        """Applies administrative quota adjustments to a tenant.

        Args:
            user_id: UUID of the target tenant.
            updates: Dict of column names to new values.
        """
        ...


class IIdempotencyRepository(Protocol):
    """Persistence contract for duplicate mutation prevention."""

    async def get_or_create(
        self,
        user_id: UUID,
        key: str,
    ) -> tuple[IdempotencyStatus, int | None, dict[str, Any] | None]:
        """Atomically retrieves or creates an idempotency record.

        Args:
            user_id: UUID of the requesting tenant.
            key: Client-provided idempotency key string.

        Returns:
            Tuple of (status, cached_response_code, cached_payload).
        """
        ...

    async def complete(
        self,
        user_id: UUID,
        key: str,
        status_code: int,
        payload: dict[str, Any],
    ) -> None:
        """Marks key as COMPLETED and stores cached response.

        Args:
            user_id: UUID of the requesting tenant.
            key: Client idempotency key to finalize.
            status_code: HTTP status code of the successful response.
            payload: Serializable response body to cache.
        """
        ...

    async def fail(self, user_id: UUID, key: str) -> None:
        """Marks a key FAILED so subsequent retries can proceed.

        Args:
            user_id: UUID of the requesting tenant.
            key: Client idempotency key to mark failed.
        """
        ...

    async def cleanup_older_than(self, hours: int = 24) -> int:
        """Purges idempotency records older than the given age.

        Args:
            hours: Age threshold in hours. Records older than this are deleted.

        Returns:
            Count of records deleted.
        """
        ...

    async def get_record(self, user_id: UUID, key: str) -> IdempotencyRecord | None:
        """Retrieves a single idempotency record by composite key.

        Args:
            user_id: UUID of the tenant.
            key: Client idempotency key string.

        Returns:
            IdempotencyRecord or None if not found.
        """
        ...


class IPOIRepository(Protocol):
    """Persistence contract for Point of Interest management and spatial discovery."""

    async def create(self, poi: POI) -> POI:
        """Creates a new POI record for the tenant.

        Args:
            poi: Domain POI aggregate to persist.

        Returns:
            Persisted POI with server timestamps.
        """
        ...

    async def get_by_id(self, poi_id: UUID, user_id: UUID) -> POI | None:
        """Retrieves a POI by ID scoped to tenant.

        Args:
            poi_id: UUID of the target POI.
            user_id: Tenant UUID.

        Returns:
            POI aggregate or None if not found.
        """
        ...

    async def update(self, poi: POI) -> POI:
        """Updates an existing POI record.

        Args:
            poi: Domain POI aggregate with updated fields.

        Returns:
            Updated POI aggregate.
        """
        ...

    async def delete(self, poi_id: UUID, user_id: UUID) -> bool:
        """Deletes a POI by ID scoped to tenant.

        Args:
            poi_id: UUID of the POI to remove.
            user_id: Tenant UUID.

        Returns:
            True if deleted, False if not found.
        """
        ...

    async def bulk_delete(self, poi_ids: list[UUID], user_id: UUID) -> int:
        """Deletes multiple POIs in a single transaction.

        Args:
            poi_ids: List of POI UUIDs to delete.
            user_id: Tenant UUID.

        Returns:
            Number of POIs deleted.
        """
        ...

    async def bulk_edit(
        self,
        user_id: UUID,
        poi_ids: list[UUID],
        action: str,
        payload: dict[str, Any],
    ) -> int:
        """Applies batch mutations across selected POIs atomically in a single transaction.

        Args:
            user_id: Tenant UUID.
            poi_ids: List of target POI UUIDs (max 500).
            action: Action identifier (set_rating, add_visit_date, update_address, etc.).
            payload: Parameters for the bulk action.

        Returns:
            Number of modified POI records.
        """
        ...

    async def list_pois(
        self,
        user_id: UUID,
        bbox: BoundingBox | None = None,
        list_id: UUID | None = None,
        tag_ids: list[UUID] | None = None,
        state: str | None = None,
        country: str | None = None,
        visit_state: VisitState | None = None,
        visited_from: date | None = None,
        visited_to: date | None = None,
        hierarchy: str = "all",
        parent_id: UUID | None = None,
        text_query: str | None = None,
        semantic_vector: list[float] | None = None,
        audit_status: str | None = None,
        created_after: datetime | None = None,
        created_before: datetime | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[POI], int]:
        """Queries POIs with multi-facet spatial, planar bbox, and taxonomic filters.

        Args:
            user_id: Tenant UUID.
            bbox: Optional bounding box for planar viewport query.
            list_id: Filter by membership in a specific list.
            tag_ids: Filter by matching tag UUIDs.
            state: Filter by state containment in states JSONB array.
            country: Filter by country containment in countries JSONB array.
            visit_state: Filter by visit state enum.
            visited_from: Filter visited_dates on or after date.
            visited_to: Filter visited_dates on or before date.
            hierarchy: 'all', 'root_only', or 'children_only'.
            parent_id: Filter by direct parent POI ID.
            text_query: Fuzzy name or address query.
            semantic_vector: 768-dim query vector for cosine ranking.
            limit: Maximum items to return.
            offset: Pagination offset.

        Returns:
            Tuple of (matched POIs, total count).
        """
        ...

    async def find_potential_duplicates(
        self,
        user_id: UUID,
        name: str,
        point: WGS84Point,
        radius_meters: float,
        similarity_threshold: float = 0.60,
    ) -> list[PotentialDuplicateMatch]:
        """Finds candidate duplicate POIs using geodesic proximity and trigram similarity.

        Args:
            user_id: Tenant UUID.
            name: POI name to compare.
            point: Canonical coordinates of candidate.
            radius_meters: Geodesic search radius in meters.
            similarity_threshold: Trigram similarity cut-off score (default 0.60).

        Returns:
            List of potential duplicate matches ranked by confidence.
        """
        ...

    async def merge_pois(
        self,
        user_id: UUID,
        rule: MergeResolutionRule,
    ) -> POI:
        """Interactively merges two duplicate POIs atomically.

        Args:
            user_id: Tenant UUID.
            rule: Merge specification with attribute copy instructions.

        Returns:
            Merged canonical POI.

        Raises:
            CyclicHierarchyError: If re-parenting creates a cyclic loop.
            TagLimitExceededError: If merged tags exceed 30.
            POINotFoundError: If either source or target POI is not found.
        """
        ...

    async def bulk_attach_tags(
        self, user_id: UUID, poi_ids: list[UUID], tag_ids: list[UUID]
    ) -> int:
        """Attaches tags to multiple POIs in a single transaction.

        Args:
            user_id: Tenant UUID.
            poi_ids: List of POI UUIDs.
            tag_ids: List of Tag UUIDs to attach.

        Returns:
            Count of newly created associations.
        """
        ...

    async def bulk_detach_tags(
        self, user_id: UUID, poi_ids: list[UUID], tag_ids: list[UUID]
    ) -> int:
        """Detaches tags from multiple POIs in a single transaction.

        Args:
            user_id: Tenant UUID.
            poi_ids: List of POI UUIDs.
            tag_ids: List of Tag UUIDs to detach.

        Returns:
            Count of removed associations.
        """
        ...

    async def bulk_attach_lists(
        self, user_id: UUID, poi_ids: list[UUID], list_ids: list[UUID]
    ) -> int:
        """Attaches POIs to multiple lists in a single transaction.

        Args:
            user_id: Tenant UUID.
            poi_ids: List of POI UUIDs.
            list_ids: List of List UUIDs to attach.

        Returns:
            Count of newly created associations.
        """
        ...

    async def bulk_detach_lists(
        self, user_id: UUID, poi_ids: list[UUID], list_ids: list[UUID]
    ) -> int:
        """Detaches POIs from multiple lists in a single transaction.

        Args:
            user_id: Tenant UUID.
            poi_ids: List of POI UUIDs.
            list_ids: List of List UUIDs to detach.

        Returns:
            Count of removed associations.
        """
        ...

    async def query_pois_by_predicate(
        self,
        predicate: Any,
        limit: int = 100,
        offset: int = 0,
    ) -> tuple[list[POI], int]:
        """Queries POIs matching an arbitrary compiled AST predicate with pagination.

        Args:
            predicate: Compiled SQLAlchemy boolean expression.
            limit: Maximum records to return.
            offset: Record offset.

        Returns:
            Tuple of (list of POIs, total count).
        """
        ...


class IListRepository(Protocol):
    """Persistence contract for curated POI lists."""

    async def create(self, list_entity: ListEntity) -> ListEntity:
        """Creates a new list.

        Args:
            list_entity: List entity to persist.

        Returns:
            Persisted list entity.
        """
        ...

    async def get_by_id(self, list_id: UUID, user_id: UUID | None = None) -> ListEntity | None:
        """Retrieves a list by ID. If user_id is provided, checks ownership or is_public.

        Args:
            list_id: UUID of the list.
            user_id: Optional requesting user UUID.

        Returns:
            List entity or None if not found or unauthorized.
        """
        ...

    async def list_by_user(self, user_id: UUID) -> list[ListEntity]:
        """Lists all collections owned by the user.

        Args:
            user_id: Tenant UUID.

        Returns:
            List of owned ListEntity objects.
        """
        ...

    async def update(self, list_entity: ListEntity) -> ListEntity:
        """Updates a list's title, description, or visibility.

        Args:
            list_entity: Updated ListEntity.

        Returns:
            Updated ListEntity.
        """
        ...

    async def delete(self, list_id: UUID, user_id: UUID) -> bool:
        """Deletes a list owned by the user.

        Args:
            list_id: UUID of the list to delete.
            user_id: Tenant UUID.

        Returns:
            True if deleted, False otherwise.
        """
        ...

    async def get_or_create_by_title(self, user_id: UUID, title: str) -> tuple[ListEntity, bool]:
        """Retrieves an existing list by title (case-insensitive) or creates a new one.

        Args:
            user_id: Tenant UUID.
            title: List title.

        Returns:
            Tuple of (ListEntity, created: bool).
        """
        ...


class ITagRepository(Protocol):
    """Persistence contract for user taxonomy tags."""

    async def create(self, tag: TagEntity) -> TagEntity:
        """Creates a new tag.

        Args:
            tag: Tag entity to persist.

        Returns:
            Persisted TagEntity.
        """
        ...

    async def get_by_id(self, tag_id: UUID, user_id: UUID) -> TagEntity | None:
        """Retrieves a tag by ID.

        Args:
            tag_id: Tag UUID.
            user_id: Tenant UUID.

        Returns:
            TagEntity or None if not found.
        """
        ...

    async def get_by_name(self, name: str, user_id: UUID) -> TagEntity | None:
        """Retrieves a tag by name for the tenant.

        Args:
            name: Tag name string.
            user_id: Tenant UUID.

        Returns:
            TagEntity or None if not found.
        """
        ...

    async def get_by_slug(self, user_id: UUID, slug: str) -> TagEntity | None:
        """Resolves a tag by its unique slug scoped to tenant.

        Args:
            user_id: Owning tenant UUID.
            slug: Normalized slug identifier.

        Returns:
            TagEntity or None if not found.
        """
        ...

    async def count_referencing_pois(self, user_id: UUID, tag_id: UUID) -> int:
        """Counts how many POIs are currently referencing this tag.

        Args:
            user_id: Owning tenant UUID.
            tag_id: Unique tag UUID.

        Returns:
            Count of referencing POIs.
        """
        ...

    async def list_by_user(self, user_id: UUID) -> list[TagEntity]:
        """Lists all tags defined by the user.

        Args:
            user_id: Tenant UUID.

        Returns:
            List of TagEntity objects.
        """
        ...

    async def delete(self, tag_id: UUID, user_id: UUID) -> bool:
        """Deletes a tag.

        Args:
            tag_id: UUID of the tag.
            user_id: Tenant UUID.

        Returns:
            True if deleted, False otherwise.
        """
        ...

    async def get_tags_for_poi(self, poi_id: UUID) -> list[TagEntity]:
        """Retrieves all tags attached to a specific POI.

        Args:
            poi_id: UUID of the POI.

        Returns:
            List of TagEntity objects.
        """
        ...

    async def get_tags_for_pois(self, poi_ids: list[UUID]) -> dict[UUID, list[TagEntity]]:
        """Batch retrieves tags for multiple POIs.

        Args:
            poi_ids: List of POI UUIDs.

        Returns:
            Dictionary mapping POI UUID to list of TagEntity objects.
        """
        ...

    async def get_or_create(self, user_id: UUID, name: str) -> TagEntity:
        """Retrieves an existing tag or creates a new one.

        Args:
            user_id: Tenant UUID.
            name: Tag name string.

        Returns:
            TagEntity domain model.
        """
        ...


class IGeocodingCacheRepository(Protocol):
    """Persistence contract for SHA-256 hashed geocoding cache entries."""

    async def get(self, query_hash: str) -> GeocodingCacheEntry | None:
        """Retrieves a cached geocoding entry by SHA-256 hash if not expired.

        Args:
            query_hash: 64-char hex string SHA-256 digest.

        Returns:
            GeocodingCacheEntry or None if missing or expired.
        """
        ...

    async def set(self, entry: GeocodingCacheEntry) -> None:
        """Persists or refreshes a geocoding cache entry with a 90-day TTL.

        Args:
            entry: Cache entry to store.
        """
        ...

    async def cleanup_expired(self) -> int:
        """Evicts expired geocoding cache rows (expires_at <= NOW()).

        Returns:
            Number of evicted rows.
        """
        ...


class IExternalEnrichmentCacheRepository(Protocol):
    """Persistence contract for external enrichment and search cache entries."""

    async def get(self, source: str, query: str) -> dict[str, Any] | None:
        """Retrieves cached payload by source and normalized query string if not expired.

        Args:
            source: Source identifier (e.g. 'wikipedia', 'wikidata', 'enhanced_resolver', 'website_meta').
            query: Raw query or title string.

        Returns:
            Structured JSON response data, or None if missing or expired.
        """
        ...

    async def set(
        self,
        source: str,
        query: str,
        response_data: dict[str, Any],
        ttl_days: int | None = None,
    ) -> None:
        """Persists or refreshes an external enrichment cache entry.

        Args:
            source: Source identifier.
            query: Raw query or title string.
            response_data: Structured JSON payload to cache.
            ttl_days: Optional TTL in days override (falls back to ENRICHMENT_CACHE_TTL_DAYS env var).
        """
        ...

    async def delete(self, source: str, query: str) -> bool:
        """Deletes a cached entry (used during force refresh/recalculation).

        Args:
            source: Source identifier.
            query: Raw query or title string.

        Returns:
            True if a record was removed, False otherwise.
        """
        ...

    async def cleanup_expired(self) -> int:
        """Evicts expired cache rows (expires_at <= NOW()).

        Returns:
            Number of evicted rows.
        """
        ...


class IIngestJobRepository(Protocol):
    """Persistence contract for asynchronous bulk ingestion jobs."""

    async def create_job(self, job: IngestJob) -> IngestJob:
        """Creates an ingestion job record.

        Args:
            job: IngestJob domain entity to persist.

        Returns:
            Created IngestJob domain entity with persisted identifiers.
        """
        ...

    async def get_job_by_id(self, job_id: UUID, user_id: UUID) -> IngestJob | None:
        """Retrieves an ingestion job enforcing tenant isolation.

        Args:
            job_id: Primary key of the ingestion job.
            user_id: Tenant UUID.

        Returns:
            IngestJob entity or None if not found or tenant mismatch.
        """
        ...

    async def increment_processed_rows(
        self,
        job_id: UUID,
        user_id: UUID,
        count: int = 1,
    ) -> IngestJob | None:
        """Atomically increments the count of processed rows.

        Args:
            job_id: Ingest job UUID.
            user_id: Tenant UUID.
            count: Number of rows processed to add.

        Returns:
            Updated IngestJob entity or None.
        """
        ...

    async def append_duplicate_payload(
        self,
        job_id: UUID,
        user_id: UUID,
        duplicate: dict[str, Any],
    ) -> IngestJob | None:
        """Appends a suspected duplicate candidate to duplicate_payloads JSONB.

        Args:
            job_id: Ingest job UUID.
            user_id: Tenant UUID.
            duplicate: Duplicate candidate dictionary.

        Returns:
            Updated IngestJob entity or None.
        """
        ...

    async def append_error_summary(
        self,
        job_id: UUID,
        user_id: UUID,
        error: dict[str, Any],
    ) -> IngestJob | None:
        """Appends a row failure object to error_summary JSONB.

        Args:
            job_id: Ingest job UUID.
            user_id: Tenant UUID.
            error: Error summary dictionary.

        Returns:
            Updated IngestJob entity or None.
        """
        ...

    async def update_job_status(
        self,
        job_id: UUID,
        user_id: UUID,
        status: IngestJobStatus,
    ) -> IngestJob | None:
        """Updates the status of an ingestion job.

        Args:
            job_id: Ingest job UUID.
            user_id: Tenant UUID.
            status: Target IngestJobStatus value.

        Returns:
            Updated IngestJob entity or None.
        """
        ...

    async def get_pending_duplicates(
        self,
        job_id: UUID,
        user_id: UUID,
    ) -> list[dict[str, Any]]:
        """Retrieves duplicate payloads with triage_status == 'PENDING_REVIEW'.

        Args:
            job_id: Ingest job UUID.
            user_id: Tenant UUID.

        Returns:
            List of pending duplicate dictionaries.
        """
        ...

    async def update_duplicate_triage_decisions(
        self,
        job_id: UUID,
        user_id: UUID,
        decisions: list[dict[str, Any]],
    ) -> IngestJob | None:
        """Applies user triage decisions (COMMITTED or REJECTED) to duplicate_payloads.

        Args:
            job_id: Ingest job UUID.
            user_id: Tenant UUID.
            decisions: List of decision dicts with row_number and triage_status.

        Returns:
            Updated IngestJob entity or None.
        """
        ...

    async def recalculate_job_status(
        self,
        job_id: UUID,
        user_id: UUID,
    ) -> IngestJob | None:
        """Recalculates and transitions job status based on processed_rows and duplicates.

        Args:
            job_id: Ingest job UUID.
            user_id: Tenant UUID.

        Returns:
            Updated IngestJob entity or None.
        """
        ...


class IFilterRuleRepository(Protocol):
    """Persistence contract for user-persisted search filter rules."""

    async def list_by_user(self, user_id: UUID) -> list[FilterRuleEntity]:
        """Lists all filter rules owned by tenant.

        Args:
            user_id: Tenant UUID.

        Returns:
            List of FilterRuleEntity instances.
        """
        ...

    async def get_by_id(self, rule_id: UUID, user_id: UUID) -> FilterRuleEntity | None:
        """Retrieves a single filter rule by ID scoped to tenant.

        Args:
            rule_id: Rule UUID.
            user_id: Tenant UUID.

        Returns:
            FilterRuleEntity or None if not found.
        """
        ...

    async def get_by_name(self, name: str, user_id: UUID) -> FilterRuleEntity | None:
        """Retrieves a filter rule by name scoped to tenant.

        Args:
            name: Rule name string.
            user_id: Tenant UUID.

        Returns:
            FilterRuleEntity or None if not found.
        """
        ...

    async def create(self, rule: FilterRuleEntity) -> FilterRuleEntity:
        """Inserts a new filter rule record.

        Args:
            rule: FilterRuleEntity to persist.

        Returns:
            Persisted FilterRuleEntity with timestamps.
        """
        ...

    async def update(self, rule: FilterRuleEntity) -> FilterRuleEntity:
        """Updates/overwrites an existing filter rule record.

        Args:
            rule: FilterRuleEntity with updated properties.

        Returns:
            Updated FilterRuleEntity.
        """
        ...

    async def delete(self, rule_id: UUID, user_id: UUID) -> bool:
        """Deletes a filter rule record scoped to tenant.

        Args:
            rule_id: Rule UUID.
            user_id: Tenant UUID.

        Returns:
            True if deleted, False if not found.
        """
        ...


class IScrapingPreferencesRepository(Protocol):
    """Persistence contract for secondary scraping domain preferences."""

    async def get_scraping_domains(self, user_id: UUID) -> list[str]:
        """Retrieves authorized secondary scraping domains for the tenant.

        Args:
            user_id: Owning tenant UUID.

        Returns:
            List of domain suffix strings.
        """
        ...

    async def update_scraping_domains(
        self,
        user_id: UUID,
        domains: list[str],
    ) -> list[str]:
        """Updates authorized secondary scraping domains for the tenant.

        Args:
            user_id: Owning tenant UUID.
            domains: Updated list of domain suffixes.

        Returns:
            Persisted list of domain suffixes.
        """
        ...


class IUserPromptRepository(Protocol):
    """Persistence contract for tenant personalized prompt directives."""

    async def list_by_user(self, user_id: UUID) -> Sequence[UserPrompt]:
        """Retrieves all active prompt directives for a tenant.

        Args:
            user_id: Owning tenant UUID.

        Returns:
            Sequence of UserPrompt entities.
        """
        ...

    async def upsert_prompts(
        self,
        user_id: UUID,
        prompts: dict[PromptType, str],
    ) -> Sequence[UserPrompt]:
        """Atomically replaces or updates prompt directives for a tenant.

        Args:
            user_id: Owning tenant UUID.
            prompts: Mapping of prompt types to directive text.

        Returns:
            Sequence of upserted UserPrompt entities.
        """
        ...

    async def delete_by_user(self, user_id: UUID) -> None:
        """Deletes all custom prompt directives for a tenant.

        Args:
            user_id: Owning tenant UUID.
        """
        ...


class IIngestCandidateRepository(Protocol):
    """Persistence contract for staged two-phase CSV and photo candidates (T-007)."""

    async def create_batch(
        self,
        candidates: Sequence[IngestCandidate],
    ) -> Sequence[IngestCandidate]:
        """Persists a collection of candidate POI records for an ingest job.

        Args:
            candidates: Collection of IngestCandidate entities to persist.

        Returns:
            Collection of persisted IngestCandidate entities.
        """
        ...

    async def list_by_job(
        self,
        user_id: UUID,
        job_id: UUID,
        phase_state: IngestCandidatePhaseState | None = None,
    ) -> Sequence[IngestCandidate]:
        """Retrieves all candidates for an ingest job scoped to tenant user.

        Args:
            user_id: Tenant user UUID.
            job_id: Ingest job UUID.
            phase_state: Optional lifecycle state filter.

        Returns:
            Sequence of IngestCandidate entities.
        """
        ...

    async def get_candidate(
        self,
        candidate_id: UUID,
        user_id: UUID,
    ) -> IngestCandidate | None:
        """Retrieves a single candidate record by primary key and tenant.

        Args:
            candidate_id: Primary key UUID of candidate.
            user_id: Tenant user UUID.

        Returns:
            IngestCandidate entity or None if not found or tenant mismatch.
        """
        ...

    async def get_by_id(
        self,
        arg1: UUID,
        arg2: UUID,
    ) -> IngestCandidate | None:
        """Alias for get_candidate supporting candidate lookup."""
        ...

    async def update_candidate(
        self,
        user_id: UUID,
        candidate: IngestCandidate,
    ) -> IngestCandidate:
        """Updates a candidate record enforcing tenant isolation.

        Args:
            user_id: Tenant user UUID.
            candidate: Updated IngestCandidate domain entity.

        Returns:
            Persisted updated IngestCandidate entity.
        """
        ...

    async def advance_to_phase2(
        self,
        user_id: UUID,
        job_id: UUID,
    ) -> int:
        """Transitions all active candidates for a job from Phase 1 to Phase 2.

        Args:
            user_id: Tenant user UUID.
            job_id: Ingest job UUID.

        Returns:
            Count of candidates transitioned.
        """
        ...

    async def revert_to_phase1(
        self,
        user_id: UUID,
        job_id: UUID,
    ) -> int:
        """Reverts all candidates for a job from Phase 2 back to Phase 1.

        Args:
            user_id: Tenant user UUID.
            job_id: Ingest job UUID.

        Returns:
            Count of candidates reverted.
        """
        ...

    async def commit_job(
        self,
        user_id: UUID,
        job_id: UUID,
    ) -> Sequence[IngestCandidate]:
        """Marks all unskipped candidates for a job as committed.

        Args:
            user_id: Tenant user UUID.
            job_id: Ingest job UUID.

        Returns:
            Sequence of committed IngestCandidate entities.
        """
        ...

    async def purge_by_job(
        self,
        user_id: UUID,
        job_id: UUID,
    ) -> int:
        """Deletes all staged candidate records for an ingest job.

        Args:
            user_id: Tenant user UUID.
            job_id: Ingest job UUID.

        Returns:
            Count of rows deleted.
        """
        ...

    async def get_active_session_job(
        self,
        user_id: UUID,
    ) -> tuple[UUID, IngestCandidatePhaseState, int, datetime] | None:
        """Finds the most recent uncommitted candidate session for tenant.

        Args:
            user_id: Tenant user UUID.

        Returns:
            Tuple of (job_id, effective_phase_state, total_candidates, created_at) or None.
        """
        ...

    async def batch_edit(
        self,
        user_id: UUID,
        candidate_ids: Sequence[UUID],
        country: str | None = None,
        state_province: str | None = None,
        city: str | None = None,
        date_visited: str | None = None,
        add_tag: str | None = None,
        remove_tag: str | None = None,
        no_address: bool | None = None,
        no_websites: bool | None = None,
    ) -> int:
        """Batch updates location, date visited, and tag fields across selected candidates.

        Args:
            user_id: Tenant user UUID.
            candidate_ids: Sequence of candidate UUIDs.
            country: Optional country string to set.
            state_province: Optional state/province string to set.
            city: Optional city string to set.
            date_visited: Optional date string to add/set.
            add_tag: Optional tag string to append if not already present.
            remove_tag: Optional tag string to remove if present.

        Returns:
            Count of rows updated.
        """
        ...

    async def purge_active_sessions(
        self,
        user_id: UUID,
    ) -> int:
        """Purges any uncommitted candidate records across all active jobs for tenant.

        Args:
            user_id: Tenant user UUID.

        Returns:
            Count of rows deleted.
        """
        ...


class IUserExclusionZoneRepository(Protocol):
    """Port for persisting and querying tenant geographic exclusion zones."""

    async def list_by_user(self, user_id: UUID) -> Sequence[UserExclusionZone]:
        """Lists all exclusion zones for a tenant."""
        ...

    async def get_by_id(self, zone_id: UUID, user_id: UUID) -> UserExclusionZone | None:
        """Retrieves a single exclusion zone by ID."""
        ...

    async def create(self, zone: UserExclusionZone) -> UserExclusionZone:
        """Persists a new exclusion zone."""
        ...

    async def update(
        self,
        zone_id: UUID,
        user_id: UUID,
        name: str | None = None,
        latitude: float | None = None,
        longitude: float | None = None,
        radius_km: float | None = None,
    ) -> UserExclusionZone | None:
        """Updates an existing exclusion zone."""
        ...

    async def delete(self, zone_id: UUID, user_id: UUID) -> bool:
        """Deletes an exclusion zone."""
        ...


class IBulkEnrichmentRepository(Protocol):
    """Port for persisting and querying bulk enrichment run audit results."""

    async def create_result(self, result: BulkEnrichmentResult) -> BulkEnrichmentResult:
        """Persists a new bulk enrichment audit record.

        Args:
            result: Domain entity to persist.

        Returns:
            The persisted BulkEnrichmentResult.
        """
        ...

    async def get_result_by_session_id(
        self, user_id: UUID, session_id: UUID
    ) -> BulkEnrichmentResult | None:
        """Retrieves an audit result by session UUID with tenant isolation.

        Args:
            user_id: Owning tenant UUID.
            session_id: Target session UUID.

        Returns:
            Matching BulkEnrichmentResult or None if not found.
        """
        ...

    async def get_latest_result_by_job_id(
        self, user_id: UUID, job_id: UUID
    ) -> BulkEnrichmentResult | None:
        """Retrieves the most recent audit result for a staging job.

        Args:
            user_id: Owning tenant UUID.
            job_id: Staging job UUID.

        Returns:
            Latest BulkEnrichmentResult or None if not found.
        """
        ...

    async def get_unacknowledged_recovery_run(self, user_id: UUID) -> BulkEnrichmentResult | None:
        """Finds the most recent unacknowledged failed or blocked enrichment run.

        Queries where status IN ('BLOCKED', 'FAILED') and acknowledged_at IS NULL,
        ordered by created_at DESC LIMIT 1.

        Args:
            user_id: Owning tenant UUID.

        Returns:
            Unacknowledged BulkEnrichmentResult or None.
        """
        ...

    async def acknowledge_recovery_run(
        self, user_id: UUID, result_id: UUID, acknowledged_at: datetime
    ) -> BulkEnrichmentResult | None:
        """Updates acknowledged_at on a recovery run record.

        Args:
            user_id: Owning tenant UUID.
            result_id: Audit record UUID.
            acknowledged_at: Acknowledgment timestamp.

        Returns:
            Updated BulkEnrichmentResult or None if not found.
        """
        ...
