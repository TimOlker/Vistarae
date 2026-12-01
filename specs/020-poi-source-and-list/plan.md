# Implementation Plan: POI Creation Source Tracking, Lists, Explorer Bulk Operations & Import Parity

**Branch**: `020-poi-source-and-list` | **Date**: 2026-11-21 | **Spec**: [spec.md](file:///d:/Coding/Vistarae/specs/020-poi-source-and-list/spec.md)

**Input**: Feature specification from `specs/020-poi-source-and-list/spec.md`

## Summary

Deliver full architectural parity between the CSV Import Workbench (`ingest_candidates`) and the Main POI database (`pois`), enforce mandatory core destination invariants, establish completeness auditing across the library, and implement powerful Explorer curation workflows:
1. **Mandatory Core Attributes**: Strictly prohibit creating, saving, or promoting any POI without valid GPS coordinates or without a photo URL. Backfill legacy empty photo records in migration `0021` with a standard destination placeholder image.
2. **POI Source & Timestamps**: Explicitly record `source_type` (`Manual`, `Web`, `CSV`, `Photo`) and contextual `source_value` across all POI creation pathways; guarantee immutable `created_at` and auto-updating `updated_at`.
3. **Structured Address Migration & Schema Parity**: Add top-level address columns (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`) to `pois` and standardize all objects in `addresses` JSONB to include `street`, `postal_code`, `locality`, `admin_level_2`, `admin_level_1`, `country`, `country_code`, and `skip_address: boolean`. Expose all fields in `MultiAddressEditor`.
4. **Hero Photo URL Display in Edit Panel**: Render an image thumbnail preview and editable URL input immediately below the POI Name input at the top of `POIEditDrawer`.
5. **Main DB Completeness Auditing**: Mirror the import workbench auditing logic to evaluate Photo (mandatory), Coordinates (mandatory), Address (`street_address` OR `no_address` OR `skip_address`), and Websites (`official_url` OR `no_websites`). Add an "Audit Status" filter in Explorer and render visual defect badges on incomplete rows.
6. **Explorer Table Click Disambiguation**: Single-click centers and zooms the map to the POI (`onSelectPOI`); double-click opens `POIEditDrawer` (`onEditPOI`).
7. **Curated Lists & CSV Ingestion Integration**: Associate imported POIs (both newly created and matched existing records) with curated Lists during CSV upload and staging promotion; support multi-list membership per POI; prompt traveler to delete list when 0 POIs remain upon removal.
8. **Explorer Multi-Select Multi-Field Bulk Operations**: Simultaneously edit primary address fields (zero re-geocoding), durations, visited date (appending history), tag additions (deduplicated), and tag removals.

---

## Technical Context

**Language/Version**: Python 3.12 (Backend), TypeScript 5.4+ (Frontend)  
**Primary Dependencies**: FastAPI 0.110+, SQLAlchemy 2.0 (Pure Async with `asyncpg`), Pydantic v2 (`StrictBaseModel`), React 18, Vite 5, Tailwind CSS, Lucide React  
**Storage**: PostgreSQL 16+ with PostGIS 3.4+, `pg_trgm`, `uuid-ossp`  
**Testing**: `pytest` (`--cov=src --cov-fail-under=90`), Vitest (`npm test`)  
**Target Platform**: Linux/AWS Lambda (Production Mangum), Docker/Localhost (Development)  
**Project Type**: Monorepo with Ports & Adapters Architecture (`packages/core`, `services/poi`, `services/ingest`, `frontend`)  
**Performance Goals**: Multi-select bulk operations up to 500 POIs commit within <500ms; zero external Nominatim requests during bulk address edits; single-click map pan within 100ms; double-click drawer open within 200ms.  
**Constraints**:
- Strict multi-tenancy enforcement: All queries filtered by `WHERE user_id = :current_user_id`.
- Pure Alembic reversible migrations (`upgrade()` and `downgrade()` in `db/migrations/versions/`).
- Nominatim geocoding policy: 1 req/sec max with PostGIS caching; bulk address updates modify text only and never re-geocode.
- Frontend bundle hygiene: Zero heavy framework runtimes; Vanilla JS inside Chrome Extension; Prettier/Ruff formatting on all files.  
**Scale/Scope**: 500 POIs per bulk edit batch; multi-list membership; 7 address column fields in Explorer table; completeness auditing across 10,000+ library records.

---

## Constitution Check

_GATE: Evaluated against `.specify/memory/constitution.md`._

| Constitutional Invariant | Status | Compliance Detail |
|---|---|---|
| **1. File Header & Pre-Commit Standard** | **PASS** | Standard Apache 2.0 copyright header banner on every `.py`, `.ts`, `.tsx`, and `.sql` file. `ruff check`, `ruff format`, `prettier`, and `check-copyright-header` verified. Cognitive complexity <= 15. |
| **2. Monorepo & Ports/Adapters** | **PASS** | Domain models, ports, and DTOs maintained in `packages/core/vistarae_core`. Repositories abstracted behind `typing.Protocol` interfaces. |
| **3. Database, PgBouncer & Tenancy** | **PASS** | SQLAlchemy 2.0 Pure Async components (`AsyncSession`, `select`, `update`, `delete`). Every query strictly appends `WHERE user_id = :current_user_id`. Prepared statement caching disabled (`statement_cache_size: 0`). |
| **4. Alembic & Environment Isolation** | **PASS** | Migration `0021_add_poi_address_columns_and_source_parity.py` added with complete, reversible `downgrade()`. `alembic check` passes. Enums backed by `VARCHAR`. |
| **5. API Contract & Validation Standard** | **PASS** | OpenAPI 3.1 specification updated and synchronized to `frontend/src/types/api.ts` via `openapi-typescript`. Pydantic v2 `StrictBaseModel` configured with `extra="forbid"`. Non-2XX responses formatted as RFC 7807 `ProblemDetails`. |
| **6. Middleware Order & Security** | **PASS** | Rate-limiting and Idempotency middleware preserved. No secrets or credentials logged. |
| **7. Observability & Tracing** | **PASS** | Directional message logging (`MSG: -->|`, `MSG: <--|`) in local environment. W3C distributed trace headers propagated across extension and backend. |
| **8. PyTest & SDD Governance** | **PASS** | Minimum 90% branch and line coverage enforced. Test files organized under `tests/unit/` mirroring production structure. Specification (`spec.md`) serves as authoritative source of truth. |

---

## Project Structure

### Documentation (this feature)

```text
specs/020-poi-source-and-list/
├── spec.md              # Requirements and design specification (strict EARS syntax)
├── checklists/
│   ├── requirements.md  # Specification quality checklist (16/16 pass)
│   └── data-import.md   # Data import & provenance quality checklist (32/32 pass)
├── plan.md              # Implementation plan (this file)
├── research.md          # Phase 0 architectural evaluations & decisions
├── data-model.md        # Phase 1 relational entity & DTO specifications
├── quickstart.md        # Phase 1 developer setup & verification guide
├── contracts/
│   └── poi-source-list-api.yaml # Phase 1 OpenAPI 3.1 API contract
└── tasks.md             # Phase 2 task execution breakdown (generated by /speckit-tasks)
```

### Source Code (repository root)

```text
packages/core/vistarae_core/
├── adapters/
│   ├── db/
│   │   └── tables.py                 # POITable: street_address, state_province, postal_code, country, hero_image_url
│   └── repositories/
│       ├── poi_repo.py               # POIRepository: bulk_edit (multi_field), address updates, audit filters
│       └── list_repo.py              # ListRepository: list_by_user (alphabetical), case-insensitive deduplication
├── domain/
│   ├── entities.py                   # POI entity additions, mandatory photo/location checks, SourceType enum
│   └── value_objects.py              # AddressRecord value object with skip_address and administrative levels
├── ports/
│   └── repositories.py               # IPOIRepository, IListRepository updates
└── schemas/
    ├── poi.py                        # BulkEditRequest, BulkMultiFieldPayload, BulkOperationResponse, POIResponse
    └── list.py                       # ListResponse, ListSummaryResponse

db/migrations/versions/
└── 0021_add_poi_address_columns_and_source_parity.py # Alembic migration 0021 (address parity, hero_image_url, backfills)

services/poi/
├── routes/
│   ├── bulk.py                       # POST /pois/bulk-edit (multi-field), POST /pois/bulk-lists
│   ├── lists.py                      # GET /lists (alphabetical), POST /lists (deduped), DELETE /lists/{id}
│   └── pois.py                       # POI CRUD, audit filtering, mandatory coordinates/photo validation
└── main.py

services/ingest/
├── routes/
│   └── upload.py                     # CSV upload target_list_id / target_list_name integration
└── services/
    └── staging_service.py            # commit_job: attach both new & updated POIs to target list; enforce mandatory photo/geom

frontend/src/
├── components/
│   ├── bulk/
│   │   └── BulkOperationsModal.tsx   # Multi-field bulk edit form, alphabetical list selection, 0-POI prompt
│   ├── poi/
│   │   ├── POIEditDrawer.tsx         # Hero photo preview & URL at top; Data Availability checkboxes; List badges
│   │   ├── POITable.tsx              # Full address columns; single-click zoom vs double-click edit; audit defect badges
│   │   ├── POIFilterBar.tsx          # Audit status filter & List filter dropdowns
│   │   └── MultiAddressEditor.tsx    # Administrative levels + skip_address checkbox per address card
│   └── ingest/
│       └── CSVUploadModal.tsx        # Assign to list input & datalist
├── pages/
│   └── HomePage.tsx                  # Explorer page multi-field bulk edit handler, table column configuration
├── services/
│   ├── bulkService.ts                # bulkEditPois, bulkLists, removePoiFromList
│   └── listService.ts                # getLists, createList, deleteList
├── utils/
│   └── poiAudit.ts                   # isPoiComplete and getPoiMissingFields helper functions
└── types/
    ├── api.ts                        # Generated TypeScript OpenAPI types
    └── table.ts                      # Address column definitions
```

---

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | N/A | N/A |
