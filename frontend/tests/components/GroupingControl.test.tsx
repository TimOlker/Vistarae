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

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { MapView } from "../../src/components/map/MapView";
import { SESSION_KEY_EXPLORER_GROUPING } from "../../src/types/map";
import type { POIMapFeature } from "../../src/types/map";

// Mock MapLibre GL
const mockSetData = vi.fn();
const mockSetTiles = vi.fn();
const mockMapEvents: Record<string, ((...args: unknown[]) => void)[]> = {};

const mockSource = {
  setData: mockSetData,
  setTiles: mockSetTiles,
};

let mockExistingSources: Record<string, unknown> = {
  "raster-tiles": mockSource,
};

const mockMapInstance = {
  addControl: vi.fn(),
  resize: vi.fn(),
  addSource: vi.fn().mockImplementation((name: string) => {
    mockExistingSources[name] = mockSource;
  }),
  addLayer: vi.fn(),
  getSource: vi.fn().mockImplementation((name: string) => {
    return mockExistingSources[name];
  }),
  getBounds: vi.fn().mockReturnValue({
    getWest: () => 116.0,
    getSouth: () => 39.0,
    getEast: () => 117.0,
    getNorth: () => 40.0,
  }),
  getZoom: vi.fn().mockReturnValue(10),
  getCanvas: vi.fn().mockReturnValue({ style: {} }),
  on: vi.fn().mockImplementation((event: string, ...rest: unknown[]) => {
    const handler = rest[rest.length - 1] as (...args: unknown[]) => void;
    if (!mockMapEvents[event]) {
      mockMapEvents[event] = [];
    }
    mockMapEvents[event].push(handler);
  }),
  remove: vi.fn(),
  flyTo: vi.fn(),
  easeTo: vi.fn(),
  fitBounds: vi.fn(),
  project: vi.fn().mockReturnValue({ x: 100, y: 150 }),
  getLayer: vi.fn().mockReturnValue(undefined),
  setStyle: vi.fn(),
  isStyleLoaded: vi.fn().mockReturnValue(true),
  getStyle: vi.fn().mockReturnValue({ version: 8, sources: {}, layers: [] }),
  once: vi.fn().mockImplementation((event: string, ...rest: unknown[]) => {
    const handler = rest[rest.length - 1] as (...args: unknown[]) => void;
    if (!mockMapEvents[event]) {
      mockMapEvents[event] = [];
    }
    mockMapEvents[event].push(handler);
  }),
  queryRenderedFeatures: vi.fn().mockReturnValue([]),
};

vi.mock("maplibre-gl", () => {
  return {
    default: {
      Map: vi.fn().mockImplementation(() => mockMapInstance),
      NavigationControl: vi.fn(),
    },
  };
});

function generateMockPOIs(count: number): POIMapFeature[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `poi-${i + 1}`,
    name: `POI Test Location ${i + 1}`,
    canonical_lng: 116.3 + (i % 50) * 0.002,
    canonical_lat: 39.9 + (i % 50) * 0.002,
    render_lng: 116.3 + (i % 50) * 0.002,
    render_lat: 39.9 + (i % 50) * 0.002,
    visit_state: "not_visited" as const,
    tags: ["test"],
  }));
}

describe("Map Grouping Checkbox Control", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    Object.keys(mockMapEvents).forEach((key) => delete mockMapEvents[key]);
    mockExistingSources = { "raster-tiles": mockSource };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders grouping checkbox in map overlay, enabled by default when POIs <= 200", () => {
    const pois = generateMockPOIs(50);
    render(<MapView pois={pois} totalPoiCount={50} />);

    act(() => {
      mockMapEvents["load"]?.forEach((cb) => cb());
    });

    const checkbox = screen.getByRole("checkbox", {
      name: /grouping/i,
    }) as HTMLInputElement;

    expect(checkbox).toBeInTheDocument();
    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(false);
  });

  it("allows user to disable grouping when POIs <= 200, rendering individual points without clusters", () => {
    const pois = generateMockPOIs(10);
    render(<MapView pois={pois} totalPoiCount={10} />);

    act(() => {
      mockMapEvents["load"]?.forEach((cb) => cb());
    });

    const checkbox = screen.getByRole("checkbox", {
      name: /grouping/i,
    }) as HTMLInputElement;

    expect(checkbox.checked).toBe(true);

    // Uncheck grouping
    act(() => {
      fireEvent.click(checkbox);
    });

    expect(checkbox.checked).toBe(false);
    expect(sessionStorage.getItem(SESSION_KEY_EXPLORER_GROUPING)).toBe("false");
    expect(localStorage.getItem(SESSION_KEY_EXPLORER_GROUPING)).toBe("false");

    // Check last setData call received unclustered GeoJSON features
    const lastGeoJSON =
      mockSetData.mock.calls[mockSetData.mock.calls.length - 1][0];
    expect(lastGeoJSON.type).toBe("FeatureCollection");
    expect(lastGeoJSON.features).toHaveLength(10);
    // None should be a cluster feature
    const hasCluster = lastGeoJSON.features.some(
      (f: any) => f.properties?.cluster,
    );
    expect(hasCluster).toBe(false);
  });

  it("forces grouping to be checked and disabled when POIs >= 201", () => {
    const pois = generateMockPOIs(205);
    render(<MapView pois={pois} totalPoiCount={205} />);

    act(() => {
      mockMapEvents["load"]?.forEach((cb) => cb());
    });

    const checkbox = screen.getByRole("checkbox", {
      name: /grouping/i,
    }) as HTMLInputElement;

    expect(checkbox).toBeInTheDocument();
    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(true);
  });

  it("re-enables checkbox and restores user preference when POIs drop to <= 200", () => {
    // User had previously saved grouping as false
    sessionStorage.setItem(SESSION_KEY_EXPLORER_GROUPING, "false");
    localStorage.setItem(SESSION_KEY_EXPLORER_GROUPING, "false");

    // 1. Initially with 250 POIs (>= 201): forced enabled & disabled
    const { rerender } = render(
      <MapView
        pois={generateMockPOIs(250)}
        totalPoiCount={250}
        isGroupingEnabled={true}
        isGroupingLocked={true}
      />,
    );

    act(() => {
      mockMapEvents["load"]?.forEach((cb) => cb());
    });

    let checkbox = screen.getByRole("checkbox", {
      name: /grouping/i,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(true);

    // 2. Filter down to 50 POIs (<= 200): checkbox is re-enabled and returns to false
    rerender(
      <MapView
        pois={generateMockPOIs(50)}
        totalPoiCount={50}
        isGroupingEnabled={false}
        isGroupingLocked={false}
      />,
    );

    checkbox = screen.getByRole("checkbox", {
      name: /grouping/i,
    }) as HTMLInputElement;
    expect(checkbox.disabled).toBe(false);
    expect(checkbox.checked).toBe(false);
  });

  it("restores grouping value from session data across component mounts", () => {
    sessionStorage.setItem(SESSION_KEY_EXPLORER_GROUPING, "false");

    render(<MapView pois={generateMockPOIs(30)} totalPoiCount={30} />);

    act(() => {
      mockMapEvents["load"]?.forEach((cb) => cb());
    });

    const checkbox = screen.getByRole("checkbox", {
      name: /grouping/i,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(checkbox.disabled).toBe(false);
  });

  it("enables grouping checkbox when total dataset is > 200 but viewport displays <= 200 POIs (e.g. 28)", () => {
    // 28 POIs inside Beijing viewport [116.0, 39.0] to [117.0, 40.0]
    const insideViewport = Array.from({ length: 28 }, (_, i) => ({
      id: `poi-inside-${i + 1}`,
      name: `Inside Viewport ${i + 1}`,
      canonical_lng: 116.3 + (i % 20) * 0.01,
      canonical_lat: 39.9 + (i % 20) * 0.01,
      render_lng: 116.3 + (i % 20) * 0.01,
      render_lat: 39.9 + (i % 20) * 0.01,
      visit_state: "not_visited" as const,
      tags: ["test"],
    }));

    // 500 POIs outside the current viewport (e.g. in Europe/America)
    const outsideViewport = Array.from({ length: 500 }, (_, i) => ({
      id: `poi-outside-${i + 1}`,
      name: `Outside Viewport ${i + 1}`,
      canonical_lng: -74.0 + (i % 50) * 0.01,
      canonical_lat: 40.7 + (i % 50) * 0.01,
      render_lng: -74.0 + (i % 50) * 0.01,
      render_lat: 40.7 + (i % 50) * 0.01,
      visit_state: "not_visited" as const,
      tags: ["test"],
    }));

    const allPois = [...insideViewport, ...outsideViewport];

    render(<MapView pois={allPois} totalPoiCount={allPois.length} />);

    act(() => {
      mockMapEvents["load"]?.forEach((cb) => cb());
    });

    const checkbox = screen.getByRole("checkbox", {
      name: /grouping/i,
    }) as HTMLInputElement;

    // Because only 28 POIs are displayed in the viewport, checkbox must be ENABLED
    expect(checkbox.disabled).toBe(false);
    expect(checkbox.checked).toBe(true);

    // User can toggle it
    act(() => {
      fireEvent.click(checkbox);
    });
    expect(checkbox.checked).toBe(false);

    // Simulate subsequent map motion (moveend) after unchecking grouping
    act(() => {
      mockMapEvents["movestart"]?.forEach((cb) => cb());
      mockMapEvents["moveend"]?.forEach((cb) => cb());
      vi.advanceTimersByTime(300);
    });

    // Verify points remain strictly unclustered (no features with cluster property)
    const latestGeoJSON =
      mockSetData.mock.calls[mockSetData.mock.calls.length - 1][0];
    expect(latestGeoJSON.type).toBe("FeatureCollection");
    const hasCluster = latestGeoJSON.features.some(
      (f: any) => f.properties?.cluster,
    );
    expect(hasCluster).toBe(false);
  });
});
