# Quickstart & Verification Guide: 020-POI-source-and-list

This guide details the step-by-step developer verification scenarios for Feature 020: POI Source Tracking, Lists, Mandatory Core Attributes, Completeness Auditing, Address Migration, and Explorer Interactions.

---

## 1. Environment Preparation & Database Migration

1. Ensure the local PostGIS container is running:
   ```bash
   docker compose up -d
   ```
2. Apply the Alembic schema migrations:
   ```bash
   alembic upgrade head
   alembic check
   ```
3. Start the local backend API gateway:
   ```bash
   uvicorn services.local_gateway:app --reload --port 8000
   ```
4. Start the frontend Vite development server:
   ```bash
   cd frontend && npm run dev
   ```

---

## 2. Verification Scenarios

### Scenario 1: Mandatory Photo & Location Enforcement (Negative Tests)

1. **Attempting to Save Without Coordinates**:
   - Open the Explorer and click **Add POI**.
   - Enter Name `"No Location Peak"` and provide a photo URL, but leave latitude/longitude empty.
   - Click **Save**.
   - **Expected**: Save is blocked with validation error: *"A valid geographic location is required."* Database insert is rejected.
2. **Attempting to Save Without Photo**:
   - In **Add POI**, enter Name `"No Photo Trail"` and coordinates (e.g. `47.6062, -122.3321`), but leave the Hero Photo URL input empty.
   - Click **Save**.
   - **Expected**: Save is blocked with validation error: *"A photo URL is required for every destination."* Database insert is rejected.
3. **Valid Creation**:
   - Provide both photo URL and coordinates.
   - Click **Save**.
   - **Expected**: POI saves successfully with `source_type = 'Manual'`, `created_at` initialized, and `is_complete` evaluated.

---

### Scenario 2: Legacy Photo Backfill Verification

1. Verify that database migration `0021` backfilled existing records:
   ```sql
   SELECT id, name, hero_image_url FROM pois WHERE hero_image_url IS NULL;
   ```
   - **Expected**: Returns `0 rows`.
   - Every existing record has a non-empty `hero_image_url`.

---

### Scenario 3: Hero Photo Display in Edit Drawer

1. In the Explorer table, open a POI in `POIEditDrawer`.
2. Inspect the top of the form directly below the **Name** input.
3. **Expected**:
   - A dedicated **Hero Photo** card is rendered.
   - Displays an image preview thumbnail of `hero_image_url`.
   - Displays an editable text input for the URL.
   - Changing the URL immediately updates the thumbnail preview.

---

### Scenario 4: Address Structure Migration & Per-Address Skip Checkbox

1. In `POIEditDrawer`, scroll to the **Addresses** section.
2. Verify that each address card displays inputs for:
   - Street Address
   - Zip / Postal Code
   - Locality (Town / City)
   - Admin Level 2 (County / District)
   - Admin Level 1 (State / Province)
   - Country
   - **"Skip address / not available"** checkbox (`skip_address`).
3. Check the "Skip address" checkbox on an address lacking street numbers.
4. Save the POI and inspect the database:
   ```sql
   SELECT addresses FROM pois WHERE id = '<poi-id>';
   ```
   - **Expected**: The JSONB object contains `"skip_address": true` and all administrative level keys.

---

### Scenario 5: Main DB Completeness Auditing & Filter

1. In the Explorer filter bar, locate the **Audit Status** dropdown.
2. Select **"Needs Action"**.
3. **Expected**:
   - Only POIs missing an address (and without `no_address` or `skip_address`) or missing websites (without `no_websites`) are displayed.
   - The table rows render defect badges specifying the missing items (e.g. `Missing: Address`).
4. Select **"Complete"**.
   - **Expected**: Only POIs that satisfy all four criteria (Photo present, Location present, Address satisfied/exempted, Websites satisfied/exempted) appear.

---

### Scenario 6: Table Row Click Interactions (Single-Click vs Double-Click)

1. **Single-Click**:
   - Click once on a row in the Explorer table (outside checkboxes or action buttons).
   - **Expected**: The map pans and zooms to the clicked POI marker. The `POIEditDrawer` remains **closed**.
2. **Double-Click**:
   - Double-click a row in the Explorer table.
   - **Expected**: The `POIEditDrawer` opens immediately for that POI.
3. **Multi-Select Click**:
   - Turn on Multi-Select mode.
   - Click a row.
   - **Expected**: The row checkbox toggles on/off without opening the edit drawer.

---

### Scenario 7: CSV Import List Assignment & Dual-Attachment

1. Upload a CSV file in the CSV Upload modal.
2. Enter a new list name in **Assign to List** (e.g. `"Wonders Batch"`).
3. In the Import Workbench, ensure at least one candidate updates an existing POI (`UPDATE_EXISTING`) and one is newly accepted (`ACCEPT`).
4. Commit all candidates.
5. In PostgreSQL:
   ```sql
   SELECT p.name FROM pois p JOIN poi_lists pl ON p.id = pl.poi_id JOIN lists l ON pl.list_id = l.id WHERE l.title = 'Wonders Batch';
   ```
   - **Expected**: Both newly created and updated existing POIs are linked to `"Wonders Batch"`.

---

### Scenario 8: Explorer Multi-Select Bulk Operations

1. Select 4 POIs on the Explorer table.
2. Click **Bulk Edit**.
3. In the modal:
   - Edit City to `"Kyoto"`, Country to `"Japan"`.
   - Set Visit Duration to `3.5` hours.
   - Add Visited Date `"2026-10-15"`.
   - Add Tag `"Autumn"`, Remove Tag `"Draft"`.
   - Associate with list `"Japan 2026"`.
4. Click **Apply Changes**.
5. **Expected**:
   - All 4 POIs update atomically in a single request.
   - GPS coordinates remain identical (no Nominatim calls made).
   - `"2026-10-15"` is appended to `visited_dates` without wiping earlier dates.
   - Selected POIs belong to `"Japan 2026"`.
6. Open **Bulk Edit** again, select **Remove from List** -> `"Japan 2026"`.
7. Once detached, verify the prompt appears: *"List 'Japan 2026' now has 0 POIs. Do you want to delete this list?"*. Confirm deletion and verify list is deleted from the DB.
