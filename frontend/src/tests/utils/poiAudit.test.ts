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

import { describe, it, expect } from "vitest";
import { getPOIMissingFields, isPOIAuditComplete } from "../../utils/poiAudit";

describe("poiAudit (T038 / REQ-AUD-002, REQ-AUD-003)", () => {
  it("classifies complete POI with all attributes present as complete", () => {
    const poi = {
      hero_image_url: "https://example.com/photo.jpg",
      lat: 47.6062,
      lon: -122.3321,
      street_address: "1st Ave",
      official_url: "https://example.com",
    };

    expect(getPOIMissingFields(poi)).toEqual([]);
    expect(isPOIAuditComplete(poi)).toBe(true);
  });

  it("flags missing photo and coordinates", () => {
    const poi = {
      hero_image_url: "",
      lat: 0,
      lon: 0,
      street_address: "1st Ave",
      official_url: "https://example.com",
    };

    expect(getPOIMissingFields(poi)).toEqual(["Photo", "Location"]);
    expect(isPOIAuditComplete(poi)).toBe(false);
  });

  it("flags missing address when unexempted and empty", () => {
    const poi = {
      hero_image_url: "https://example.com/photo.jpg",
      lat: 47.6062,
      lon: -122.3321,
      street_address: "",
      addresses: [],
      no_address: false,
      official_url: "https://example.com",
    };

    expect(getPOIMissingFields(poi)).toEqual(["Address"]);
    expect(isPOIAuditComplete(poi)).toBe(false);
  });

  it("accepts address exemption via no_address=true", () => {
    const poi = {
      hero_image_url: "https://example.com/photo.jpg",
      lat: 47.6062,
      lon: -122.3321,
      street_address: "",
      addresses: [],
      no_address: true,
      official_url: "https://example.com",
    };

    expect(getPOIMissingFields(poi)).toEqual([]);
    expect(isPOIAuditComplete(poi)).toBe(true);
  });

  it("accepts address exemption via addresses[0].skip_address=true", () => {
    const poi = {
      hero_image_url: "https://example.com/photo.jpg",
      lat: 47.6062,
      lon: -122.3321,
      addresses: [{ street: "", skip_address: true }],
      no_address: false,
      official_url: "https://example.com",
    };

    expect(getPOIMissingFields(poi)).toEqual([]);
    expect(isPOIAuditComplete(poi)).toBe(true);
  });

  it("flags missing websites when unexempted and empty", () => {
    const poi = {
      hero_image_url: "https://example.com/photo.jpg",
      lat: 47.6062,
      lon: -122.3321,
      street_address: "1st Ave",
      official_url: "",
      related_websites: [],
      no_websites: false,
    };

    expect(getPOIMissingFields(poi)).toEqual(["Websites"]);
    expect(isPOIAuditComplete(poi)).toBe(false);
  });

  it("accepts websites exemption via no_websites=true", () => {
    const poi = {
      hero_image_url: "https://example.com/photo.jpg",
      lat: 47.6062,
      lon: -122.3321,
      street_address: "1st Ave",
      official_url: "",
      related_websites: [],
      no_websites: true,
    };

    expect(getPOIMissingFields(poi)).toEqual([]);
    expect(isPOIAuditComplete(poi)).toBe(true);
  });
});
