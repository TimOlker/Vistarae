# Data Model: 020-POI-source-and-list

## 1. Relational Entities (PostgreSQL 16+ / PostGIS)

```mermaid
erDiagram
    users ||--o{ pois : owns
    users ||--o{ lists : owns
    users ||--o{ ingest_jobs : creates
    lists ||--o{ poi_lists : contains
    pois ||--o{ poi_lists : member_of
    pois ||--o{ poi_tags : tagged_with
    tags ||--o{ poi_tags : applied_to
    ingest_jobs ||--o| lists : targets

    pois {
        uuid id PK
        uuid user_id FK
        uuid parent_poi_id FK
        varchar_255 name
        varchar_1000 hero_image_url "NOT NULL (Mandatory)"
        geography_4326 geom "NOT NULL (Mandatory)"
        text description
        text reason_to_visit
        varchar_500 address
        varchar_255 street_address
        varchar_100 city
        varchar_100 state_province
        varchar_100 admin_level_1
        varchar_100 admin_level_2
        varchar_150 locality
        varchar_100 country
        varchar_2 country_code
        varchar_32 postal_code
        varchar_50 source_type
        varchar_1000 source_value
        jsonb addresses "Array of AddressRecord with skip_address"
        jsonb states
        jsonb countries
        jsonb visited_dates
        varchar_32 visit_state
        boolean already_visited
        boolean want_to_visit_again
        boolean visit_pending
        numeric_4_2 recommended_duration_hours
        integer recommended_visit_days
        text estimated_visit_time_notes
        boolean no_address
        boolean no_websites
        timestamptz created_at
        timestamptz updated_at
    }

    lists {
        uuid id PK
        uuid user_id FK
        varchar_255 title "Unique per user (case-insensitive)"
        text description
        boolean is_public
        timestamptz created_at
        timestamptz updated_at
    }

    poi_lists {
        uuid poi_id PK, FK
        uuid list_id PK, FK
        timestamptz created_at
    }

    ingest_jobs {
        uuid id PK
        uuid user_id FK
        uuid target_list_id FK
        varchar_16 job_status
        integer total_rows
        integer processed_rows
        jsonb duplicate_payloads
        jsonb error_summary
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 2. Database Schema Modifications (Alembic Migration 0021)

**Revision**: `0021`  
**Down Revision**: `0020`  
**Target Table**: `pois`

### Upgrade Migration:
```sql
-- 1. Add top-level address columns and hero_image_url
ALTER TABLE pois ADD COLUMN street_address VARCHAR(255) NULL;
ALTER TABLE pois ADD COLUMN state_province VARCHAR(100) NULL;
ALTER TABLE pois ADD COLUMN postal_code VARCHAR(32) NULL;
ALTER TABLE pois ADD COLUMN country VARCHAR(100) NULL;
ALTER TABLE pois ADD COLUMN hero_image_url VARCHAR(1000) NULL;

-- 2. Backfill hero_image_url from existing image_urls[0] or default placeholder
UPDATE pois
SET hero_image_url = COALESCE(
  image_urls->>0,
  'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80'
)
WHERE hero_image_url IS NULL OR trim(hero_image_url) = '';

-- Apply NOT NULL constraint after backfill
ALTER TABLE pois ALTER COLUMN hero_image_url SET NOT NULL;

-- 3. Backfill top-level address fields from addresses JSONB
UPDATE pois
SET
  street_address = COALESCE(street_address, addresses->0->>'street', addresses->0->>'street_address', address),
  state_province = COALESCE(state_province, addresses->0->>'state_province', admin_level_1),
  postal_code = COALESCE(postal_code, addresses->0->>'postal_code'),
  country = COALESCE(country, addresses->0->>'country')
WHERE addresses IS NOT NULL AND jsonb_array_length(addresses) > 0;

-- 4. Standardize existing addresses JSONB structure to include skip_address and all administrative levels
UPDATE pois
SET addresses = (
  SELECT jsonb_agg(
    jsonb_build_object(
      'street', COALESCE(elem->>'street', elem->>'street_address', ''),
      'postal_code', COALESCE(elem->>'postal_code', elem->>'zip_code', ''),
      'locality', COALESCE(elem->>'locality', elem->>'city', ''),
      'admin_level_2', COALESCE(elem->>'admin_level_2', ''),
      'admin_level_1', COALESCE(elem->>'admin_level_1', elem->>'state_province', elem->>'state', ''),
      'country', COALESCE(elem->>'country', 'United States'),
      'country_code', COALESCE(elem->>'country_code', 'US'),
      'skip_address', COALESCE((elem->>'skip_address')::boolean, FALSE)
    )
  )
  FROM jsonb_array_elements(addresses) AS elem
)
WHERE addresses IS NOT NULL AND jsonb_array_length(addresses) > 0;

-- 5. Performance indexes for address and list lookups
CREATE INDEX idx_pois_user_state_country ON pois (user_id, country, state_province);
CREATE INDEX idx_pois_user_city ON pois (user_id, city);
CREATE INDEX idx_pois_user_hero_photo ON pois (user_id, hero_image_url);
```

### Reversible Downgrade:
```sql
DROP INDEX IF EXISTS idx_pois_user_hero_photo;
DROP INDEX IF EXISTS idx_pois_user_city;
DROP INDEX IF EXISTS idx_pois_user_state_country;
ALTER TABLE pois DROP COLUMN IF EXISTS hero_image_url;
ALTER TABLE pois DROP COLUMN IF EXISTS country;
ALTER TABLE pois DROP COLUMN IF EXISTS postal_code;
ALTER TABLE pois DROP COLUMN IF EXISTS state_province;
ALTER TABLE pois DROP COLUMN IF EXISTS street_address;
```

---

## 3. Python Domain Models & Pydantic Schemas

### 3.1 Standardized `AddressRecord` Value Object
```python
from pydantic import Field
from vistarae_core.schemas.base import StrictBaseModel

class AddressRecord(StrictBaseModel):
    """Canonical structured address value object matching POI Import schema."""
    street: str | None = Field(None, max_length=255, description="Street address line")
    postal_code: str | None = Field(None, max_length=32, description="Postal / ZIP code")
    locality: str | None = Field(None, max_length=150, description="City, town, or locality")
    admin_level_2: str | None = Field(None, max_length=100, description="County or district")
    admin_level_1: str | None = Field(None, max_length=100, description="State or province")
    country: str = Field(..., min_length=2, max_length=100, description="Standard country name")
    country_code: str | None = Field("US", max_length=2, description="ISO 3166-1 alpha-2 code")
    skip_address: bool = Field(False, description="Manual exemption indicating this address is skipped/acceptable")
```

### 3.2 POI Creation & Response DTOs
```python
class POIBase(StrictBaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    hero_image_url: str = Field(..., min_length=1, max_length=1000, description="Mandatory photo URL")
    lat: float = Field(..., ge=-90.0, le=90.0, description="Mandatory latitude")
    lon: float = Field(..., ge=-180.0, le=180.0, description="Mandatory longitude")
    description: str | None = None
    reason_to_visit: str | None = None
    street_address: str | None = None
    city: str | None = None
    state_province: str | None = None
    admin_level_1: str | None = None
    admin_level_2: str | None = None
    locality: str | None = None
    country: str | None = None
    country_code: str = "US"
    postal_code: str | None = None
    addresses: list[AddressRecord] = Field(default_factory=list)
    source_type: SourceType = SourceType.MANUAL
    source_value: str | None = None
    no_address: bool = False
    no_websites: bool = False

class POIResponse(POIBase):
    id: UUID
    user_id: UUID
    is_complete: bool = True
    missing_criteria: list[str] = Field(default_factory=list)
    lists: list[ListMembershipSummary] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    visited_dates: list[str] = Field(default_factory=list)
    visit_state: str = "not_visited"
    already_visited: bool = False
    want_to_visit_again: bool = False
    visit_pending: bool = True
    rating: int | None = None
    recommended_duration_hours: Decimal | None = None
    recommended_visit_days: int = 1
    estimated_visit_time_notes: str | None = None
    created_at: datetime
    updated_at: datetime
```

### 3.3 Multi-Field Bulk Edit Schema
```python
class BulkAddressUpdate(StrictBaseModel):
    street_address: str | None = None
    city: str | None = None
    state_province: str | None = None
    admin_level_1: str | None = None
    admin_level_2: str | None = None
    country: str | None = None
    postal_code: str | None = None

class BulkMultiFieldPayload(StrictBaseModel):
    address: BulkAddressUpdate | None = None
    hero_image_url: str | None = Field(None, min_length=1, max_length=1000)
    recommended_duration_hours: Decimal | None = Field(None, ge=Decimal("0.25"), le=Decimal("12.00"))
    recommended_visit_days: int | None = Field(None, ge=1, le=365)
    add_visited_date: str | None = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    add_tag: str | None = Field(None, min_length=1, max_length=50)
    remove_tag: str | None = Field(None, min_length=1, max_length=50)
    add_to_list_id: UUID | None = None
    remove_from_list_id: UUID | None = None

class BulkOperationResponse(StrictBaseModel):
    modified_count: int
    remaining_in_list_count: int | None = None
```

---

## 4. Frontend State & Audit Models

### 4.1 Completeness Audit Calculation
```typescript
export function getPoiMissingFields(poi: {
  hero_image_url?: string | null;
  lat?: number | null;
  lon?: number | null;
  street_address?: string | null;
  addresses?: AddressRecord[] | null;
  no_address?: boolean | null;
  official_url?: string | null;
  related_websites?: any[] | null;
  no_websites?: boolean | null;
}): string[] {
  const missing: string[] = [];

  // 1. Mandatory Photo
  if (!poi.hero_image_url || !poi.hero_image_url.trim()) {
    missing.push("Photo");
  }

  // 2. Mandatory Coordinates
  if (poi.lat == null || poi.lon == null) {
    missing.push("Coordinates");
  }

  // 3. Address (Data or Exemption)
  const hasStreet =
    Boolean(poi.street_address && poi.street_address.trim()) ||
    Boolean(poi.addresses?.[0]?.street && poi.addresses[0].street.trim()) ||
    Boolean(poi.no_address) ||
    Boolean(poi.addresses?.[0]?.skip_address);
  if (!hasStreet) {
    missing.push("Address");
  }

  // 4. Websites (Data or Exemption)
  const hasWebsites =
    Boolean(poi.official_url && poi.official_url.trim()) ||
    Boolean(poi.related_websites && poi.related_websites.length > 0) ||
    Boolean(poi.no_websites);
  if (!hasWebsites) {
    missing.push("Websites");
  }

  return missing;
}

export function isPoiComplete(poi: any): boolean {
  return getPoiMissingFields(poi).length === 0;
}
```

### 4.2 Explorer Table Columns Configuration
```typescript
export interface POITableColumnConfig {
  id: string;
  label: string;
  visible: boolean;
  order: number;
}

// Canonical Address & Audit Columns added to DEFAULT_TABLE_COLUMNS:
// - street_address: { id: "street_address", label: "Street Address", visible: true, order: 4 }
// - city: { id: "city", label: "City", visible: true, order: 5 }
// - state_province: { id: "state_province", label: "State / Province", visible: true, order: 6 }
// - admin_level_1: { id: "admin_level_1", label: "Admin Level 1", visible: false, order: 7 }
// - admin_level_2: { id: "admin_level_2", label: "Admin Level 2", visible: false, order: 8 }
// - country: { id: "country", label: "Country", visible: true, order: 9 }
// - postal_code: { id: "postal_code", label: "Postal Code", visible: false, order: 10 }
// - audit_status: { id: "audit_status", label: "Audit Status", visible: true, order: 11 }
// - lists: { id: "lists", label: "Lists", visible: true, order: 12 }
// - source_type: { id: "source_type", label: "Source", visible: true, order: 13 }
```
