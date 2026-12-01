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

// Copyright (c) 2026 Vistarae. All rights reserved.
// SPDX-License-Identifier: Apache-2.0

export interface CoordinatePoint {
  lng: number; // Longitude in degrees (-180.0 to 180.0)
  lat: number; // Latitude in degrees (-90.0 to 90.0)
}

export interface BoundingBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export type VisitState =
  | "not_visited"
  | "visited_do_not_return"
  | "visited_return";

export type MapLayerId =
  | "osm"
  | "openfreemap"
  | "satellite"
  | "google-roadmap"
  | "google-hybrid"
  | "road"
  | "amap"
  | "baidu";

export interface LayerConfig {
  id: MapLayerId;
  name: string;
  isShifted: boolean; // True for Amap (GCJ-02) and Baidu (BD-09)
  type?: "raster" | "vector";
  styleUrl?: string;
  tiles: string[];
  maxZoom: number;
  attribution: string;
}

export const SESSION_KEY_EXPLORER_GROUPING = "vistarae_explorer_grouping";

export interface POIMapFeature {
  id: string;
  name: string;
  canonical_lat: number; // Canonical WGS-84
  canonical_lng: number; // Canonical WGS-84
  render_lat: number; // Projected for rendering if shifted layer is active
  render_lng: number; // Projected for rendering if shifted layer is active
  visit_state: VisitState;
  tags: string[];
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  addresses?: any[];
  image_urls?: string[];
  pin_color?: string;
  rating?: number | null;
  parent_poi_id?: string | null;
  already_visited?: boolean;
  visit_pending?: boolean;
  want_to_visit_again?: boolean | null;
  visited_dates?: string[];
  description?: string;
  reason_to_visit?: string;
  official_url?: string;
  wiki_url?: string;
  related_websites?: { name: string; url: string }[];
  recommended_duration_hours?: number | null;
  recommended_visit_days?: number | null;
  estimated_visit_time_notes?: string | null;
  no_address?: boolean;
  no_websites?: boolean;
  source_type?: string;
  source_value?: string | null;
  hero_image_url?: string | null;
  street_address?: string;
  state_province?: string;
  admin_level_1?: string;
  admin_level_2?: string;
  postal_code?: string;
  list_ids?: string[];
}
