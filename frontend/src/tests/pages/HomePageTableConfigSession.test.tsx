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

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("maplibre-gl", () => ({
  default: {
    Map: vi.fn().mockImplementation(() => ({
      addControl: vi.fn(),
      addSource: vi.fn(),
      addLayer: vi.fn(),
      getSource: vi.fn(),
      getBounds: vi.fn().mockReturnValue({
        getWest: () => 0,
        getSouth: () => 0,
        getEast: () => 0,
        getNorth: () => 0,
      }),
      getZoom: vi.fn().mockReturnValue(10),
      getCanvas: vi.fn().mockReturnValue({ style: {} }),
      on: vi.fn(),
      remove: vi.fn(),
      resize: vi.fn(),
      flyTo: vi.fn(),
      easeTo: vi.fn(),
      getLayer: vi.fn(),
      setStyle: vi.fn(),
      isStyleLoaded: vi.fn().mockReturnValue(true),
      queryRenderedFeatures: vi.fn().mockReturnValue([]),
    })),
    NavigationControl: vi.fn(),
  },
}));

vi.mock("../../context/PreferencesContext", () => ({
  usePreferences: () => ({
    poi: {
      default_map_layer: "osm",
      map_language: "local",
    },
  }),
  PreferencesProvider: ({ children }: any) => <>{children}</>,
}));

vi.mock("../../components/map/MapView", () => ({
  MapView: () => <div data-testid="mock-map-view" />,
}));

import {
  HomePage,
  INITIAL_DEMO_POIS,
  SESSION_KEY_EXPLORER_TABLE_CONFIG,
  DEFAULT_TABLE_CONFIG,
} from "../../pages/HomePage";
import { PreferencesProvider } from "../../context/PreferencesContext";

describe("Explorer Page Table Columns Session Storage Persistence", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("initializes tableConfig to default and writes it to session & local storage on mount", () => {
    render(
      <PreferencesProvider>
        <HomePage pois={INITIAL_DEMO_POIS} />
      </PreferencesProvider>,
    );

    const savedSession = sessionStorage.getItem(SESSION_KEY_EXPLORER_TABLE_CONFIG);
    const savedLocal = localStorage.getItem(SESSION_KEY_EXPLORER_TABLE_CONFIG);

    expect(savedSession).not.toBeNull();
    expect(savedLocal).not.toBeNull();

    const parsed = JSON.parse(savedSession!);
    expect(parsed.visible_columns).toEqual(DEFAULT_TABLE_CONFIG.visible_columns);
  });

  it("restores customized columns from storage across sessions", () => {
    const customConfig = {
      visible_columns: ["name", "city", "admin_level_2", "country"],
      column_order: ["name", "city", "admin_level_2", "country"],
      sort: { column: "city", direction: "desc" },
    };
    localStorage.setItem(
      SESSION_KEY_EXPLORER_TABLE_CONFIG,
      JSON.stringify(customConfig),
    );

    render(
      <PreferencesProvider>
        <HomePage pois={INITIAL_DEMO_POIS} />
      </PreferencesProvider>,
    );

    // Verify session storage was updated/preserved
    const savedSession = sessionStorage.getItem(SESSION_KEY_EXPLORER_TABLE_CONFIG);
    expect(savedSession).not.toBeNull();
    const parsed = JSON.parse(savedSession!);
    expect(parsed.visible_columns).toEqual([
      "name",
      "city",
      "admin_level_2",
      "country",
    ]);

    // Check table headers rendered in POITable
    expect(screen.getByText("City / Town")).toBeInTheDocument();
    expect(screen.getByText("Admin Level 2")).toBeInTheDocument();
    expect(screen.getByText("Country")).toBeInTheDocument();
  });

  it("saves updated table config when customized via modal", () => {
    render(
      <PreferencesProvider>
        <HomePage pois={INITIAL_DEMO_POIS} />
      </PreferencesProvider>,
    );

    // Open Columns modal
    const columnsBtn = screen.getByRole("button", { name: /columns/i });
    fireEvent.click(columnsBtn);

    // Toggle Admin Level 2
    const admin2Checkbox = screen.getByLabelText("Admin Level 2 (County / District)");
    fireEvent.click(admin2Checkbox);

    // Apply
    const applyBtn = screen.getByTestId("apply-column-config-btn");
    fireEvent.click(applyBtn);

    // Verify both sessionStorage and localStorage captured the change
    const savedSession = sessionStorage.getItem(SESSION_KEY_EXPLORER_TABLE_CONFIG);
    const savedLocal = localStorage.getItem(SESSION_KEY_EXPLORER_TABLE_CONFIG);

    expect(savedSession).not.toBeNull();
    expect(savedLocal).not.toBeNull();

    const parsed = JSON.parse(savedSession!);
    expect(parsed.visible_columns).toContain("admin_level_2");
  });
});
