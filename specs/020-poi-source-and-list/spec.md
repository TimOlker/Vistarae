# Feature Specification: POI Creation Source Tracking, Lists & Explorer Bulk Operations (020-poi-source-and-list)

**Feature Branch**: `020-poi-source-and-list`  
**Created**: 2026-11-20  
**Status**: Draft  
**Input**: User description: "AI Bulk Enrichment (020-POI-source-and-list) using strict EARS syntax. When creating a POI from any source, save into the POI the source of the POI's creation (Manual, Web, CSV, Photo). Save created_at and updated_at. Assign to List on CSV import. Explorer multi-select bulk edit list association and removal with 0-POI cleanup prompt. Show list membership in Explorer detail. Address field parity in Explorer POI list. Bulk edit address, durations, visited date, tag add/remove. Flag contradictions and missing logic."

---

## Clarifications

### Session 2026-11-20

- Q: When updating primary address fields in Bulk Edit, how should the system handle each POI's existing GPS coordinates? → A: Update only the textual address fields and preserve existing GPS coordinates intact without triggering re-geocoding.
- Q: When specifying a visited date in Bulk Edit, how should the system update POIs that already have visited dates? → A: Append the date to each selected POI's existing visited_dates list (if not already present), preserving trip history.
- Q: On CSV import with a list assigned, if an imported POI updates an existing POI, should that existing POI also be linked to the list? → A: Yes, associate both newly created POIs and updated existing POIs with the assigned list so the full list collection is complete.

---

## User Scenarios & Testing _(mandatory)_

### User Story 1 - POI Creation Source & Timestamp Tracking (Priority: P1) 🎯 MVP

As a traveler managing points of interest across multiple workflows, I want every POI to record its creation origin (`Manual`, `Web`, `CSV`, `Photo`), associated source details, creation timestamp, and last-updated timestamp so that I know where each POI came from and how fresh its information is.

**Why this priority**: Essential provenance and auditing baseline for all POIs regardless of capture channel.

**Independent Test**: Create a POI via manual form, web extension, CSV import commit, and photo ingestion. Verify each record persists `source_type`, `source_value`/details, `created_at`, and `updated_at`, and displays them in the POI detail drawer.

**Acceptance Scenarios**:
1. **Given** a traveler creating a POI via the manual "Add POI" form, **When** the POI is saved, **Then** the system records `source_type = 'Manual'` with empty source details and initializes `created_at` and `updated_at`.
2. **Given** a traveler capturing a POI from a webpage via the Chrome extension, **When** the capture is stored, **Then** the system records `source_type = 'Web'` with `source_value` set to the origin website URL.
3. **Given** a traveler promoting a staged candidate from a CSV import, **When** the candidate is committed to the POI collection, **Then** the system records `source_type = 'CSV'` with `source_value` containing the source CSV filename.
4. **Given** a traveler ingesting a POI from photo EXIF data, **When** the POI is created, **Then** the system records `source_type = 'Photo'` with `source_value` containing the source photo file path or name.
5. **Given** any existing POI, **When** any field on the POI is edited and saved, **Then** the system automatically updates `updated_at` to the current timestamp while preserving `created_at`.

---

### User Story 2 - Assign to List on CSV Import (Priority: P1)

As a traveler importing travel research spreadsheets (e.g., "Hillman Wonders Top 100"), I want the option to assign all imported POIs to a curated List during CSV import so that related destinations are grouped together immediately upon ingestion.

**Why this priority**: Grouping related imports into collections prevents imported batches from getting lost in large POI libraries.

**Independent Test**: Upload a CSV file in the import workbench. Select an existing list "Hillman Wonders" (or type a new list name). Review and commit the candidates. Verify all resulting POIs belong to the specified list in PostgreSQL and appear when filtering by that list.

**Acceptance Scenarios**:
1. **Given** a traveler on the CSV upload or workbench staging screen, **When** viewing the import configuration, **Then** the system presents a "Assign to List" selector populated alphabetically with existing lists and an option to create a new list.
2. **Given** a traveler entering a new list name in the import selector, **When** confirming the import, **Then** the system validates that the list name is non-empty, creates the list if it does not exist, and avoids creating duplicate lists if a list with the same title already exists.
3. **Given** candidates committed to the permanent collection with an assigned list, **When** the promotion finishes, **Then** the system creates many-to-many associations between the promoted POIs and the target list without duplicating existing associations.

---

### User Story 3 - Explorer Multi-Select Bulk Edit: List Association & Removal (Priority: P1)

As a traveler curating destinations in the POI Explorer, I want to select multiple POIs and associate them with a list or remove them from a list in bulk, and be prompted to delete the list if no POIs remain in it.

**Why this priority**: Core organization workflow enabling travelers to categorize and prune travel lists rapidly.

**Independent Test**: Select 4 POIs on the Explorer table. Open "Bulk Edit". Associate with list "Japan 2026". Verify all 4 POIs belong to "Japan 2026". Open Bulk Edit again, remove the 4 POIs from "Japan 2026". Verify a prompt asks whether to delete "Japan 2026" now that it has 0 POIs.

**Acceptance Scenarios**:
1. **Given** multiple POIs selected in the Explorer table, **When** the traveler opens "Bulk Edit" and chooses "Associate with List", **Then** the system displays all user lists sorted alphabetically along with an input to add a new list name.
2. **Given** a traveler submitting a list association for selected POIs, **When** processing the update, **Then** the system links all selected POIs to the list and silently ignores POIs that already belong to that list.
3. **Given** multiple POIs selected in the Explorer table, **When** the traveler opens "Bulk Edit" and chooses "Remove from List", **Then** the system presents all defined lists.
4. **Given** selected POIs removed from a list, **When** the list has zero remaining associated POIs, **Then** the system prompts the traveler: "List '[List Name]' now has 0 POIs. Do you want to delete this list?"
5. **Given** the traveler confirms list deletion after it becomes empty, **When** the deletion executes, **Then** the system deletes the list record cleanly.

---

### User Story 4 - Explorer POI Detail List Membership Management (Priority: P2)

As a traveler viewing a single POI in the Explorer detail drawer, I want to see all lists the POI belongs to and remove or add list memberships directly from the drawer.

**Why this priority**: Provides single-record inspection and quick list management without opening bulk edit modal.

**Independent Test**: Click a POI in the Explorer table to open the detail drawer. Verify all assigned lists are displayed as dismissible tags/badges. Click the "x" on a list badge to remove membership. Verify the association is removed.

**Acceptance Scenarios**:
1. **Given** a POI opened in the Explorer detail drawer, **When** viewing the record metadata, **Then** the system displays a "Lists" section listing all associated lists alphabetically.
2. **Given** a list badge displayed in the POI detail drawer, **When** the traveler clicks the remove button ("x") on a list badge, **Then** the system disassociates the POI from the list and refreshes the list display.
3. **Given** the "Lists" section in the POI detail drawer, **When** the traveler selects an existing list or types a new list name to add, **Then** the system links the POI to that list immediately.

---

### User Story 5 - Explorer POI Table Address Field Parity & Filtering (Priority: P2)

As a traveler viewing the POI Explorer table, I want the table to expose the exact same address fields as the CSV import workbench (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`) and filter POIs by list membership.

**Why this priority**: Ensures visual and data consistency between the staging workbench and the permanent Explorer table.

**Independent Test**: Configure Explorer table columns to display `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code`. Verify values populated during CSV import appear accurately in the Explorer table. Filter the table by list "Hillman Wonders" and verify only members appear.

**Acceptance Scenarios**:
1. **Given** the POI Explorer table column selector, **When** the traveler configures visible columns, **Then** options for `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code` are available and togglable.
2. **Given** the POI Explorer filter bar, **When** the traveler opens the filter options, **Then** a "List" filter dropdown allows filtering POIs by one or more assigned lists.

---

### User Story 6 - Explorer Multi-Select Bulk Edit for Core POI Attributes (Priority: P2)

As a traveler curating multiple POIs, I want to bulk edit primary address fields, duration metrics, visited date, and add or remove tags across all selected POIs in a single operation.

**Why this priority**: Eliminates repetitive one-by-one edits for groups of POIs in the same region or sharing the same visit schedule.

**Independent Test**: Select 5 POIs in the Explorer. Open "Bulk Edit". Set city to "Kyoto", country to "Japan", visit duration to 2.5 hours, itinerary duration to 1 day, add tag "UNESCO", and remove tag "Draft". Apply changes. Verify all 5 POIs reflect these updates in $< 2$ seconds.

**Acceptance Scenarios**:
1. **Given** multiple POIs selected in the Explorer table, **When** opening the Bulk Edit modal, **Then** fields are available for primary address (`city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`), visit duration (hours), itinerary duration (days), visited date, tag to add, and tag to delete.
2. **Given** a tag specified to add, **When** the bulk edit executes, **Then** the system adds the tag to all selected POIs that do not already possess it and avoids adding duplicate tags.
3. **Given** a tag specified to delete, **When** the bulk edit executes, **Then** the system removes the tag from all selected POIs that currently possess it and ignores POIs that do not have the tag.
4. **Given** duration and address fields updated in bulk, **When** the traveler submits the changes, **Then** all selected POIs receive the new values, their `updated_at` timestamps are updated, and the Explorer table and map refresh immediately.

---

## Requirements _(mandatory)_

All requirements below follow strict EARS syntax.

### Functional Requirements

- **[REQ-SRC-001]** _Ubiquitous_: The system shall persist the creation origin (`source_type`) for every point of interest, categorized strictly as `Manual`, `Web`, `CSV`, or `Photo`.
- **[REQ-SRC-002]** _State-Driven_: While saving a POI with `source_type` of `Web`, `CSV`, or `Photo`, the system shall persist the source origin identifier (`source_value`) containing respectively the website URL, CSV filename, or photo file path/name.
- **[REQ-SRC-003]** _State-Driven_: While saving a POI with `source_type` of `Manual`, the system shall set the source origin details to null or empty.
- **[REQ-SRC-004]** _Ubiquitous_: The system shall record a timezone-aware creation timestamp (`created_at`) on every POI at the time of creation.
- **[REQ-SRC-005]** _Event-Driven_: When any field on a POI is updated, the system shall automatically record a timezone-aware last-updated timestamp (`updated_at`).
- **[REQ-LST-001]** _Event-Driven_: When a traveler initiates a CSV import with a target List assigned, the system shall provide the option to assign imported candidates and shall associate both newly created POIs and updated existing matched POIs with that target List upon commit so that the imported collection is complete.
- **[REQ-LST-002]** _Ubiquitous_: The system shall maintain a many-to-many relationship between POIs and Lists such that a single POI may belong to zero, one, or multiple Lists simultaneously.
- **[REQ-LST-003]** _Event-Driven_: When displaying list selection options in the CSV import workbench or Explorer bulk operations modal, the system shall sort list names alphabetically.
- **[REQ-LST-004]** _Unwanted Behaviour_: If a traveler creates a list with a name matching an existing user list (case-insensitive), then the system shall link to the existing list rather than creating a duplicate list record.
- **[REQ-LST-005]** _Event-Driven_: When associating multiple selected POIs with a list, the system shall link each selected POI to the target list idempotently without creating duplicate association records.
- **[REQ-LST-006]** _Event-Driven_: When removing multiple selected POIs from a list, the system shall disassociate the selected POIs from that list.
- **[REQ-LST-007]** _Event-Driven_: When list removal causes a list to have zero remaining associated POIs, the system shall prompt the traveler asking whether to delete the empty list.
- **[REQ-LST-008]** _Event-Driven_: When a traveler confirms deletion of an empty list, the system shall delete the list record from the database.
- **[REQ-LST-009]** _Event-Driven_: When viewing a POI in the Explorer detail drawer, the system shall display all lists associated with that POI and provide controls to remove individual list memberships or add new list memberships.
- **[REQ-LST-010]** _Event-Driven_: When filtering records in the POI Explorer, the system shall allow travelers to filter POIs by list membership.
- **[REQ-GEO-001]** _Ubiquitous_: The system shall maintain dedicated address fields on the `pois` table matching the CSV import schema, specifically `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code`.
- **[REQ-GEO-002]** _Event-Driven_: When configuring columns in the POI Explorer table, the system shall allow travelers to toggle visibility for `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code`.
- **[REQ-BLK-001]** _Event-Driven_: When travelers execute a bulk edit on multiple selected POIs, the system shall allow editing primary address fields (`city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`), updating textual address attributes only while preserving existing GPS coordinates intact without triggering re-geocoding.
- **[REQ-BLK-002]** _Event-Driven_: When travelers execute a bulk edit on multiple selected POIs, the system shall allow editing visit duration (`recommended_duration_hours`) and itinerary duration (`recommended_visit_days`).
- **[REQ-BLK-003]** _Event-Driven_: When travelers specify a visited date in a bulk edit, the system shall append the date to each selected POI's existing `visited_dates` list (if not already present), preserving prior trip history and updating `visit_state` accordingly without duplicating dates.
- **[REQ-BLK-004]** _Event-Driven_: When travelers specify a tag to add in a bulk edit, the system shall add the tag to each selected POI that does not currently possess it and avoid creating duplicate tags on POIs that already have it.
- **[REQ-BLK-005]** _Event-Driven_: When travelers specify a tag to delete in a bulk edit, the system shall remove the tag from each selected POI that possesses it and perform a no-op for POIs that do not have the tag.

---

### Key Entities

- **POI (`pois`)**:
  - `id`: UUID (Primary Key)
  - `user_id`: UUID (Foreign Key to users)
  - `name`: String(255)
  - `source_type`: String(50) — `Manual`, `Web`, `CSV`, `Photo`
  - `source_value`: String(1000) — Website URL, CSV filename, or Photo path
  - `street_address`: String(255)
  - `city`: String(100)
  - `locality`: String(150)
  - `admin_level_1`: String(100)
  - `admin_level_2`: String(100)
  - `state_province`: String(100)
  - `postal_code`: String(32)
  - `country`: String(100)
  - `country_code`: String(2)
  - `recommended_duration_hours`: Numeric(4, 2)
  - `recommended_visit_days`: Integer
  - `visited_dates`: JSONB array of date strings
  - `tags`: Array of string tags
  - `created_at`: DateTime(timezone=True)
  - `updated_at`: DateTime(timezone=True)
- **List (`lists`)**:
  - `id`: UUID (Primary Key)
  - `user_id`: UUID (Foreign Key to users)
  - `title`: String(200) — Unique per user
  - `description`: Text (Optional)
  - `is_public`: Boolean
  - `created_at`: DateTime(timezone=True)
  - `updated_at`: DateTime(timezone=True)
- **POIList (`poi_lists`)**:
  - `poi_id`: UUID (Foreign Key to `pois.id`)
  - `list_id`: UUID (Foreign Key to `lists.id`)
  - Composite Primary Key `(poi_id, list_id)`

---

## Analysis: Contradictions, Missing Logic & Recommended Enhancements

### 1. Architectural & Schema Contradictions Identified
- **Missing `pois` Columns**: In the existing `pois` database table, `street_address`, `state_province`, `postal_code`, and `country` do not exist as top-level columns (only `address`, `city`, `locality`, `admin_level_1`, `admin_level_2`, `country_code` exist, with full details buried in `addresses` JSONB). In contrast, `ingest_candidates` has these columns explicitly.
  - *Remediation*: An Alembic migration (`0021_add_poi_address_columns_and_source_parity.py`) must add `street_address VARCHAR(255)`, `state_province VARCHAR(100)`, `postal_code VARCHAR(32)`, and `country VARCHAR(100)` to `pois`.
- **Existing `BulkOperationsModal` Action Model**: Currently, `BulkOperationsModal.tsx` operates as a single-action modal (selecting one radio action at a time: "Set Rating", "Add Tag", etc.). The user's prompt envisions setting multiple fields simultaneously: address fields, durations, visited date, tag additions, and tag deletions.
  - *Remediation*: Refactor `BulkOperationsModal` to support multi-field updates in one submission, where only modified fields are included in the payload.

### 2. Missing Logic & Edge Cases Addressed
- **Case-Insensitive List Deduplication**: If a user creates "Hillman Wonders" and later enters "hillman wonders", the system must normalize or match case-insensitively per user to prevent duplicate lists.
- **Empty List Confirmation Timing**: When removing POIs in bulk causes a list to hit 0 POIs:
  - If handled asynchronously on backend, the backend response should return `{ "remaining_poi_count": 0, "list_id": "...", "list_name": "..." }`.
  - The UI immediately surfaces a modal confirmation dialog: *"List '[List Name]' now contains 0 POIs. Would you like to delete this list?"* with options: `[Keep Empty List]` or `[Delete List]`.
- **Partial List Removal**: When removing 10 selected POIs from "Trip 2026", but only 3 of those 10 are actually in "Trip 2026", the system should disassociate those 3 without error and report `3 POIs removed from 'Trip 2026'`.

### 3. Recommended Value-Add Features
- **List Filter in Explorer**: Add a dedicated multi-select list filter pill to `FilterBar.tsx` alongside tags and visit states.
- **List Badge Color / Icon**: Display list badges with a distinctive list icon in `POIEditDrawer` and `POITable` so travelers immediately distinguish tags from list collections.
- **Batch List Assignment in Staging Workbench**: In `CSVImportWorkbenchModal`, display the assigned list in the top header and permit re-assigning before committing.

---

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: 100% of newly created POIs across all four ingestion channels (Manual, Web extension, CSV promotion, Photo ingestion) persist accurate `source_type`, `source_value`, and timestamps.
- **SC-002**: Travelers can assign an entire CSV import batch to an existing or new list in under 3 clicks during the import workflow.
- **SC-003**: Bulk associating or removing 100 selected POIs with a list completes in under 1 second.
- **SC-004**: If list removal empties a list, 100% of workflows prompt the traveler with the choice to delete the empty list.
- **SC-005**: All 7 canonical address fields (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`) are viewable and togglable in the POI Explorer table, matching the CSV workbench.
- **SC-006**: Bulk editing address, duration, visited date, and tags across up to 50 POIs applies changes atomically in a single network request.

---

## Assumptions

1. **List Scope**: Lists are user-scoped; list titles must be unique per user, but different users may have lists with identical titles.
2. **List Deletion Cascade**: Deleting a list deletes records in `poi_lists` (membership associations) but does not delete the member POIs themselves.
3. **Empty List Retention**: If a traveler declines to delete an empty list, the list remains active and selectable in list dropdowns with 0 POIs.
4. **Primary Address Semantics**: When bulk editing address fields, updates apply to the primary address of each selected POI and update `addresses[0]` as well as top-level address columns.
5. **Visited Dates Handling**: Setting a visited date in bulk edit appends the date to `visited_dates` if not already present, and automatically transitions `visit_state` from `not_visited` to `visited_return` (or updates `already_visited = True`) if appropriate.
