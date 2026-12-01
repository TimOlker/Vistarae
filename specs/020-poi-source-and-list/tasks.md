# Tasks: POI Creation Source Tracking, Lists & Explorer Bulk Operations (020-poi-source-and-list)

**Input**: Design documents from `specs/020-poi-source-and-list/` (`spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`, `checklists/`)  
**Prerequisites**: `plan.md`, `spec.md`, `data-model.md`, `contracts/poi-source-list-api.yaml`  
**Constitution**: `.specify/memory/constitution.md` (Strict EARS syntax, SQLAlchemy 2.0 Async, pure Alembic reversible migrations, user tenancy `WHERE user_id = :current_user_id`, W3C distributed tracing, OSM rate-limiting)  

## Format: `- [ ] [TaskID] [P?] [Story?] [Requirements?] Description with file paths (Test/Validation: path)`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Maps to user story from `spec.md` (`US1`–`US10`)
- **[Requirements]**: Maps to EARS requirement IDs (`REQ-INV-*`, `REQ-SRC-*`, `REQ-LST-*`, `REQ-GEO-*`, `REQ-AUD-*`, `REQ-UI-*`, `REQ-BLK-*`)
- Exact file paths included in every task description with explicit test or validation targets

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Environment verification and shared test fixtures

- [X] T001 Verify local Docker PostGIS container connectivity, Python virtual environment, and Node dependencies per quickstart prerequisites (Validation: `docker compose ps && python -m pytest --version && npm --version`)
- [X] T002 [P] Create shared test fixtures for POI source tracking, mandatory attributes, multi-list memberships, completeness auditing, and bulk edit payloads in [tests/fixtures/poi_fixtures.py](file:///d:/Coding/Vistarae/tests/fixtures/poi_fixtures.py) (Validation: `tests/fixtures/poi_fixtures.py`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database schema expansion, ORM entities, domain models, Pydantic DTOs, and OpenAPI contracts

**⚠️ CRITICAL**: All user story implementations depend on these foundational database columns, models, and contract types.

- [X] T003 [P] [REQ-GEO-001, REQ-GEO-003, REQ-GEO-004, REQ-INV-002, REQ-AUD-001] Create reversible Alembic database migration `0021_add_poi_address_columns_and_source_parity.py` (`Revises: 0020`) adding `street_address VARCHAR(255)`, `state_province VARCHAR(100)`, `postal_code VARCHAR(32)`, `country VARCHAR(100)`, `hero_image_url VARCHAR(1000) NOT NULL` (with placeholder backfill for legacy empty records), `no_address BOOLEAN DEFAULT FALSE`, `no_websites BOOLEAN DEFAULT FALSE`, and normalizing `addresses` JSONB records with `skip_address = false` with full `upgrade()` / `downgrade()` in [db/migrations/versions/0021_add_poi_address_columns_and_source_parity.py](file:///d:/Coding/Vistarae/db/migrations/versions/0021_add_poi_address_columns_and_source_parity.py) (Test: `tests/unit/adapters/db/test_poi_address_migrations.py`)
- [X] T004 [P] [REQ-GEO-001, REQ-SRC-001, REQ-INV-001, REQ-INV-002, REQ-AUD-001] Update SQLAlchemy ORM table definitions in [packages/core/vistarae_core/adapters/db/tables.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/adapters/db/tables.py) adding `street_address`, `state_province`, `postal_code`, `country`, `hero_image_url`, `no_address`, `no_websites` mapped columns to `POITable`, verifying existing `source_type: String(50)`, `source_value: String(1000)`, `geom: Geography(Point, 4326)`, `created_at`, `updated_at`, and `lists` relationships (Test: `tests/unit/adapters/db/test_poi_tables_schema.py`)
- [X] T005 [P] [REQ-GEO-001, REQ-GEO-003, REQ-SRC-001, REQ-INV-001, REQ-INV-002, REQ-AUD-001] Update domain entities and value objects in [packages/core/vistarae_core/domain/value_objects.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/domain/value_objects.py) and [packages/core/vistarae_core/domain/entities.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/domain/entities.py) adding `AddressRecord` dataclass (`street`, `postal_code`, `locality`, `admin_level_2`, `admin_level_1`, `country`, `country_code`, `skip_address: bool = False`) and updating `POI` entity with address fields, `hero_image_url`, `no_address`, `no_websites`, and `SourceType` enum (`"Manual"`, `"Web"`, `"CSV"`, `"Photo"`) (Test: `tests/unit/packages/core/test_entities.py`)
- [X] T006 [P] [REQ-GEO-001, REQ-GEO-003, REQ-SRC-001, REQ-INV-001, REQ-INV-002, REQ-AUD-001, REQ-BLK-001] Update Pydantic v2 domain schemas in [packages/core/vistarae_core/schemas/poi.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/schemas/poi.py) (`POIBase`, `POICreate`, `POIUpdate`, `POIResponse`, `BulkAddressUpdate`, `BulkMultiFieldPayload`, `BulkEditRequest`, `BulkOperationResponse`) and [packages/core/vistarae_core/schemas/list.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/schemas/list.py) (`ListResponse`, `ListSummaryResponse`, `ListCreateRequest`) (Test: `tests/unit/schemas/test_poi_schemas.py`)
- [X] T007 [REQ-GEO-001, REQ-SRC-001, REQ-INV-001, REQ-INV-002, REQ-AUD-001] Export Authoritative OpenAPI contract `./openapi.json` via `python -m scripts.export_openapi` and synchronize TypeScript types in [frontend/src/types/api.ts](file:///d:/Coding/Vistarae/frontend/src/types/api.ts) via `npx openapi-typescript ./openapi.json -o ./frontend/src/types/api.ts`, preserving mandatory Apache 2.0 copyright header banner (Validation: `git diff --exit-code ./frontend/src/types/api.ts`)

**Checkpoint**: Foundation ready - database migration, ORM tables, schemas, and TypeScript contracts synchronized.

---

## Phase 3: User Story 1 - POI Creation Source & Timestamp Tracking (Priority: P1) 🎯 MVP

**Goal**: Every POI created from any source records its creation origin (`Manual`, `Web`, `CSV`, `Photo`), contextual source origin identifier (`source_value`), immutable UTC creation date (`created_at`), and auto-updated timestamp (`updated_at`), visible across API and UI.

**Independent Test**: Create POIs via manual form, web capture payload, CSV staging promotion, and photo metadata. Verify in database and API response that `source_type` and `source_value` match specifications, `created_at` is set, and updating any attribute bumps `updated_at` while preserving `created_at`.

### Tests for User Story 1 ⚠️
- [X] T008 [P] [US1] [REQ-SRC-001, REQ-SRC-002, REQ-SRC-003, REQ-SRC-004, REQ-SRC-005] Write unit tests for POI creation sources and timestamp immutability/update rules in [tests/unit/services/poi/test_poi_sources_and_timestamps.py](file:///d:/Coding/Vistarae/tests/unit/services/poi/test_poi_sources_and_timestamps.py) (Test: `tests/unit/services/poi/test_poi_sources_and_timestamps.py`)

### Implementation for User Story 1
- [X] T009 [US1] [REQ-SRC-001, REQ-SRC-002, REQ-SRC-003, REQ-SRC-004, REQ-SRC-005] Update POI repository creation and mutation methods in [packages/core/vistarae_core/adapters/repositories/poi_repo.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/adapters/repositories/poi_repo.py) to persist `source_type` and `source_value`, guarantee `created_at` immutable UTC timestamp, and auto-bump `updated_at = datetime.now(UTC)` on all updates (Test: `tests/unit/services/poi/test_poi_sources_and_timestamps.py`)
- [X] T010 [US1] [REQ-SRC-001, REQ-SRC-002, REQ-SRC-003] Update POI creation routes in [services/poi/routes/pois.py](file:///d:/Coding/Vistarae/services/poi/routes/pois.py) to default `source_type="Manual"` with `source_value=None` when created manually and accept explicit source provenance when provided (Test: `tests/unit/services/poi/test_poi_routes.py`)
- [X] T011 [US1] [REQ-SRC-001, REQ-SRC-002] Update CSV candidate promotion in [services/ingest/services/staging_service.py](file:///d:/Coding/Vistarae/services/ingest/services/staging_service.py) (`commit_job`) to persist `source_type="CSV"` and `source_value=job.filename` (or original CSV filename) instead of hardcoding `SourceType.MANUAL` (Test: `tests/unit/services/ingest/test_staging_service_sources.py`)
- [X] T012 [P] [US1] [REQ-SRC-001, REQ-SRC-002, REQ-SRC-004, REQ-SRC-005] Display `source_type`, `source_value`, `created_at`, and `updated_at` in the POI detail drawer metadata section in [frontend/src/components/poi/POIEditDrawer.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POIEditDrawer.tsx) (Test: `frontend/src/components/poi/__tests__/POIEditDrawer.test.tsx`)

**Checkpoint**: User Story 1 complete and independently verified (MVP achieved).

---

## Phase 4: User Story 2 - Mandatory Core Attributes: Location & Photo (Priority: P1)

**Goal**: Mandate non-null geographic coordinates (`lat`, `lon` / `geom`) and non-empty hero photo URL (`hero_image_url`) on every POI in the main database and during ingest candidate promotion, rejecting saves or commits lacking either without exception.

**Independent Test**: Attempt to save a POI with missing coordinates or empty photo URL in the API and UI; verify HTTP 422 error and blocked save button. Attempt to commit a CSV candidate lacking coordinates or photo; verify candidate promotion is blocked with validation error.

### Tests for User Story 2 ⚠️
- [X] T013 [P] [US2] [REQ-INV-001, REQ-INV-002, REQ-INV-003] Write unit tests for mandatory coordinates and photo URL enforcement during POI creation, POI update, and CSV candidate commit in [tests/unit/services/poi/test_mandatory_attributes.py](file:///d:/Coding/Vistarae/tests/unit/services/poi/test_mandatory_attributes.py) (Test: `tests/unit/services/poi/test_mandatory_attributes.py`)

### Implementation for User Story 2
- [X] T014 [US2] [REQ-INV-001, REQ-INV-002, REQ-INV-003] Enforce mandatory coordinates and photo URL in Pydantic validators in [packages/core/vistarae_core/schemas/poi.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/schemas/poi.py) and update route handlers in [services/poi/routes/pois.py](file:///d:/Coding/Vistarae/services/poi/routes/pois.py) to return RFC 7807 422 Unprocessable Entity when either attribute is missing (Test: `tests/unit/services/poi/test_mandatory_attributes.py`)
- [X] T015 [US2] [REQ-INV-001, REQ-INV-002, REQ-INV-003] Enforce mandatory coordinates and photo URL promotion gate in [services/ingest/services/staging_service.py](file:///d:/Coding/Vistarae/services/ingest/services/staging_service.py) (`commit_job`), blocking promotion and recording validation errors for candidates lacking `geom`/`latitude`/`longitude` or `hero_image_url` (Test: `tests/unit/services/ingest/test_mandatory_attributes.py`)
- [X] T016 [P] [US2] [REQ-INV-001, REQ-INV-002, REQ-INV-003] Update [frontend/src/components/poi/POIEditDrawer.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POIEditDrawer.tsx) to validate that location coordinates and photo URL are non-empty before allowing save, rendering clear inline error alerts when either is missing (Test: `frontend/src/components/poi/__tests__/POIEditDrawer.test.tsx`)

**Checkpoint**: User Stories 1 and 2 independently functional.

---

## Phase 5: User Story 3 - Assign to List on CSV Import (Priority: P1)

**Goal**: Support assigning imported POIs to an existing or new List during CSV import; upon commitment, associate both newly created POIs and updated existing POIs (`UPDATE_EXISTING`) with that list idempotently, creating the list if needed (with case-insensitive deduplication).

**Independent Test**: Upload a CSV file specifying a new list name (e.g. "Hillman Wonders"). Complete staging review and commit. Verify all promoted POIs and updated matched POIs are attached to "Hillman Wonders" in `poi_lists` without duplicate records.

### Tests for User Story 3 ⚠️
- [X] T017 [P] [US3] [REQ-LST-001, REQ-LST-003, REQ-LST-004, REQ-LST-005] Write unit tests for CSV list assignment and candidate commit dual-attachment in [tests/unit/services/ingest/test_csv_list_assignment.py](file:///d:/Coding/Vistarae/tests/unit/services/ingest/test_csv_list_assignment.py) (Test: `tests/unit/services/ingest/test_csv_list_assignment.py`)

### Implementation for User Story 3
- [X] T018 [US3] [REQ-LST-003, REQ-LST-004] Update `ListRepository` in [packages/core/vistarae_core/adapters/repositories/list_repo.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/adapters/repositories/list_repo.py) to support `get_or_create_by_title` with case-insensitive matching (`func.lower(title) == func.lower(input)`) and `list_by_user` sorted alphabetically by title (Test: `tests/unit/repositories/test_list_repo.py`)
- [X] T019 [US3] [REQ-LST-001, REQ-LST-004] Update CSV upload routes in [services/ingest/routes/upload.py](file:///d:/Coding/Vistarae/services/ingest/routes/upload.py) to resolve `target_list_name` into `target_list_id` via `ListRepository.get_or_create_by_title` and persist `target_list_id` on `ingest_jobs` (Test: `tests/unit/services/ingest/test_upload_routes.py`)
- [X] T020 [US3] [REQ-LST-001, REQ-LST-005] Update candidate commit in [services/ingest/services/staging_service.py](file:///d:/Coding/Vistarae/services/ingest/services/staging_service.py) (`commit_job`) to link both `created_ids` and `merged_ids` (`UPDATE_EXISTING`) to `job.target_list_id` via `poi_repo.bulk_attach_lists` (Test: `tests/unit/services/ingest/test_csv_list_assignment.py`)
- [X] T021 [P] [US3] [REQ-LST-001, REQ-LST-003, REQ-LST-004] Update [frontend/src/components/ingest/CSVUploadModal.tsx](file:///d:/Coding/Vistarae/frontend/src/components/ingest/CSVUploadModal.tsx) and [frontend/src/components/ingest/CSVImportWorkbenchModal.tsx](file:///d:/Coding/Vistarae/frontend/src/components/ingest/CSVImportWorkbenchModal.tsx) to sort existing lists alphabetically in datalist/dropdown and allow entering a new list name (Test: `frontend/src/tests/ingest/CSVUploadModal.test.tsx`)

**Checkpoint**: User Stories 1, 2, and 3 independently functional.

---

## Phase 6: User Story 4 - Explorer Multi-Select Bulk Edit: List Association & Removal (Priority: P1)

**Goal**: In Explorer multi-select, allow associating selected POIs with a list (selecting from an alphabetical dropdown or adding a new list name) and removing selected POIs from a list. If removing selected POIs leaves 0 POIs in that list, prompt the user to confirm deleting the empty list.

**Independent Test**: Select multiple POIs in Explorer. Associate with list "Tokyo Trip". Verify association. Then remove all POIs from "Tokyo Trip". Verify prompt appears: "List 'Tokyo Trip' now has 0 POIs. Do you want to delete this list?". Confirm deletion and verify list is removed from DB.

### Tests for User Story 4 ⚠️
- [X] T022 [P] [US4] [REQ-LST-003, REQ-LST-006, REQ-LST-007, REQ-LST-008] Write unit tests for bulk list association, detachment, and empty list detection in [tests/unit/services/poi/test_bulk_lists_service.py](file:///d:/Coding/Vistarae/tests/unit/services/poi/test_bulk_lists_service.py) (Test: `tests/unit/services/poi/test_bulk_lists_service.py`)

### Implementation for User Story 4
- [X] T023 [US4] [REQ-LST-006, REQ-LST-007] Update `POST /pois/bulk-lists` in [services/poi/routes/bulk.py](file:///d:/Coding/Vistarae/services/poi/routes/bulk.py) to calculate and return `remaining_in_list_count` in response when action is `detach` (Test: `tests/unit/services/poi/test_bulk_lists_service.py`)
- [X] T024 [US4] [REQ-LST-008] Ensure `DELETE /api/lists/{id}` in [services/poi/routes/lists.py](file:///d:/Coding/Vistarae/services/poi/routes/lists.py) cleanly deletes empty curated lists with tenant validation `WHERE user_id = :current_user_id` (Test: `tests/unit/services/poi/test_list_routes.py`)
- [X] T025 [P] [US4] [REQ-LST-003, REQ-LST-005, REQ-LST-006] Update [frontend/src/services/bulkService.ts](file:///d:/Coding/Vistarae/frontend/src/services/bulkService.ts) and [frontend/src/services/listService.ts](file:///d:/Coding/Vistarae/frontend/src/services/listService.ts) to implement `bulkAttachLists`, `bulkDetachLists` returning `remaining_in_list_count`, `createList`, and `deleteList` (Test: `frontend/src/tests/services/bulkService.test.ts`)
- [X] T026 [US4] [REQ-LST-003, REQ-LST-006, REQ-LST-007, REQ-LST-008] Enhance [frontend/src/components/bulk/BulkOperationsModal.tsx](file:///d:/Coding/Vistarae/frontend/src/components/bulk/BulkOperationsModal.tsx) with list management modes ("Associate with List" and "Remove from List") featuring alphabetical dropdowns, new list input, and empty-list (0 remaining POIs) confirmation prompt triggering `deleteList` (Test: `frontend/src/tests/components/bulk/BulkComponents.test.tsx`)

**Checkpoint**: User Stories 1 through 4 fully functional.

---

## Phase 7: User Story 5 - Explorer POI Detail List Membership Management (Priority: P2)

**Goal**: Display all lists a POI belongs to in the POI Detail Drawer as dismissible badges, with direct controls to remove membership or add new list memberships.

**Independent Test**: Open a POI detail drawer. Verify assigned lists appear as badges with removal icons ("x"). Click "x" on a badge and verify the POI is removed from that list immediately.

### Tests for User Story 5 ⚠️
- [X] T027 [P] [US5] [REQ-LST-009] Write unit tests for single-POI list detachment route `DELETE /api/pois/{poi_id}/lists/{list_id}` and attachment route in [tests/unit/services/poi/test_poi_list_membership.py](file:///d:/Coding/Vistarae/tests/unit/services/poi/test_poi_list_membership.py) (Test: `tests/unit/services/poi/test_poi_list_membership.py`)

### Implementation for User Story 5
- [X] T028 [US5] [REQ-LST-009] Implement single-POI list detachment route `DELETE /api/pois/{poi_id}/lists/{list_id}` and attachment route `POST /api/pois/{poi_id}/lists/{list_id}` in [services/poi/routes/pois.py](file:///d:/Coding/Vistarae/services/poi/routes/pois.py) (Test: `tests/unit/services/poi/test_poi_list_membership.py`)
- [X] T029 [P] [US5] [REQ-LST-009] Add Curated Lists section in [frontend/src/components/poi/POIEditDrawer.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POIEditDrawer.tsx) displaying list badges with remove icons and quick-add selector (Test: `frontend/src/components/poi/__tests__/POIEditDrawer.test.tsx`)

**Checkpoint**: User Stories 1 through 5 independently functional.

---

## Phase 8: User Story 6 - Explorer Table Address Field Parity & Filtering (Priority: P2)

**Goal**: Expose the exact same 7 address fields as CSV import (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`) in the Explorer POI table with configurable column visibility, and filter POIs by list membership.

**Independent Test**: Toggle on all 7 address columns in Explorer table settings; verify CSV-imported address values display correctly. Open filter bar, select a list from the "List" filter dropdown, and verify only POIs in that list appear.

### Tests for User Story 6 ⚠️
- [X] T030 [P] [US6] [REQ-GEO-001, REQ-LST-010] Write unit tests for POI queries with address fields and list membership filtering in [tests/unit/services/poi/test_poi_table_and_filtering.py](file:///d:/Coding/Vistarae/tests/unit/services/poi/test_poi_table_and_filtering.py) (Test: `tests/unit/services/poi/test_poi_table_and_filtering.py`)

### Implementation for User Story 6
- [X] T031 [US6] [REQ-GEO-001, REQ-LST-010] Update `POIRepository.list_by_user` and `hybrid_filter.py` in [packages/core/vistarae_core/adapters/repositories/poi_repo.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/adapters/repositories/poi_repo.py) to select top-level address columns and filter by `list_ids` (Test: `tests/unit/services/poi/test_poi_table_and_filtering.py`)
- [X] T032 [P] [US6] [REQ-GEO-002] Update table column definitions and column toggle menu in [frontend/src/components/poi/POITable.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POITable.tsx) to include `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code` (Test: `frontend/src/components/poi/__tests__/POITable.test.tsx`)
- [X] T033 [US6] [REQ-LST-010] Update Explorer filter bar in [frontend/src/components/poi/POIFilterBar.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POIFilterBar.tsx) and [frontend/src/pages/HomePage.tsx](file:///d:/Coding/Vistarae/frontend/src/pages/HomePage.tsx) to add a "List" filter dropdown supporting filtering POIs by list membership (Test: `frontend/src/tests/poi/POIFilterBar.test.tsx`)

**Checkpoint**: User Stories 1 through 6 complete.

---

## Phase 9: User Story 7 - Explorer Table Row Click: Zoom vs Edit (Priority: P1)

**Goal**: Single-clicking an Explorer table row highlights and centers/zooms the map viewport to that POI (`onSelectPOI`) without opening the edit drawer, while double-clicking a row opens `POIEditDrawer` (`onEditPOI`), with checkbox/button clicks isolated from row click handlers.

**Independent Test**: Single-click a table row; verify map pans and zooms while edit drawer remains closed. Double-click the row within 250ms; verify edit drawer opens. Click a row selection checkbox; verify row selection toggles without triggering zoom or edit.

### Tests for User Story 7 ⚠️
- [X] T034 [P] [US7] [REQ-UI-002, REQ-UI-003] Write component tests for row click event disambiguation (single-click zoom vs double-click edit) in [frontend/src/components/poi/__tests__/POITable.test.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/__tests__/POITable.test.tsx) (Test: `frontend/src/components/poi/__tests__/POITable.test.tsx`)

### Implementation for User Story 7
- [X] T035 [US7] [REQ-UI-002, REQ-UI-003] Update [frontend/src/components/poi/POITable.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POITable.tsx) to implement a 250ms click delay timer differentiating single-click (`onSelectPOI` map center/zoom) from double-click (`onEditPOI` open drawer), ensuring row selection checkboxes and inline action buttons call `e.stopPropagation()` (Test: `frontend/src/components/poi/__tests__/POITable.test.tsx`)

**Checkpoint**: User Stories 1 through 7 complete.

---

## Phase 10: User Story 8 - Main DB Completeness Auditing & "Ignore Fields" (Priority: P1)

**Goal**: Implement comprehensive completeness auditing on the main POI database matching the Import Workbench: evaluate Photo (mandatory), Coordinates (mandatory), Address (data or `no_address` / `skip_address`), and Websites (data or `no_websites`), surface defect badges in the Explorer table, and provide filter dropdowns for `All`, `Complete`, `Needs Action`, `Missing Address`, and `Missing Websites`.

**Independent Test**: Query POIs via `GET /api/pois?audit_status=needs_action`; verify POIs missing unexempted address or websites appear. Set `no_address=true` on a POI missing street address; re-query with `audit_status=complete` and verify it now appears as complete.

### Tests for User Story 8 ⚠️
- [X] T036 [P] [US8] [REQ-AUD-001, REQ-AUD-002, REQ-AUD-003, REQ-AUD-004, REQ-AUD-005] Write unit tests for completeness audit evaluation, query filtering, and exemption flags in [tests/unit/services/poi/test_poi_audit.py](file:///d:/Coding/Vistarae/tests/unit/services/poi/test_poi_audit.py) (Test: `tests/unit/services/poi/test_poi_audit.py`)

### Implementation for User Story 8
- [X] T037 [US8] [REQ-AUD-001, REQ-AUD-002, REQ-AUD-004] Update [packages/core/vistarae_core/adapters/repositories/poi_repo.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/adapters/repositories/poi_repo.py) and [services/poi/routes/pois.py](file:///d:/Coding/Vistarae/services/poi/routes/pois.py) to implement `audit_status` query parameter filtering (`all`, `complete`, `needs_action`, `missing_address`, `missing_websites`) using SQL expressions matching audit rules (Test: `tests/unit/services/poi/test_poi_audit.py`)
- [X] T038 [P] [US8] [REQ-AUD-002, REQ-AUD-003] Create frontend audit evaluation utility in [frontend/src/utils/poiAudit.ts](file:///d:/Coding/Vistarae/frontend/src/utils/poiAudit.ts) matching `getCandidateMissingFields` and render visual missing-data defect badges in [frontend/src/components/poi/POITable.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POITable.tsx) (Test: `frontend/src/tests/utils/poiAudit.test.ts`)
- [X] T039 [US8] [REQ-AUD-004] Add "Audit Status" filter dropdown in [frontend/src/components/poi/POIFilterBar.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POIFilterBar.tsx) and wire filter state into [frontend/src/pages/HomePage.tsx](file:///d:/Coding/Vistarae/frontend/src/pages/HomePage.tsx) (Test: `frontend/src/tests/poi/POIFilterBar.test.tsx`)
- [X] T040 [P] [US8] [REQ-AUD-005] Add Data Availability checkboxes in [frontend/src/components/poi/POIEditDrawer.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POIEditDrawer.tsx) for `No Address Available` (`no_address`) and `No Websites Available` (`no_websites`) (Test: `frontend/src/components/poi/__tests__/POIEditDrawer.test.tsx`)

**Checkpoint**: User Stories 1 through 8 complete.

---

## Phase 11: User Story 9 - Hero Photo Display & Structured Address Migration (Priority: P1)

**Goal**: Display the hero photo thumbnail preview and editable URL input prominently directly below the POI Name field at the top of `POIEditDrawer`, and update `MultiAddressEditor` with form controls for all administrative levels and a "Skip Address" checkbox per address card.

**Independent Test**: Open `POIEditDrawer` for a POI; verify image thumbnail preview and URL input appear at the top directly under the Name field. Add an address card; verify inputs for Street, Postal Code, Locality, Admin Level 2, Admin Level 1, Country, and a "Skip Address" checkbox. Check "Skip Address" and save; verify persistence.

### Implementation for User Story 9
- [X] T041 [P] [US9] [REQ-UI-001] Render the Hero Photo card with responsive image thumbnail preview and editable URL input directly below the POI Name input at the top of [frontend/src/components/poi/POIEditDrawer.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/POIEditDrawer.tsx) (Test: `frontend/src/components/poi/__tests__/POIEditDrawer.test.tsx`)
- [X] T042 [P] [US9] [REQ-GEO-003, REQ-GEO-005] Update [frontend/src/components/poi/MultiAddressEditor.tsx](file:///d:/Coding/Vistarae/frontend/src/components/poi/MultiAddressEditor.tsx) to provide inputs for Street Address, Postal Code, Locality (Town/City), Admin Level 2 (County/District), Admin Level 1 (State/Province), Country, and a "Skip Address / Not Available" checkbox for each address card (Test: `frontend/src/tests/components/poi/MultiAddressEditor.test.tsx`)

**Checkpoint**: User Stories 1 through 9 complete.

---

## Phase 12: User Story 10 - Explorer Multi-Select Bulk Edit for Core POI Attributes (Priority: P2)

**Goal**: Enable travelers to bulk edit primary address fields (`city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`), visit duration, itinerary duration, visited date (appending preserving trip history), tag to add (deduplicated), and tag to delete in a single atomic multi-field operation without triggering re-geocoding.

**Independent Test**: Select 5 POIs in Explorer. Open Bulk Edit. Enter city, country, visit duration (hours), itinerary days, visited date, add tag "Must See", and remove tag "Draft". Save. Verify all 5 POIs reflect these changes atomically in database and UI without altering existing GPS coordinates.

### Tests for User Story 10 ⚠️
- [X] T043 [P] [US10] [REQ-BLK-001, REQ-BLK-002, REQ-BLK-003, REQ-BLK-004, REQ-BLK-005] Write unit tests for multi-field bulk edit mutations in [tests/unit/services/poi/test_bulk_edit_multi_field.py](file:///d:/Coding/Vistarae/tests/unit/services/poi/test_bulk_edit_multi_field.py) (Test: `tests/unit/services/poi/test_bulk_edit_multi_field.py`)

### Implementation for User Story 10
- [X] T044 [US10] [REQ-BLK-001, REQ-BLK-002, REQ-BLK-003, REQ-BLK-004, REQ-BLK-005] Implement `multi_field` action in `POIRepository.bulk_edit` in [packages/core/vistarae_core/adapters/repositories/poi_repo.py](file:///d:/Coding/Vistarae/packages/core/vistarae_core/adapters/repositories/poi_repo.py): update address text columns & `addresses[0]` without re-geocoding, set durations, append `visited_dates`, add tag idempotently, and remove tag safely (Test: `tests/unit/services/poi/test_bulk_edit_multi_field.py`)
- [X] T045 [US10] [REQ-BLK-001 to REQ-BLK-005] Update `POST /pois/bulk-edit` endpoint in [services/poi/routes/bulk.py](file:///d:/Coding/Vistarae/services/poi/routes/bulk.py) to validate `BulkMultiFieldPayload` when `action="multi_field"` (Test: `tests/unit/services/poi/test_bulk_edit_multi_field.py`)
- [X] T046 [P] [US10] [REQ-BLK-001 to REQ-BLK-005] Implement multi-field editing form in [frontend/src/components/bulk/BulkOperationsModal.tsx](file:///d:/Coding/Vistarae/frontend/src/components/bulk/BulkOperationsModal.tsx) allowing simultaneous updates of address fields, durations, visited date, tag additions, and tag deletions (Test: `frontend/src/tests/components/bulk/BulkComponents.test.tsx`)
- [X] T047 [US10] [REQ-BLK-001 to REQ-BLK-005] Connect multi-field bulk edit submission in [frontend/src/pages/HomePage.tsx](file:///d:/Coding/Vistarae/frontend/src/pages/HomePage.tsx) (`handleConfirmBulkEdit`) with optimistic UI state updates and success notifications (Test: `frontend/src/tests/pages/HomePageBulkEdit.test.tsx`)

**Checkpoint**: All 10 User Stories implemented and independently functional.

---

## Phase 13: Polish & Cross-Cutting Concerns

**Purpose**: End-to-end verification, quality gates, pre-commit compliance, and test coverage enforcement

- [X] T048 [P] Execute end-to-end quickstart validation scenarios across creation sources, mandatory attributes, CSV list assignment, Explorer multi-select bulk operations, completeness auditing, and address columns per [specs/020-poi-source-and-list/quickstart.md](file:///d:/Coding/Vistarae/specs/020-poi-source-and-list/quickstart.md) (Validation: `specs/020-poi-source-and-list/quickstart.md`)
- [X] T049 [P] Verify pre-commit standards across all modified files (`ruff check`, `ruff format`, `prettier`, and `python scripts/check_copyright_headers.py`) (Validation: `python scripts/check_copyright_headers.py`)
- [X] T050 Execute full test suite and assert coverage threshold `pytest --cov=src --cov-fail-under=90` and `npm test` (Validation: `pytest --cov=src --cov-fail-under=90`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately.
- **Foundational (Phase 2)**: Depends on Phase 1 - **BLOCKS all user stories**.
- **User Story 1 (Phase 3 - P1)**: Depends on Phase 2 - MVP increment.
- **User Story 2 (Phase 4 - P1)**: Depends on Phase 2 schema additions; blocks invalid POI writes.
- **User Story 3 (Phase 5 - P1)**: Depends on Phase 2; integrates with US1 for CSV commit provenance.
- **User Story 4 (Phase 6 - P1)**: Depends on Phase 2; relies on `ListRepository` from US3.
- **User Story 5 (Phase 7 - P2)**: Depends on Phase 6 bulk list infrastructure.
- **User Story 6 (Phase 8 - P2)**: Depends on Phase 2 schema additions; integrates with US3/US4 for list filtering.
- **User Story 7 (Phase 9 - P1)**: Depends on Phase 2 UI types; independent table click refactor.
- **User Story 8 (Phase 10 - P1)**: Depends on Phase 2 schema additions (`no_address`, `no_websites`); integrates with US2 mandatory attributes.
- **User Story 9 (Phase 11 - P1)**: Depends on Phase 2 schemas (`hero_image_url`, `AddressRecord`) and US8 data availability checkboxes.
- **User Story 10 (Phase 12 - P2)**: Depends on Phase 2 schemas and Phase 6 modal infrastructure.
- **Polish (Phase 13)**: Depends on all user stories being complete.

---

## Parallel Opportunities

- **Phase 1**: `T002` [P] can run in parallel with `T001`.
- **Phase 2**: `T003`, `T004`, `T005`, and `T006` [P] operate across different files (`db/migrations`, `tables.py`, `value_objects.py`/`entities.py`, `schemas/poi.py`) and can run in parallel before `T007` contract generation.
- **Phase 3 (US1)**: Test task `T008` [P] and frontend task `T012` [P] can run in parallel with backend repository `T009` and route `T010`.
- **Phase 4 (US2)**: Test task `T013` [P] and drawer UI `T016` [P] can run in parallel with backend route `T014`.
- **Phase 5 (US3)**: Test task `T017` [P] and UI task `T021` [P] can run in parallel with repository `T018`.
- **Phase 6 (US4)**: Test task `T022` [P] and frontend services `T025` [P] can run in parallel with backend route `T023`.
- **Phase 7 (US5)**: Test task `T027` [P] and drawer UI `T029` [P] can run in parallel with backend route `T028`.
- **Phase 8 (US6)**: Test task `T030` [P] and table UI `T032` [P] can run in parallel with repository `T031`.
- **Phase 9 (US7)**: Test task `T034` [P] can run in parallel with component implementation `T035`.
- **Phase 10 (US8)**: Test task `T036` [P], audit utility `T038` [P], and drawer UI `T040` [P] can run in parallel with repository `T037`.
- **Phase 11 (US9)**: Hero photo card `T041` [P] and address editor `T042` [P] operate on separate files and can run in parallel.
- **Phase 12 (US10)**: Test task `T043` [P] and modal UI `T046` [P] can run in parallel with repository `T044`.
- **Phase 13**: Validation tasks `T048` and `T049` can run in parallel.
