# Feature Specification: POI Creation Source Tracking, Lists, Explorer Bulk Operations & Import Parity (020-poi-source-and-list)

**Feature Branch**: `020-poi-source-and-list`  
**Created**: 2026-11-20  
**Updated**: 2026-11-21  
**Status**: Draft  
**Input**: User requests:
1. POI creation source tracking (`Manual`, `Web`, `CSV`, `Photo`) and timestamps (`created_at`, `updated_at`).
2. List assignment during CSV import (dual-attachment to new and updated POIs, case-insensitive deduplication, multi-list support, list filtering).
3. Explorer multi-select bulk operations: List association, list removal with empty-list (0 POIs) deletion prompt, multi-field bulk edits (address, durations, visited date append, tag add/remove).
4. Explorer POI detail drawer list badges with direct removal.
5. In the POI Explorer:
   - Display Hero photo URL (image preview + editable URL input) at the top of the edit panel after POI Name.
   - Mandatory Core Attributes: **Strictly prohibit POIs without a location** and **strictly prohibit POIs without a photo**.
   - Exemptions are strictly limited to Address (`no_address` / `skip_address`) and Websites (`no_websites`).
   - Add an auditing system to the main POI DB allowing records missing key fields to be flagged and filtered in Explorer.
   - Address structure migration: migrate all addresses associated with POIs in main DB to match POI Import schema (`street_address`, `postal_code`, `locality`, `admin_level_2`, `admin_level_1`, `country`) with a `skip_address` checkbox per address.
   - Table interactions: single-click zooms to POI; double-click opens edit controls.
   - Highlight missing fields between POI Import and Main POI DB; establish consistency rules.
   - Flag contradictions, missing logic, and recommended features.

---

## Clarifications & Invariant Resolutions

### Mandatory Invariants & Resolutions (Session 2026-11-21)

- **Mandatory Location Rule**: Every POI in the system MUST have valid geographic coordinates (`geom geography(Point, 4326)` / non-null `lat` and `lon`). Staging candidates missing coordinates cannot be promoted to `pois`, and manual creation/editing cannot save a POI without coordinates. There is NO `no_location` exemption.
- **Mandatory Photo Rule & Legacy Backfill**: Every POI in the system MUST have an associated photo (`hero_image_url` / non-empty `image_urls`). Staging candidates missing photos cannot be promoted to `pois`, and manual creation/editing cannot save a POI without a photo. There is NO `no_photo` exemption. During migration `0021`, existing legacy POI records lacking a photo URL are backfilled with a standard travel destination placeholder image URL, ensuring immediate compliance while flagging them under "Needs Action" in the audit system for customization.
- **Scope of Data Exemptions**: Manual exemptions are permitted strictly for:
  1. `no_address` (or `skip_address` on individual address records) when street address is unavailable or acceptable for natural landmarks/remote sites.
  2. `no_websites` when official or related web links are unavailable.
- **Address Structure Migration**: Migration `0021` standardizes top-level address columns (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`) and every object in `addresses` JSONB to include `street`, `postal_code`, `locality`, `admin_level_2`, `admin_level_1`, `country`, `country_code`, and `skip_address: boolean`.
- **Table Row Click Disambiguation**: Single-clicking an Explorer row centers and zooms the map to that POI; double-clicking opens `POIEditDrawer`.

---

## User Scenarios & Testing

### User Story 1 - POI Creation Source & Timestamp Tracking (Priority: P1) 🎯 MVP

As a traveler managing points of interest across multiple workflows, I want every POI to record its creation origin (`Manual`, `Web`, `CSV`, `Photo`), associated source details, creation timestamp, and last-updated timestamp so that I know where each POI came from and how fresh its information is.

**Independent Test**: Create a POI via manual form, web extension, CSV import commit, and photo ingestion (each with mandatory photo and coordinates). Verify each record persists `source_type`, `source_value`/details, `created_at`, and `updated_at`, and displays them in the POI detail drawer.

**Acceptance Scenarios**:
1. **Given** a traveler creating a POI via the manual "Add POI" form with photo and coordinates provided, **When** saved, **Then** the system records `source_type = 'Manual'` with empty source details and initializes `created_at` and `updated_at`.
2. **Given** a traveler capturing a POI from a webpage via the Chrome extension, **When** stored, **Then** the system records `source_type = 'Web'` with `source_value` set to the origin website URL.
3. **Given** a traveler promoting a staged candidate from a CSV import, **When** committed, **Then** the system records `source_type = 'CSV'` with `source_value` set to the source CSV filename.
4. **Given** a traveler ingesting a POI from photo EXIF data, **When** created, **Then** the system records `source_type = 'Photo'` with `source_value` set to the photo file path or directory.
5. **Given** any existing POI, **When** any field on the POI is updated, **Then** the system automatically updates `updated_at` while preserving `created_at`.

---

### User Story 2 - Mandatory Core Attributes: Photo & Location Enforcement (Priority: P1)

As a traveler maintaining a visual, geospatial travel engine, I want the system to strictly prohibit saving or promoting any POI that lacks geographic coordinates or a photo so that my map and visual itinerary are never corrupted with invisible or placeless destinations.

**Independent Test**: Attempt to create or save a POI in `POIEditDrawer` without coordinates; verify validation error blocks saving. Attempt to save without a photo URL; verify validation blocks saving. Attempt to commit a CSV candidate lacking coordinates or photo; verify promotion is rejected with an actionable defect error.

**Acceptance Scenarios**:
1. **Given** a traveler creating or editing a POI in `POIEditDrawer`, **When** the traveler attempts to save without valid coordinates (`lat`/`lon`), **Then** the system blocks submission with error: *"A valid geographic location is required."*
2. **Given** a traveler creating or editing a POI in `POIEditDrawer`, **When** the traveler attempts to save without a photo URL (`hero_image_url`), **Then** the system blocks submission with error: *"A photo URL is required for every destination."*
3. **Given** staged candidates in the CSV Import Workbench, **When** a candidate has missing coordinates or missing photo, **Then** the candidate is classified as incomplete and cannot be committed (`disposition = 'accept'` blocked) until coordinates and photo are provided.

---

### User Story 3 - Assign to List on CSV Import (Priority: P1)

As a traveler importing travel research spreadsheets, I want the option to assign all imported POIs to a curated List during CSV import so that related destinations are grouped together immediately upon ingestion.

**Independent Test**: Upload a CSV file in the import workbench. Select an existing list "Hillman Wonders" (or enter a new list name). Commit candidates. Verify both newly promoted POIs and matched existing POIs belong to "Hillman Wonders" in PostgreSQL and appear when filtering by that list.

**Acceptance Scenarios**:
1. **Given** a traveler on the CSV upload or workbench screen, **When** configuring import, **Then** the system presents an "Assign to List" selector sorted alphabetically with an option to create a new list.
2. **Given** a traveler entering a new list name, **When** confirmed, **Then** the system validates that the list name is non-empty, creates the list if new, and avoids duplicates if a list with the same title exists (case-insensitive).
3. **Given** candidates committed to the permanent collection with an assigned list, **When** promotion completes, **Then** the system creates associations between all committed POIs (both new and updated) and the target list idempotently.

---

### User Story 4 - Explorer Multi-Select Bulk Edit: List Association & Removal (Priority: P1)

As a traveler curating destinations in the POI Explorer, I want to select multiple POIs and associate them with a list or remove them from a list in bulk, and be prompted to delete the list if no POIs remain in it.

**Independent Test**: Select 4 POIs on the Explorer table. Open "Bulk Edit". Associate with list "Japan 2026". Verify all 4 POIs belong to "Japan 2026". Remove the 4 POIs from "Japan 2026". Verify a prompt asks whether to delete "Japan 2026" now that it has 0 POIs.

**Acceptance Scenarios**:
1. **Given** multiple POIs selected in the Explorer table, **When** opening "Bulk Edit" and choosing "Associate with List", **Then** the system displays all user lists sorted alphabetically along with an input to add a new list name.
2. **Given** a traveler submitting list association for selected POIs, **When** processed, **Then** the system links all selected POIs to the list idempotently.
3. **Given** multiple POIs selected in the Explorer table, **When** opening "Bulk Edit" and choosing "Remove from List", **Then** the system presents all defined lists.
4. **Given** selected POIs removed from a list, **When** the list has zero remaining associated POIs, **Then** the system prompts: *"List '[List Name]' now has 0 POIs. Do you want to delete this list?"*
5. **Given** the traveler confirms list deletion, **When** deletion executes, **Then** the system deletes the list record cleanly.

---

### User Story 5 - Explorer POI Detail List Membership Management (Priority: P2)

As a traveler viewing a single POI in the Explorer detail drawer, I want to see all lists the POI belongs to and remove or add list memberships directly from the drawer.

**Independent Test**: Click a POI in the Explorer table to open the detail drawer. Verify all assigned lists are displayed as dismissible badges. Click the "x" on a list badge to remove membership. Verify the association is removed immediately.

**Acceptance Scenarios**:
1. **Given** a POI opened in the Explorer detail drawer, **When** viewing metadata, **Then** the system displays a "Curated Lists" section listing all associated lists alphabetically.
2. **Given** a list badge displayed in the drawer, **When** clicking the remove button ("x"), **Then** the system disassociates the POI from the list immediately.
3. **Given** the "Curated Lists" section, **When** selecting an existing list or typing a new list name, **Then** the system links the POI to that list immediately.

---

### User Story 6 - Explorer Table Address Field Parity & Filtering (Priority: P2)

As a traveler viewing the POI Explorer table, I want the table to expose the exact same address fields as the CSV import workbench (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`) and filter POIs by list membership.

**Independent Test**: Configure Explorer table columns to display all 7 address fields. Verify CSV-imported values display accurately. Filter table by list "Hillman Wonders" and verify only members appear.

**Acceptance Scenarios**:
1. **Given** the POI Explorer table column selector, **When** configuring columns, **Then** options for `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code` are available and togglable.
2. **Given** the POI Explorer filter bar, **When** opened, **Then** a "List" filter dropdown allows filtering POIs by one or more assigned lists.

---

### User Story 7 - Explorer Multi-Select Bulk Edit for Core Attributes (Priority: P2)

As a traveler curating multiple POIs, I want to bulk edit primary address fields, duration metrics, visited date, and add or remove tags across all selected POIs in a single operation without altering GPS coordinates.

**Independent Test**: Select 5 POIs in the Explorer. Open "Bulk Edit". Set city to "Kyoto", country to "Japan", visit duration to 2.5 hours, itinerary duration to 1 day, add tag "UNESCO", and remove tag "Draft". Apply changes. Verify all 5 POIs reflect these updates in $< 2$ seconds without re-geocoding.

**Acceptance Scenarios**:
1. **Given** multiple POIs selected in the Explorer table, **When** opening Bulk Edit, **Then** fields are available for primary address (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`), visit duration (hours), itinerary duration (days), visited date, tag to add, and tag to delete.
2. **Given** a tag to add, **When** bulk edit executes, **Then** the tag is added to selected POIs not possessing it without duplicates.
3. **Given** a tag to delete, **When** bulk edit executes, **Then** the tag is removed from selected POIs possessing it and ignored for others.
4. **Given** duration and address fields updated in bulk, **When** submitted, **Then** all selected POIs receive new values and `updated_at` timestamps update while coordinates remain unchanged.

---

### User Story 8 - Explorer Table Row Click Interactions: Zoom vs Edit (Priority: P1)

As a traveler exploring destinations on the map and table, I want single-clicking a table row to center and zoom the map to that POI, and double-clicking a table row to open the full edit panel so that I can seamlessly navigate without accidental drawer popups.

**Independent Test**: Single-click a row in the Explorer table; verify map flies to and zooms on the selected POI marker while edit drawer remains closed. Double-click the same row; verify the edit drawer opens immediately.

**Acceptance Scenarios**:
1. **Given** a POI row displayed in the Explorer table, **When** the traveler single-clicks the row, **Then** the system highlights the POI, centers the map viewport on its coordinates, and zooms in.
2. **Given** a POI row displayed in the Explorer table, **When** the traveler double-clicks the row, **Then** the system opens the `POIEditDrawer` for that POI.
3. **Given** multi-select mode active, **When** the traveler clicks a row or checkbox, **Then** the system toggles selection for that row without opening the edit drawer.

---

### User Story 9 - Main POI DB Completeness Auditing & "Ignore Fields" Parity (Priority: P1)

As a traveler curating a high-quality destination library, I want the main POI database to provide completeness auditing that checks for missing address or websites (unless exempted via `no_address` or `no_websites`), and flags any legacy record missing location or photo so that I can audit and resolve incomplete destinations.

**Independent Test**: View POIs in Explorer. Filter by "Needs Action" / "Missing Data". Verify POIs missing street addresses or websites are flagged unless marked with an exemption (`no_address`, `no_websites`). In the edit drawer, check "No Address Available"; save and verify the POI is now marked as complete.

**Acceptance Scenarios**:
1. **Given** a POI in the main database, **When** auditing completeness, **Then** the system evaluates:
   - **Photo**: `hero_image_url` is non-empty (mandatory; cannot be exempted).
   - **Coordinates**: Valid `lat` and `lon` present (mandatory; cannot be exempted).
   - **Address**: `street_address` is non-empty OR `addresses[0].street` is non-empty OR `no_address = true` OR `addresses[0].skip_address = true`.
   - **Websites**: `official_url` is non-empty OR `related_websites` is non-empty OR `no_websites = true`.
2. **Given** a POI missing any unexempted criteria, **When** displayed in the Explorer table, **Then** the system displays a visual missing-data indicator badge specifying the missing categories.
3. **Given** the Explorer filter bar, **When** filtering by completeness audit, **Then** travelers can filter by: `All`, `Complete`, `Needs Action`, `Missing Address`, and `Missing Websites`.
4. **Given** the POI edit drawer, **When** viewing Data Availability, **Then** checkboxes are available for `No Address Available` and `No Websites Available` (no photo/location exemption checkboxes).

---

### User Story 10 - Hero Photo Display & Structured Address Migration (Priority: P1)

As a traveler editing a POI, I want the Hero photo URL and preview displayed prominently right below the POI Name at the top of the edit panel, and I want every address record structured with complete administrative levels and a "Skip Address" checkbox.

**Independent Test**: Open a POI with a photo in `POIEditDrawer`. Verify the hero image thumbnail and editable URL input are displayed immediately below the Name input. Open the address editor; verify fields for Street Address, ZipCode, Locality, Admin Level 2, Admin Level 1, Country, and a "Skip Address" checkbox for each address record. Save changes and verify database persistence.

**Acceptance Scenarios**:
1. **Given** `POIEditDrawer` opened for a POI, **When** rendered, **Then** a dedicated "Hero Photo" section appears immediately below the POI Name field, displaying an image thumbnail preview and an editable URL text input.
2. **Given** an address record in `MultiAddressEditor`, **When** viewed or edited, **Then** fields are available for:
   - `street` (Street Address)
   - `postal_code` (Zip / Postal Code)
   - `locality` (Town / City / Locality)
   - `admin_level_2` (County / District)
   - `admin_level_1` (State / Province)
   - `country` (Country)
   - `skip_address` (Checkbox: "Skip address / not available")
3. **Given** existing POI records in PostgreSQL, **When** migration `0021` executes, **Then** existing addresses in `addresses` JSONB are migrated losslessly into this standardized structure with default `skip_address = false`.

---

## Detailed Field Comparison Matrix: POI Import Dialog vs Main POI DB

| Field Category | POI Import (Ingest Candidates) | Main POI DB (`pois` table) | Parity Status & Action |
|---|---|---|---|
| **POI Name** | `poi_name VARCHAR(255)` | `name VARCHAR(255)` | Matches (1:1 mapping) |
| **Hero Photo** | `hero_image_url TEXT` (Mandatory for commit) | Stored in `image_urls[0] JSONB` | **Mandatory**: Add direct `hero_image_url VARCHAR(1000)` to `pois`; prohibit save without photo; display at top of edit panel |
| **Coordinates** | `latitude`, `longitude`, `geom` (Mandatory for commit) | `geom geography(Point, 4326)` (Mandatory) | Matches: strictly prohibit save without coordinates |
| **Street Address** | `street_address VARCHAR(255)` | Historical: in `addresses[0]` only | **Incorporated**: Add top-level `street_address VARCHAR(255)` column to `pois` |
| **Postal Code** | `postal_code VARCHAR(32)` | Historical: in `addresses[0]` only | **Incorporated**: Add top-level `postal_code VARCHAR(32)` column to `pois` |
| **Locality (Town/City)** | `locality VARCHAR(150)` | `locality VARCHAR(150)` | Matches (sync top-level & `addresses[0]`) |
| **Admin Level 2 (County)** | `admin_level_2 VARCHAR(100)` | `admin_level_2 VARCHAR(100)` | Matches (sync top-level & `addresses[0]`) |
| **Admin Level 1 (State)** | `admin_level_1` / `state_province` | `admin_level_1 VARCHAR(100)` | **Incorporated**: Add `state_province VARCHAR(100)` column to `pois` |
| **Country** | `country VARCHAR(100)` | `country_code VARCHAR(2)` | **Incorporated**: Add full-text `country VARCHAR(100)` column to `pois` |
| **Address Records** | `addresses JSONB` | `addresses JSONB` | **Incorporated**: Standardize schema to include `locality`, `admin_level_2`, and `skip_address` |
| **Exemption: Address** | `no_address BOOLEAN` | `no_address BOOLEAN` | Matches |
| **Exemption: Websites** | `no_websites BOOLEAN` | `no_websites BOOLEAN` | Matches |
| **Exemption: Photo** | **PROHIBITED** | **PROHIBITED** | **Strict Invariant**: Location and Photo cannot be exempted |
| **Exemption: Location** | **PROHIBITED** | **PROHIBITED** | **Strict Invariant**: Location and Photo cannot be exempted |
| **Official Website** | `official_url TEXT` | `official_url TEXT` | Matches |
| **Wikipedia URL** | `wiki_url TEXT` | `wiki_url TEXT` | Matches |
| **Related Websites** | `related_websites JSONB` | `related_websites JSONB` | Matches |
| **Visit Duration** | `recommended_duration_hours` | `recommended_duration_hours` | Matches |
| **Visit Days** | `recommended_visit_days` | `recommended_visit_days` | Matches |
| **Tags** | `tags JSONB` | `tags` M:N (`poi_tags`) | Functional parity |
| **Visited Dates** | `dates_visited JSONB` | `visited_dates JSONB` | Matches (aliased) |

---

## Architectural Rules for Import & Main DB Consistency

1. **Mandatory Core Invariant**: Every destination in both `ingest_candidates` and `pois` MUST have valid GPS coordinates and a photo URL. Staging candidates lacking either cannot be promoted (`COMMIT` blocked); existing or new POIs cannot be saved without both.
2. **Exemption Restriction Invariant**: Manual exemptions are strictly confined to `no_address` (and `skip_address` per address item) and `no_websites`. No exemptions exist for location or photo.
3. **Structured Address Record Invariant**: Every object stored within the `addresses` JSONB column (on both `ingest_candidates` and `pois`) MUST strictly adhere to the standardized schema:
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
4. **Audit Consistency Invariant**: The completeness audit logic must use identical rules across both the Import Workbench and the Main POI Explorer. A POI is considered complete if and only if:
   - `Photo`: `Boolean(hero_image_url)` is true (mandatory).
   - `Coordinates`: `lat != null && lon != null` is true (mandatory).
   - `Address`: `Boolean(street_address) || Boolean(addresses[0]?.street) || no_address || addresses[0]?.skip_address` is true.
   - `Websites`: `Boolean(official_url) || Boolean(related_websites?.length) || no_websites` is true.
5. **Coordinate Protection Invariant**: Manual address text updates, CSV address updates, and bulk address edits MUST NOT trigger automatic Nominatim re-geocoding, preserving existing GPS coordinates intact.
6. **Interaction Disambiguation Rule**: In the Explorer table, single-click row events trigger map flight/zoom (`onSelectPOI`); double-click row events trigger drawer opening (`onEditPOI`). Clicking selection checkboxes or action buttons stops propagation.

---

## Requirements

All requirements follow strict EARS syntax.

### Functional Requirements

#### Core Invariants: Mandatory Photo & Location
- **[REQ-INV-001]** _Ubiquitous_: The system shall mandate non-null geographic coordinates (`geom geography(Point, 4326)` / `lat`, `lon`) on every point of interest, rejecting any save or promotion operation that lacks coordinates.
- **[REQ-INV-002]** _Ubiquitous_: The system shall mandate a non-empty photo URL (`hero_image_url` / `image_urls`) on every point of interest, rejecting any save or promotion operation that lacks a photo.
- **[REQ-INV-003]** _Unwanted Behaviour_: If a traveler attempts to save a POI or commit an ingest candidate without geographic coordinates or without a photo URL, then the system shall reject the transaction with an RFC 7807 422 Unprocessable Entity error and descriptive error message.

#### Source & Timestamp Provenance
- **[REQ-SRC-001]** _Ubiquitous_: The system shall persist the creation origin (`source_type`) for every point of interest, categorized strictly as `Manual`, `Web`, `CSV`, or `Photo`.
- **[REQ-SRC-002]** _State-Driven_: While saving a POI with `source_type` of `Web`, `CSV`, or `Photo`, the system shall persist the source origin identifier (`source_value`) containing respectively the website URL, CSV filename, or photo file path/name.
- **[REQ-SRC-003]** _State-Driven_: While saving a POI with `source_type` of `Manual`, the system shall set the source origin details to null or empty.
- **[REQ-SRC-004]** _Ubiquitous_: The system shall record a timezone-aware creation timestamp (`created_at`) on every POI at the time of creation.
- **[REQ-SRC-005]** _Event-Driven_: When any field on a POI is updated, the system shall automatically record a timezone-aware last-updated timestamp (`updated_at`).

#### Curated Lists & CSV Ingestion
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

#### Address Parity & Structure Migration
- **[REQ-GEO-001]** _Ubiquitous_: The system shall maintain dedicated top-level address fields on the `pois` table matching the CSV import schema, specifically `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code`.
- **[REQ-GEO-002]** _Event-Driven_: When configuring columns in the POI Explorer table, the system shall allow travelers to toggle visibility for `street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, and `postal_code`.
- **[REQ-GEO-003]** _Ubiquitous_: The database schema shall structure each object in the `addresses` JSONB column with fields: `street`, `postal_code`, `locality`, `admin_level_2`, `admin_level_1`, `country`, `country_code`, and `skip_address`.
- **[REQ-GEO-004]** _Event-Driven_: When executing database migration `0021`, the migration runner shall migrate all existing records in `addresses` JSONB into the standardized structure, populating `skip_address = false` by default.
- **[REQ-GEO-005]** _Event-Driven_: When editing addresses in `MultiAddressEditor`, the system shall provide dedicated input controls for Street Address, Postal Code, Locality, Admin Level 2, Admin Level 1, Country, and a "Skip Address" checkbox.

#### Completeness Auditing & Exemptions
- **[REQ-AUD-001]** _Ubiquitous_: The database schema shall maintain boolean exemption flags `no_address` and `no_websites` on both `pois` and `ingest_candidates`.
- **[REQ-AUD-002]** _Ubiquitous_: The system shall classify a POI as audit-complete if and only if:
  1. Photo: `hero_image_url` is non-empty (mandatory).
  2. Location: GPS coordinates (`geom` / `lat`, `lon`) are present (mandatory).
  3. Address: `street_address` is non-empty OR `addresses[0].street` is non-empty OR `no_address = true` OR `addresses[0].skip_address = true`.
  4. Websites: `official_url` is non-empty OR `related_websites` is non-empty OR `no_websites = true`.
- **[REQ-AUD-003]** _Event-Driven_: When a POI is missing any unexempted audit criteria (Address or Websites), the Explorer table shall render a visual defect indicator listing the missing categories.
- **[REQ-AUD-004]** _Event-Driven_: When filtering in the POI Explorer, the filter bar shall provide an "Audit Status" filter allowing filtering by `All`, `Complete`, `Needs Action`, `Missing Address`, and `Missing Websites`.
- **[REQ-AUD-005]** _Event-Driven_: When editing a POI in `POIEditDrawer`, the system shall provide checkbox controls in the Data Availability section for `No Address Available` and `No Websites Available`.

#### Explorer UI & Table Interactions
- **[REQ-UI-001]** _Event-Driven_: When rendering `POIEditDrawer`, the system shall display the Hero Photo section (including image thumbnail preview and editable URL input) immediately below the POI Name input.
- **[REQ-UI-002]** _Event-Driven_: When a traveler single-clicks a POI row in the Explorer table, the system shall center and zoom the map viewport to that POI without opening the edit drawer.
- **[REQ-UI-003]** _Event-Driven_: When a traveler double-clicks a POI row in the Explorer table, the system shall open the `POIEditDrawer` for that POI.

#### Bulk Operations
- **[REQ-BLK-001]** _Event-Driven_: When travelers execute a bulk edit on multiple selected POIs, the system shall allow editing primary address fields (`street_address`, `city`, `state_province`, `admin_level_1`, `admin_level_2`, `country`, `postal_code`), updating textual address attributes only while preserving existing GPS coordinates intact without triggering re-geocoding.
- **[REQ-BLK-002]** _Event-Driven_: When travelers execute a bulk edit on multiple selected POIs, the system shall allow editing visit duration (`recommended_duration_hours`) and itinerary duration (`recommended_visit_days`).
- **[REQ-BLK-003]** _Event-Driven_: When travelers specify a visited date in a bulk edit, the system shall append the date to each selected POI's existing `visited_dates` list (if not already present), preserving prior trip history and updating `visit_state` accordingly without duplicating dates.
- **[REQ-BLK-004]** _Event-Driven_: When travelers specify a tag to add in a bulk edit, the system shall add the tag to each selected POI that does not currently possess it and avoid creating duplicate tags on POIs that already have it.
- **[REQ-BLK-005]** _Event-Driven_: When travelers specify a tag to delete in a bulk edit, the system shall remove the tag from each selected POI that possesses it and perform a no-op for POIs that do not have the tag.

---

## Success Criteria

### Measurable Outcomes

- **SC-001**: 100% of newly created POIs across all four ingestion channels (Manual, Web extension, CSV promotion, Photo ingestion) persist accurate `source_type`, `source_value`, and timestamps.
- **SC-002**: 100% of POIs saved or promoted have valid non-null GPS coordinates and a non-empty photo URL; 0 POIs exist in the database without coordinates or without a photo.
- **SC-003**: Travelers can assign an entire CSV import batch to an existing or new list in under 3 clicks during the import workflow.
- **SC-004**: 100% of POI records in the main database have structured address JSONB records matching the POI Import schema.
- **SC-005**: Single-clicking an Explorer row triggers map pan/zoom within 100ms; double-clicking opens `POIEditDrawer` within 200ms.
- **SC-006**: The Explorer completeness audit filter surfaces 100% of POIs with missing unexempted fields (Address, Websites).
- **SC-007**: Hero Photo preview and URL are visible in the top 250px of `POIEditDrawer` immediately following the Name field.
- **SC-008**: Bulk editing across up to 50 POIs applies changes atomically in a single network request in $< 1.5$ seconds without re-geocoding.
