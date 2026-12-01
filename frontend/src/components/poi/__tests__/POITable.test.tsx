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

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { POITable } from "../POITable";
import type { POIMapFeature } from "../../../types/map";

describe("POITable Search & Column Toggle (T-029 / REQ-CTX-025, REQ-CTX-037)", () => {
  const pois: POIMapFeature[] = [
    {
      id: "poi-1",
      name: "Cascade Falls",
      canonical_lat: 44.1,
      canonical_lng: -71.5,
      render_lat: 44.1,
      render_lng: -71.5,
      visit_state: "not_visited",
      rating: 4,
      city: "Lincoln",
      state: "New Hampshire",
      country: "United States",
      tags: ["waterfall", "hiking"],
      description: "Cascading glacial brook tumbling over granite ledges.",
      reason_to_visit: "Hidden swimming hole with pristine mountain water.",
      addresses: [],
    },
    {
      id: "poi-2",
      name: "Old Pine Tavern",
      canonical_lat: 42.3,
      canonical_lng: -71.0,
      render_lat: 42.3,
      render_lng: -71.0,
      visit_state: "visited_return",
      rating: 5,
      city: "Boston",
      state: "Massachusetts",
      country: "United States",
      tags: ["historic", "dining"],
      description: "Colonial-era public house serving local ale and cider.",
      reason_to_visit: "Live traditional folk music and clam chowder served in sourdough.",
      addresses: [],
    },
  ];

  it("filters table results when search term matches exclusively in description", () => {
    render(
      <POITable
        pois={pois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
      />
    );

    expect(screen.getByText("Cascade Falls")).toBeDefined();
    expect(screen.getByText("Old Pine Tavern")).toBeDefined();

    const searchInput = screen.getByTestId("poi-table-search-input");
    // "glacial" is only in Cascade Falls description
    fireEvent.change(searchInput, { target: { value: "glacial" } });

    expect(screen.getByText("Cascade Falls")).toBeDefined();
    expect(screen.queryByText("Old Pine Tavern")).toBeNull();
  });

  it("filters table results when search term matches exclusively in reason_to_visit", () => {
    render(
      <POITable
        pois={pois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
      />
    );

    const searchInput = screen.getByTestId("poi-table-search-input");
    // "clam chowder" is only in Old Pine Tavern reason_to_visit
    fireEvent.change(searchInput, { target: { value: "clam chowder" } });

    expect(screen.getByText("Old Pine Tavern")).toBeDefined();
    expect(screen.queryByText("Cascade Falls")).toBeNull();
  });

  it("does not render obsolete checkbox toggles in header", () => {
    render(
      <POITable
        pois={pois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("toggle-desc-column")).toBeNull();
    expect(screen.queryByTestId("toggle-reason-column")).toBeNull();
  });

  it("renders Reason to Visit and Description columns when configured in tableConfig", () => {
    render(
      <POITable
        pois={pois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
        tableConfig={{
          visible_columns: ["name", "description", "reason_to_visit"],
          column_order: ["name", "description", "reason_to_visit"],
          sort: { column: "name", direction: "asc" },
        }}
      />,
    );

    expect(
      screen.getByRole("columnheader", { name: "Reason to Visit" }),
    ).toBeDefined();
    expect(
      screen.getByRole("columnheader", { name: "Description" }),
    ).toBeDefined();

    const reasonCell = screen.getByTestId("poi-reason-cell-poi-1");
    expect(reasonCell).toBeDefined();
    expect(reasonCell.getAttribute("title")).toBe(
      "Hidden swimming hole with pristine mountain water.",
    );
    expect(reasonCell.textContent).toBe(
      "Hidden swimming hole with pristine mountain water.",
    );

    const descCell = screen.getByTestId("poi-desc-cell-poi-1");
    expect(descCell).toBeDefined();
    expect(descCell.textContent).toBe(
      "Cascading glacial brook tumbling over granite ledges.",
    );
  });

  it("renders duration hours, itinerary days, visit pending, and first visited date", () => {
    const richPois: POIMapFeature[] = [
      {
        ...pois[0],
        recommended_duration_hours: 3.5,
        recommended_visit_days: 1,
        visit_pending: true,
        visited_dates: ["2023-08-15", "2024-06-20"],
      },
    ];

    render(
      <POITable
        pois={richPois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
        tableConfig={{
          visible_columns: [
            "name",
            "recommended_duration_hours",
            "recommended_visit_days",
            "visit_pending",
            "visited_date",
          ],
          column_order: [
            "name",
            "recommended_duration_hours",
            "recommended_visit_days",
            "visit_pending",
            "visited_date",
          ],
          sort: { column: "name", direction: "asc" },
        }}
      />,
    );

    expect(
      screen.getByRole("columnheader", { name: "Duration (Hours)" }),
    ).toBeDefined();
    expect(
      screen.getByRole("columnheader", { name: "Itinerary Days" }),
    ).toBeDefined();
    expect(
      screen.getByRole("columnheader", { name: "Visit Pending" }),
    ).toBeDefined();
    expect(
      screen.getByRole("columnheader", { name: "Visited Date" }),
    ).toBeDefined();

    expect(screen.getByTestId("poi-duration-cell-poi-1").textContent).toBe(
      "3.5 hrs",
    );
    expect(screen.getByTestId("poi-days-cell-poi-1").textContent).toBe("1 days");
    expect(
      screen.getByTestId("poi-visit-pending-cell-poi-1").textContent,
    ).toBe("Pending");
    // Verifies that for multiple visited dates, the first entry is selected/rendered
    expect(screen.getByTestId("poi-visited-date-cell-poi-1").textContent).toBe(
      "2023-08-15",
    );
  });

  it("sorts rows by first visited date when visited_date sort is active", () => {
    const datedPois: POIMapFeature[] = [
      {
        ...pois[0],
        id: "poi-newer",
        name: "Newer Visit",
        visited_dates: ["2024-05-01", "2024-01-01"],
      },
      {
        ...pois[1],
        id: "poi-older",
        name: "Older Visit",
        visited_dates: ["2022-09-10"],
      },
    ];

    const { rerender } = render(
      <POITable
        pois={datedPois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
        tableConfig={{
          visible_columns: ["name", "visited_date"],
          column_order: ["name", "visited_date"],
          sort: { column: "visited_date", direction: "asc" },
        }}
      />,
    );

    const rows = screen.getAllByRole("row");
    // Row 0 is header. Row 1 should be Older Visit (2022), Row 2 should be Newer Visit (2024)
    expect(rows[1].textContent).toContain("Older Visit");
    expect(rows[2].textContent).toContain("Newer Visit");

    // Descending sort
    rerender(
      <POITable
        pois={datedPois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
        tableConfig={{
          visible_columns: ["name", "visited_date"],
          column_order: ["name", "visited_date"],
          sort: { column: "visited_date", direction: "desc" },
        }}
      />,
    );

    const descRows = screen.getAllByRole("row");
    expect(descRows[1].textContent).toContain("Newer Visit");
    expect(descRows[2].textContent).toContain("Older Visit");
  });
});

describe("POITable Export & Selective Ingest (T-010 / REQ-EXP-003, REQ-EXP-004)", () => {
  const samplePois = [
    {
      id: "poi-1",
      name: "Cascade Falls",
      canonical_lat: 44.1,
      canonical_lng: -71.5,
      render_lat: 44.1,
      render_lng: -71.5,
      visit_state: "not_visited" as const,
      rating: 4,
      city: "Lincoln",
      state: "New Hampshire",
      country: "United States",
      tags: ["waterfall"],
      addresses: [],
    },
    {
      id: "poi-2",
      name: "Old Pine Tavern",
      canonical_lat: 42.3,
      canonical_lng: -71.0,
      render_lat: 42.3,
      render_lng: -71.0,
      visit_state: "visited_return" as const,
      rating: 5,
      city: "Boston",
      state: "Massachusetts",
      country: "United States",
      tags: ["historic"],
      addresses: [],
    },
  ];

  it("aborts export and displays warning toast when 0 rows are selected", async () => {
    const mockShowToast = vi.fn();
    const mockToastContext = {
      toasts: [],
      showToast: mockShowToast,
      dismissToast: vi.fn(),
      clearAll: vi.fn(),
    };

    const { ToastContext } = await import("../../../context/ToastContext");

    render(
      <ToastContext.Provider value={mockToastContext}>
        <POITable
          pois={samplePois}
          isViewportFilterActive={false}
          onToggleViewportFilter={vi.fn()}
          onSelectPOI={vi.fn()}
          multiSelectMode={true}
          selectedPoiIds={[]}
        />
      </ToastContext.Provider>
    );

    const exportBtn = screen.getByTestId("export-selected-btn");
    fireEvent.click(exportBtn);

    expect(mockShowToast).toHaveBeenCalledWith(
      "No records selected. Please select at least one record to export.",
      "warning"
    );
  });

  it("triggers exportExplorerPOIs when rows are selected", async () => {
    const exportApi = await import("../../../services/exportApi");
    const exportSpy = vi.spyOn(exportApi, "exportExplorerPOIs").mockResolvedValue(undefined);

    const mockShowToast = vi.fn();
    const mockToastContext = {
      toasts: [],
      showToast: mockShowToast,
      dismissToast: vi.fn(),
      clearAll: vi.fn(),
    };

    const { ToastContext } = await import("../../../context/ToastContext");

    render(
      <ToastContext.Provider value={mockToastContext}>
        <POITable
          pois={samplePois}
          isViewportFilterActive={false}
          onToggleViewportFilter={vi.fn()}
          onSelectPOI={vi.fn()}
          multiSelectMode={true}
          selectedPoiIds={["poi-1"]}
        />
      </ToastContext.Provider>
    );

    const formatSelect = screen.getByTestId("export-format-select");
    fireEvent.change(formatSelect, { target: { value: "json" } });

    const exportBtn = screen.getByTestId("export-selected-btn");
    fireEvent.click(exportBtn);

    expect(exportSpy).toHaveBeenCalledWith(["poi-1"], "json");
  });

  it("renders Date Added column header and formatted timestamp cell", () => {
    const poisWithDate: POIMapFeature[] = [
      {
        ...samplePois[0],
        created_at: "2026-10-31T14:30:00Z",
      } as any,
    ];

    render(
      <POITable
        pois={poisWithDate}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
      />
    );

    expect(screen.getByText("Date Added")).toBeInTheDocument();
    expect(screen.getByTestId("poi-created-at-cell-poi-1")).toBeInTheDocument();
  });

  it("renders visual defect badge next to POI name when key fields are missing (T038 / REQ-AUD-002, REQ-AUD-003)", () => {
    const incompletePois: POIMapFeature[] = [
      {
        id: "poi-incomplete",
        name: "Incomplete POI",
        canonical_lat: 44.1,
        canonical_lng: -71.5,
        render_lat: 44.1,
        render_lng: -71.5,
        hero_image_url: "https://example.com/pic.jpg",
        visit_state: "not_visited",
        rating: 4,
        city: "",
        state: "",
        country: "United States",
        street_address: "",
        addresses: [],
        no_address: false,
        no_websites: false,
        tags: [],
      },
    ];

    render(
      <POITable
        pois={incompletePois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
      />
    );

    const badge = screen.getByTestId("poi-defect-badge-poi-incomplete");
    expect(badge).toBeInTheDocument();
    expect(badge.textContent).toContain("Missing: Address, Websites");
  });

  it("single click triggers onSelectPOI after 250ms, double click triggers onEditPOI (T034, T035 / REQ-UI-002, REQ-UI-003)", async () => {
    const onSelectMock = vi.fn();
    const onEditMock = vi.fn();

    render(
      <POITable
        pois={samplePois}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={onSelectMock}
        onEditPOI={onEditMock}
      />
    );

    const row = screen.getByTestId("poi-row-poi-1");

    // Single click: waits for 250ms disambiguation
    fireEvent.click(row);
    await waitFor(() => {
      expect(onSelectMock).toHaveBeenCalledWith(samplePois[0]);
    });
    expect(onEditMock).not.toHaveBeenCalled();

    // Double click
    fireEvent.doubleClick(row);
    expect(onEditMock).toHaveBeenCalledWith(samplePois[0]);
  });

  it("renders address columns street_address, postal_code, admin_levels (T032 / REQ-GEO-001, REQ-GEO-002)", () => {
    const addressPoi: POIMapFeature = {
      ...samplePois[0],
      street_address: "742 Evergreen Terrace",
      city: "Springfield",
      state_province: "Oregon",
      admin_level_1: "Oregon",
      admin_level_2: "Lane County",
      country: "United States",
      postal_code: "97477",
    } as any;

    const tableConfig: any = {
      visible_columns: [
        "name",
        "street_address",
        "city",
        "state_province",
        "admin_level_1",
        "admin_level_2",
        "country",
        "postal_code",
      ],
      column_order: [
        "name",
        "street_address",
        "city",
        "state_province",
        "admin_level_1",
        "admin_level_2",
        "country",
        "postal_code",
      ],
      sort: { column: "name", direction: "asc" },
    };

    render(
      <POITable
        pois={[addressPoi]}
        tableConfig={tableConfig}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={vi.fn()}
      />
    );

    expect(screen.getByText("Street Address")).toBeInTheDocument();
    expect(screen.getByText("Admin Level 1")).toBeInTheDocument();
    expect(screen.getByText("Admin Level 2")).toBeInTheDocument();
    expect(screen.getByText("Postal Code")).toBeInTheDocument();
    expect(screen.getByTestId(`poi-street-address-cell-${addressPoi.id}`).textContent).toBe("742 Evergreen Terrace");
    expect(screen.getByTestId(`poi-admin-level-2-cell-${addressPoi.id}`).textContent).toBe("Lane County");
    expect(screen.getByTestId(`poi-postal-code-cell-${addressPoi.id}`).textContent).toBe("97477");
  });

  it("checkbox click stops propagation and does not trigger onSelectPOI (T035)", () => {
    const onSelectMock = vi.fn();
    const onToggleMock = vi.fn();

    render(
      <POITable
        pois={samplePois}
        multiSelectMode={true}
        onToggleSelectPoi={onToggleMock}
        isViewportFilterActive={false}
        onToggleViewportFilter={vi.fn()}
        onSelectPOI={onSelectMock}
      />
    );

    const checkbox = screen.getByTestId("poi-checkbox-poi-1");
    fireEvent.click(checkbox);

    expect(onToggleMock).toHaveBeenCalledWith("poi-1");
    expect(onSelectMock).not.toHaveBeenCalled();
  });
});

