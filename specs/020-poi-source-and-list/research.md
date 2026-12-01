# Research & Technical Architecture: 020-POI-source-and-list

## 1. Executive Summary

This document captures the architectural evaluations, trade-off analyses, and concrete technical designs for **Feature 020: POI Creation Source Tracking, Lists, Explorer Bulk Operations & Import Parity** (`020-poi-source-and-list`).

The feature achieves full architectural parity between the CSV Import Workbench (`ingest_candidates`) and the Main POI database (`pois`), establishes strict core destination invariants, and delivers comprehensive Explorer curation workflows.

---

## 2. Research & Decision Matrix

### Decision 1: Mandatory Core Attributes (Strict Photo & Location Enforcement)

- **Context**: Travelers require a visual, geospatial travel engine. Invisible or placeless POIs corrupt map rendering, clustering algorithms, and visual itinerary cards.
- **Architectural Rules**:
  - **Mandatory Coordinates**: Every POI must have valid, non-null geographic coordinates (`geom geography(Point, 4326)` / non-null `lat` and `lon`). Staging candidates missing coordinates cannot be promoted (`COMMIT` blocked with RFC 7807 422 error); manual saving without coordinates is rejected. There is NO `no_location` exemption.
  - **Mandatory Photo**: Every POI must have a valid photo URL (`hero_image_url VARCHAR(1000)` / non-empty `image_urls`). Staging candidates missing photos cannot be promoted (`COMMIT` blocked); manual saving without a photo is rejected. There is NO `no_photo` exemption.
  - **Legacy Database Migration Backfill Policy**: Existing database records that currently lack photos will be automatically backfilled during Alembic migration `0021` with a curated destination placeholder image URL (e.g. `https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80`). This satisfies database `NOT NULL` constraints immediately while flagging those records under *"Needs Action"* in the audit system so travelers can easily customize them.

---

### Decision 2: Structured Address Migration & Schema Parity

- **Context**: Historically, `POITable` stored address strings only in `address VARCHAR(500)` and a loose `addresses JSONB` array, whereas `IngestCandidateTable` separated `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code`. Furthermore, individual address items lacked granular exemption flags (`skip_address`) and administrative levels.
- **Solution**:
  - **Top-Level Columns**: Add `street_address VARCHAR(255)`, `state_province VARCHAR(100)`, `postal_code VARCHAR(32)`, and `country VARCHAR(100)` to `pois` via Alembic migration `0021`.
  - **Canonical `AddressRecord` Schema**: Standardize all objects in `addresses JSONB` across both `ingest_candidates` and `pois`:
    ```json
    {
      "street": "123 Main St",
      "postal_code": "98101",
      "locality": "Seattle",
      "admin_level_2": "King County",
      "admin_level_1": "Washington",
      "country": "United States",
      "country_code": "US",
      "skip_address": false
    }
    ```
  - **Data Migration**: Migration `0021` parses existing `addresses` JSONB records and normalizes missing keys, defaulting `skip_address = false`.
  - **MultiAddressEditor UI**: Update `frontend/src/components/poi/MultiAddressEditor.tsx` to provide form inputs for all administrative levels and a dedicated "Skip Address" checkbox per address card.

---

### Decision 3: Main POI DB Completeness Auditing System

- **Context**: The CSV Import Workbench evaluates candidate completeness across core criteria (`getCandidateMissingFields`). The main POI database requires an equivalent auditing system so travelers can easily flag, filter, and remediate incomplete destinations in their library.
- **Audit Rules (`isPoiComplete`)**:
  - **Photo**: Satisfied if `hero_image_url` is non-empty (mandatory).
  - **Location**: Satisfied if `lat != null && lon != null` (mandatory).
  - **Address**: Satisfied if `street_address` is non-empty OR `addresses[0]?.street` is non-empty OR `no_address = true` OR `addresses[0]?.skip_address = true`.
  - **Websites**: Satisfied if `official_url` is non-empty OR `related_websites?.length > 0` OR `no_websites = true`.
- **Explorer Filter Integration**:
  - Add an "Audit Status" filter dropdown to `POIFilterBar.tsx` with options:
    `All`, `Complete`, `Needs Action`, `Missing Address`, `Missing Websites`.
  - Render visual defect badges on rows in `POITable.tsx` specifying missing unexempted fields.

---

### Decision 4: Hero Photo Display in POI Edit Panel

- **Context**: In `POIEditDrawer.tsx`, photos were historically buried at the bottom of the drawer under "Photos & Media". Travelers want the destination image prominently visible and editable at the top of the form.
- **UI Layout**:
  - Place a dedicated "Hero Photo" card immediately below the POI Name input at the top of `POIEditDrawer.tsx`.
  - The card displays an image thumbnail preview (with fallback placeholder) and a clear URL input with a quick copy and external open link.
  - Updates to `hero_image_url` are immediately reflected in the preview and saved to `pois.hero_image_url` and `pois.image_urls[0]`.

---

### Decision 5: Explorer Table Row Click Disambiguation (Single-Click vs Double-Click)

- **Context**: Previously, clicking a row in the table called `onSelectPOI`, centering the map, but travelers also want a fast gesture to open the edit drawer without hunting for the small pencil icon.
- **Solution**:
  - **Single-Click**: Center and zoom the map viewport to that POI marker (`onSelectPOI`).
  - **Double-Click**: Open the `POIEditDrawer` (`onEditPOI`).
  - **Click Disambiguation**: Use a 250ms click delay timer in `POITable.tsx` row handler:
    - If a second click occurs within 250ms, cancel the single-click map flight and trigger `onEditPOI`.
    - If no second click arrives within 250ms, fire `onSelectPOI`.
  - **Row Checkboxes & Action Buttons**: Call `e.stopPropagation()` so selection toggles and specific button clicks do not trigger row selection or drawer opening.

---

### Decision 6: Curated Lists & CSV Ingestion Integration

- **Context**: Grouping imported destination batches (e.g. "Hillman Wonders") into curated lists.
- **Workflow**:
  - User specifies optional `target_list_id` or `target_list_name` on CSV upload.
  - Case-insensitive title deduplication (`func.lower(title) == func.lower(input)`) prevents duplicate lists.
  - On candidate commit in `staging_service.commit_job`, both newly promoted POIs (`created_ids`) and matched existing POIs (`merged_ids`) are attached to `target_list_id` via `poi_repo.bulk_attach_lists`.
  - Explorer multi-select list removal: If removing selected POIs causes the list to have 0 remaining POIs, prompt the user with a confirmation dialog: *"List '[Name]' now has 0 POIs. Would you like to delete this list?"* and execute `DELETE /api/lists/{id}` upon confirmation.
  - POI Detail Drawer displays assigned lists as interactive badges with single-click removal.

---

### Decision 7: Multi-Field Bulk Operations & Rate-Limiting Guardrails

- **Context**: The existing bulk operations endpoint (`POST /api/pois/bulk-edit`) supported only single-action payloads.
- **Solution**:
  - Add `action="multi_field"` accepting `BulkMultiFieldPayload` allowing simultaneous updates of:
    - Primary address fields (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`).
    - Visit duration (`recommended_duration_hours`) and itinerary duration (`recommended_visit_days`).
    - Visited date append (`visited_dates`).
    - Tag add (deduplicated) and tag delete.
    - List attach and list detach.
  - **GPS Protection Invariant**: Bulk address edits update text attributes only; existing GPS coordinates are preserved intact without invoking Nominatim re-geocoding, strictly complying with the 1 req/sec rate limit.

---

## 3. Technology & Architecture Alignment

All designs adhere strictly to `.specify/memory/constitution.md`:
1. **Python 3.12 / SQLAlchemy 2.0 Async**: All queries use `AsyncSession` and explicit `select()` / `update()` / `delete()`.
2. **Tenant Isolation**: Every query and mutation strictly enforces `WHERE user_id = :current_user_id`.
3. **Reversible Alembic Migrations**: Migration `0021` implements complete, bidirectional `upgrade()` and `downgrade()`.
4. **Pydantic v2**: `StrictBaseModel` with `extra="forbid"`.
5. **Observability**: W3C distributed trace context propagated across extension, frontend, and backend.
