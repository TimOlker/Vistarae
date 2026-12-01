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
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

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

vi.mock("../../services/listService", () => ({
  fetchUserLists: vi.fn().mockResolvedValue([
    { id: "list-1", title: "Tokyo Favorites" },
    { id: "list-2", title: "Kyoto Highlights" },
  ]),
  createList: vi.fn().mockResolvedValue({ id: "list-3", title: "New List" }),
  deleteList: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../services/bulkService", () => ({
  bulkEditPois: vi.fn().mockResolvedValue({ modified_count: 2 }),
  bulkDeletePois: vi.fn().mockResolvedValue({ deleted_count: 2 }),
  bulkAttachLists: vi.fn().mockResolvedValue({ modified_count: 2 }),
  bulkDetachLists: vi.fn().mockResolvedValue({ modified_count: 2, remaining_in_list_count: 0 }),
}));

import { HomePage } from "../../pages/HomePage";
import { PreferencesProvider } from "../../context/PreferencesContext";
import * as bulkService from "../../services/bulkService";

const TEST_POIS = [
  {
    id: "poi-1",
    name: "Tokyo Tower",
    canonical_lng: 139.7454,
    canonical_lat: 35.6586,
    render_lng: 139.7454,
    render_lat: 35.6586,
    visit_state: "not_visited" as const,
    tags: ["landmark", "viewpoint"],
    city: "Tokyo",
    country: "Japan",
    hero_image_url: "https://example.com/tokyo.jpg",
    list_ids: ["list-1"],
  },
  {
    id: "poi-2",
    name: "Kinkaku-ji",
    canonical_lng: 135.7292,
    canonical_lat: 35.0394,
    render_lng: 135.7292,
    render_lat: 35.0394,
    visit_state: "not_visited" as const,
    tags: ["temple", "historic"],
    city: "Kyoto",
    country: "Japan",
    hero_image_url: "https://example.com/kinkaku.jpg",
    list_ids: ["list-2"],
  },
];

describe("HomePage Bulk Edit & List Filtering (T047 / REQ-BLK-001 to REQ-BLK-005, REQ-LST-010)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("filters POIs when a list condition is applied in QueryBuilder", async () => {
    render(
      <PreferencesProvider>
        <HomePage pois={TEST_POIS} />
      </PreferencesProvider>,
    );

    expect(screen.getByText("Tokyo Tower")).toBeDefined();
    expect(screen.getByText("Kinkaku-ji")).toBeDefined();

    // Open Visual Query Builder
    const toggleBtn = screen.getByTestId("filter-bar-toggle-btn");
    fireEvent.click(toggleBtn);

    // Add a condition
    const addBtn = screen.getByTestId("add-clause-button");
    fireEvent.click(addBtn);

    // Switch dimension to list_id
    const dimensionSelect = screen.getByLabelText("Filter dimension");
    fireEvent.change(dimensionSelect, { target: { value: "list_id" } });

    // Wait for list options to populate in list value select
    await screen.findByText("Tokyo Favorites");

    const listSelect = screen.getByLabelText("Curated list value");
    fireEvent.change(listSelect, { target: { value: "list-1" } });

    // Click Apply Filter
    const applyBtn = screen.getByTestId("apply-filter-btn");
    fireEvent.click(applyBtn);

    await waitFor(() => {
      expect(screen.getByText("Tokyo Tower")).toBeDefined();
      expect(screen.queryByText("Kinkaku-ji")).toBeNull();
    });
  });

  it("executes multi_field bulk edit and updates UI with success notification banner", async () => {
    render(
      <PreferencesProvider>
        <HomePage pois={TEST_POIS} />
      </PreferencesProvider>,
    );

    // Enter multi-select mode
    const multiSelectBtn = screen.getByTestId("multi-select-toggle-btn");
    fireEvent.click(multiSelectBtn);

    // Select all POIs
    const selectAllCheckbox = screen.getByTestId("master-select-all-checkbox");
    fireEvent.click(selectAllCheckbox);

    // Open bulk edit modal
    const bulkEditBtn = screen.getByTestId("bulk-edit-btn");
    fireEvent.click(bulkEditBtn);

    expect(screen.getByTestId("bulk-operations-modal")).toBeDefined();

    // Select multi_field operation
    const opSelect = screen.getByTestId("bulk-operation-type-select");
    fireEvent.change(opSelect, { target: { value: "multi_field" } });

    // Enter city
    const cityInput = screen.getByTestId("bulk-mf-city");
    fireEvent.change(cityInput, { target: { value: "Osaka" } });

    // Submit changes
    const submitBtn = screen.getByTestId("confirm-bulk-action-btn");
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(bulkService.bulkEditPois).toHaveBeenCalledWith(
        ["poi-1", "poi-2"],
        "multi_field",
        expect.objectContaining({
          city: "Osaka",
        }),
      );
      expect(screen.getByTestId("bulk-notification-banner")).toBeDefined();
      expect(
        screen.getByText(/Successfully updated 2 POIs\./i),
      ).toBeDefined();
    });
  });
});
