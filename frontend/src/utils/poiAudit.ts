// Copyright (c) 2026 Tim Olker
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

export interface POIAuditRecord {
  hero_image_url?: string | null;
  image_urls?: string[] | null;
  lat?: number | null;
  lon?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  canonical_lat?: number | null;
  canonical_lng?: number | null;
  street_address?: string | null;
  address?: string | null;
  addresses?: Array<{ street?: string | null; skip_address?: boolean | null }> | null;
  official_url?: string | null;
  wiki_url?: string | null;
  related_websites?: Array<{ name?: string; url?: string }> | null;
  no_address?: boolean | null;
  no_websites?: boolean | null;
}

export type POIAuditCategory = "Photo" | "Location" | "Address" | "Websites";

/**
 * Calculates missing completeness categories for a POI according to REQ-AUD-002:
 * 1. Photo: hero_image_url is non-empty (or image_urls has non-empty URL)
 * 2. Location: GPS coordinates (lat, lon) are present
 * 3. Address: street_address is non-empty OR addresses[0].street is non-empty OR no_address = true OR addresses[0].skip_address = true
 * 4. Websites: official_url is non-empty OR wiki_url is non-empty OR related_websites is non-empty OR no_websites = true
 */
export function getPOIMissingFields(poi: POIAuditRecord): POIAuditCategory[] {
  const missing: POIAuditCategory[] = [];

  // 1. Photo
  const hasPhoto = Boolean(
    (poi.hero_image_url && poi.hero_image_url.trim()) ||
    (Array.isArray(poi.image_urls) && poi.image_urls.some((u) => u && u.trim()))
  );
  if (!hasPhoto) missing.push("Photo");

  // 2. Location (Coordinates)
  const lat = poi.latitude ?? poi.lat ?? poi.canonical_lat;
  const lon = poi.longitude ?? poi.lon ?? poi.canonical_lng;
  const hasLocation =
    lat != null &&
    lon != null &&
    !isNaN(Number(lat)) &&
    !isNaN(Number(lon)) &&
    !(Number(lat) === 0 && Number(lon) === 0);
  if (!hasLocation) missing.push("Location");

  // 3. Address
  const firstAddr = Array.isArray(poi.addresses) && poi.addresses.length > 0 ? poi.addresses[0] : null;
  const hasAddress =
    Boolean(poi.no_address) ||
    Boolean(firstAddr?.skip_address) ||
    Boolean(poi.street_address && poi.street_address.trim()) ||
    Boolean(poi.address && poi.address.trim()) ||
    Boolean(firstAddr?.street && firstAddr.street.trim());
  if (!hasAddress) missing.push("Address");

  // 4. Websites
  const hasWebsites =
    Boolean(poi.no_websites) ||
    Boolean(poi.official_url && poi.official_url.trim()) ||
    Boolean(poi.wiki_url && poi.wiki_url.trim()) ||
    Boolean(Array.isArray(poi.related_websites) && poi.related_websites.length > 0);
  if (!hasWebsites) missing.push("Websites");

  return missing;
}

export function isPOIAuditComplete(poi: POIAuditRecord): boolean {
  return getPOIMissingFields(poi).length === 0;
}
