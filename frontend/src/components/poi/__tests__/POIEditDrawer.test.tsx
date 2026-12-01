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
import { POIEditDrawer } from "../POIEditDrawer";
import type { POIMapFeature } from "../../../types/map";

if (typeof window !== "undefined" && !window.URL.createObjectURL) {
  window.URL.createObjectURL = vi.fn().mockReturnValue("blob:mock");
}

vi.mock("maplibre-gl", () => ({
  default: {
    Map: vi.fn().mockImplementation(() => ({
      on: vi.fn(),
      remove: vi.fn(),
      addControl: vi.fn(),
    })),
    NavigationControl: vi.fn(),
    Marker: vi.fn().mockImplementation(() => ({
      setLngLat: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
      remove: vi.fn(),
    })),
    setWorkerUrl: vi.fn(),
  },
}));

// Mock apiFetch
vi.mock("../../../services/api", () => ({
  apiFetch: vi.fn(),
  ApiError: class extends Error {
    problem: any;
    constructor(problem: any) {
      super(problem.detail || "API Error");
      this.problem = problem;
    }
  },
}));

vi.mock("../../../services/geocodeService", () => ({
  reverseGeocode: vi.fn().mockResolvedValue({
    street: "100 Moose Wilson Rd",
    city: "Moose",
    state_province: "Wyoming",
    admin_level_1: "Wyoming",
    admin_level_2: "Teton County",
    locality: "Moose",
    country: "United States",
    country_code: "US",
    postal_code: "83012",
  }),
}));

import { apiFetch } from "../../../services/api";

describe("POIEditDrawer (T-028 / REQ-CTX-035, SC-005)", () => {
  const samplePoi: POIMapFeature = {
    id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    name: "Glacier Overlook",
    canonical_lat: 48.5,
    canonical_lng: -113.8,
    render_lat: 48.5,
    render_lng: -113.8,
    visit_state: "not_visited",
    rating: 4,
    city: "West Glacier",
    state: "Montana",
    country: "United States",
    tags: ["national park", "scenic"],
    description: "Expansive viewpoint overlooking alpine ice fields.",
    reason_to_visit: "Unmatched sunrise vantage point with panoramic views of the continental divide.",
    hero_image_url: "https://example.com/glacier.jpg",
    image_urls: ["https://example.com/glacier.jpg"],
    addresses: [],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (apiFetch as any).mockImplementation((url: string) => {
      if (typeof url === "string" && url.includes("/api/lists")) {
        return Promise.resolve([]);
      }
      return Promise.resolve({
        ...samplePoi,
        lat: 48.5,
        lon: -113.8,
      });
    });
  });

  it("renders Reason to Visit textarea positioned directly below Description with correct initial values", async () => {
    render(
      <POIEditDrawer
        poi={samplePoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const descTextarea = (await screen.findByPlaceholderText(
      /Detailed visitor notes, highlights/i
    )) as HTMLTextAreaElement;
    const reasonTextarea = (await screen.findByPlaceholderText(
      /Why a tourist would be interested in visiting/i
    )) as HTMLTextAreaElement;

    expect(descTextarea).toBeDefined();
    expect(reasonTextarea).toBeDefined();

    // Verify DOM ordering: reasonTextarea must appear after descTextarea
    const position = descTextarea.compareDocumentPosition(reasonTextarea);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Verify initial values
    expect(descTextarea.value).toBe("Expansive viewpoint overlooking alpine ice fields.");
    expect(reasonTextarea.value).toBe(
      "Unmatched sunrise vantage point with panoramic views of the continental divide."
    );
  });

  it("submits updated reason_to_visit on save", async () => {
    const onSaveMock = vi.fn();
    (apiFetch as any).mockImplementation((url: string, opts?: any) => {
      if (url.includes("check-duplicate")) {
        return Promise.resolve({ is_duplicate: false });
      }
      if (opts?.method === "PATCH") {
        return Promise.resolve({
          ...samplePoi,
          lat: 48.5,
          lon: -113.8,
          reason_to_visit: "Updated: Golden hour glow on peak summits.",
        });
      }
      return Promise.resolve({
        ...samplePoi,
        lat: 48.5,
        lon: -113.8,
      });
    });

    render(
      <POIEditDrawer
        poi={samplePoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={onSaveMock}
      />
    );

    const reasonTextarea = await screen.findByPlaceholderText(
      /Why a tourist would be interested in visiting/i
    );

    // Update reason to visit text
    fireEvent.change(reasonTextarea, {
      target: { value: "Updated: Golden hour glow on peak summits." },
    });

    const saveButton = screen.getByRole("button", { name: /save changes/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith(
        `/api/pois/${samplePoi.id}`,
        expect.objectContaining({
          method: "PATCH",
          body: expect.stringContaining(
            '"reason_to_visit":"Updated: Golden hour glow on peak summits."'
          ),
        })
      );
      expect(onSaveMock).toHaveBeenCalledWith(
        expect.objectContaining({
          reason_to_visit: "Updated: Golden hour glow on peak summits.",
        })
      );
    });
  });

  it("renders tag selection pills instead of text input and toggles tags on click", async () => {
    const onSaveMock = vi.fn();
    const mockUserTags = [
      { id: "1", slug: "hiking", name: "Hiking", aliases: [], poi_count: 2 },
      { id: "2", slug: "national park", name: "National park", aliases: [], poi_count: 5 },
      { id: "3", slug: "scenic", name: "Scenic", aliases: [], poi_count: 8 },
    ];

    (apiFetch as any).mockImplementation((url: string, opts?: any) => {
      if (url.includes("/api/pois/tags")) {
        return Promise.resolve(mockUserTags);
      }
      if (url.includes("check-duplicate")) {
        return Promise.resolve({ is_duplicate: false });
      }
      if (opts?.method === "PATCH") {
        const body = JSON.parse(opts.body);
        return Promise.resolve({
          ...samplePoi,
          ...body,
          lat: 48.5,
          lon: -113.8,
        });
      }
      return Promise.resolve({
        ...samplePoi,
        lat: 48.5,
        lon: -113.8,
      });
    });

    render(
      <POIEditDrawer
        poi={samplePoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={onSaveMock}
      />
    );

    // Verify text input for tags is NOT present
    expect(screen.queryByPlaceholderText(/scenic, hiking, photography/i)).toBeNull();

    // Verify tag pills container is rendered
    const tagsContainer = await screen.findByTestId("vistarae-tags-container");
    expect(tagsContainer).toBeDefined();

    // samplePoi.tags are ["national park", "scenic"]
    const scenicPill = await screen.findByTestId("tag-pill-scenic");
    const hikingPill = await screen.findByTestId("tag-pill-hiking");

    expect(scenicPill.textContent).toContain("✓ Scenic");
    expect(scenicPill.classList.contains("active")).toBe(true);

    expect(hikingPill.textContent).toBe("Hiking");
    expect(hikingPill.classList.contains("active")).toBe(false);

    // Click hiking pill to add it
    fireEvent.click(hikingPill);
    expect(hikingPill.textContent).toContain("✓ Hiking");

    // Click scenic pill to remove it
    fireEvent.click(scenicPill);
    expect(scenicPill.textContent).toBe("Scenic");

    // Save and verify tags in payload
    const saveButton = screen.getByRole("button", { name: /save changes/i });
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(apiFetch).toHaveBeenCalledWith(
        `/api/pois/${samplePoi.id}`,
        expect.objectContaining({
          method: "PATCH",
          body: expect.stringContaining('"tags":["national park","hiking"]'),
        })
      );
      expect(onSaveMock).toHaveBeenCalledWith(
        expect.objectContaining({
          tags: ["national park", "hiking"],
        })
      );
    });
  });

  it("renders Delete POI, Cancel, and Save Changes buttons in a pinned footer outside the scrollable body", async () => {
    const onDeleteMock = vi.fn();
    const onCloseMock = vi.fn();

    render(
      <POIEditDrawer
        poi={samplePoi}
        isOpen={true}
        onClose={onCloseMock}
        onSave={vi.fn()}
        onDelete={onDeleteMock}
      />
    );

    const deleteBtn = await screen.findByRole("button", { name: /delete poi/i });
    const cancelBtn = screen.getByRole("button", { name: /^cancel$/i });
    const saveBtn = screen.getByRole("button", { name: /save changes/i });

    expect(deleteBtn).toBeInTheDocument();
    expect(cancelBtn).toBeInTheDocument();
    expect(saveBtn).toBeInTheDocument();

    // The outer drawer content has overflow: hidden
    const drawerContent = deleteBtn.closest(".poi-drawer-content") as HTMLElement;
    expect(drawerContent).toBeInTheDocument();
    expect(drawerContent.style.overflow).toBe("hidden");

    // The buttons live inside a footer container outside the scrollable form body
    const footerBar = deleteBtn.parentElement as HTMLElement;
    expect(footerBar.style.overflowY).not.toBe("auto");

    // Verify clicking Cancel fires onClose
    fireEvent.click(cancelBtn);
    expect(onCloseMock).toHaveBeenCalled();
  });

  it("does not close the panel when clicking outside on the overlay", async () => {
    const onCloseMock = vi.fn();

    render(
      <POIEditDrawer
        poi={samplePoi}
        isOpen={true}
        onClose={onCloseMock}
        onSave={vi.fn()}
      />
    );

    const overlay = await screen.findByTestId("poi-drawer-overlay");
    fireEvent.click(overlay);

    expect(onCloseMock).not.toHaveBeenCalled();
  });

  it("renders Hero Photo card with thumbnail preview and editable URL input directly below POI Name (T041 / REQ-UI-001)", async () => {
    render(
      <POIEditDrawer
        poi={samplePoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const nameInput = (await screen.findByDisplayValue("Glacier Overlook")) as HTMLInputElement;
    const heroCard = await screen.findByTestId("edit-poi-hero-photo-card");
    const heroPreview = await screen.findByTestId("edit-poi-hero-image-preview");
    const heroUrlInput = (await screen.findByTestId("edit-poi-hero-image-url")) as HTMLInputElement;

    expect(heroCard).toBeDefined();
    expect(heroPreview).toBeDefined();
    expect(heroPreview.getAttribute("src")).toBe("https://example.com/glacier.jpg");
    expect(heroUrlInput.value).toBe("https://example.com/glacier.jpg");

    // Position check: heroCard is rendered following name input
    const position = nameInput.compareDocumentPosition(heroCard);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("blocks saving and displays inline error when location coordinates are missing (T016 / REQ-INV-001)", async () => {
    const invalidCoordsPoi: POIMapFeature = {
      ...samplePoi,
      canonical_lat: 0,
      canonical_lng: 0,
      render_lat: 0,
      render_lng: 0,
    };
    (apiFetch as any).mockResolvedValue({
      ...invalidCoordsPoi,
      lat: 0,
      lon: 0,
    });

    render(
      <POIEditDrawer
        poi={invalidCoordsPoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const saveBtn = await screen.findByRole("button", { name: /save changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/Location coordinates \(latitude and longitude\) are mandatory/i)).toBeInTheDocument();
    });
  });

  it("blocks saving and displays inline error when hero photo URL is missing (T016 / REQ-INV-002)", async () => {
    const missingPhotoPoi: POIMapFeature = {
      ...samplePoi,
      hero_image_url: "",
      image_urls: [],
    };
    (apiFetch as any).mockResolvedValue({
      ...missingPhotoPoi,
      hero_image_url: "",
      image_urls: [],
      lat: 48.5,
      lon: -113.8,
    });

    render(
      <POIEditDrawer
        poi={missingPhotoPoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const heroInput = (await screen.findByTestId("edit-poi-hero-image-url")) as HTMLInputElement;
    fireEvent.change(heroInput, { target: { value: "" } });

    const saveBtn = screen.getByRole("button", { name: /save changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(screen.getByText(/A hero photo URL is mandatory for every POI/i)).toBeInTheDocument();
    });
  });

  it("displays source provenance and created_at/updated_at timestamps in drawer metadata (T012 / REQ-SRC-001, REQ-SRC-004)", async () => {
    const timestampedPoi: any = {
      ...samplePoi,
      source_type: "CSV",
      source_value: "summer_trip.csv",
      created_at: "2026-05-10T12:00:00Z",
      updated_at: "2026-05-11T14:30:00Z",
    };
    (apiFetch as any).mockResolvedValue({
      ...timestampedPoi,
      lat: 48.5,
      lon: -113.8,
    });

    render(
      <POIEditDrawer
        poi={timestampedPoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const sourceSelect = (await screen.findByDisplayValue("CSV")) as HTMLSelectElement;
    expect(sourceSelect.value).toBe("CSV");

    const sourceDetails = (await screen.findByDisplayValue("summer_trip.csv")) as HTMLInputElement;
    expect(sourceDetails.value).toBe("summer_trip.csv");

    const createdBadge = await screen.findByTestId("poi-metadata-created-at");
    expect(createdBadge.textContent).toContain("Created:");

    const updatedBadge = await screen.findByTestId("poi-metadata-updated-at");
    expect(updatedBadge.textContent).toContain("Updated:");
  });

  it("displays curated list badges with remove buttons and quick-add selector (T029 / REQ-LST-009)", async () => {
    const listPoi: any = {
      ...samplePoi,
      lists: [{ id: "list-1", title: "Alpine Lakes" }],
    };
    (apiFetch as any).mockImplementation((url: string) => {
      if (url === "/api/lists") {
        return Promise.resolve([
          { id: "list-1", title: "Alpine Lakes" },
          { id: "list-2", title: "Glacier Treks" },
        ]);
      }
      return Promise.resolve({
        ...listPoi,
        lat: 48.5,
        lon: -113.8,
      });
    });

    render(
      <POIEditDrawer
        poi={listPoi}
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const listBadge = await screen.findByTestId("poi-list-badge-list-1");
    expect(listBadge).toBeInTheDocument();
    expect(listBadge.textContent).toContain("Alpine Lakes");

    const removeBtn = screen.getByTestId("remove-from-list-list-1");
    expect(removeBtn).toBeInTheDocument();

    const addSelect = await screen.findByTestId("add-to-list-select");
    expect(addSelect).toBeInTheDocument();
  });

  it("recalculates Address #1 when Recalculate Address button is clicked", async () => {
    const { reverseGeocode } = await import("../../../services/geocodeService");
    vi.mocked(reverseGeocode).mockResolvedValueOnce({
      street: "100 Moose Wilson Rd",
      city: "Moose",
      state_province: "Wyoming",
      admin_level_1: "Wyoming",
      admin_level_2: "Teton County",
      locality: "Moose",
      country: "United States",
      country_code: "US",
      postal_code: "83012",
    });

    (apiFetch as any).mockImplementation((url: string) => {
      if (typeof url === "string" && url.includes("/api/lists")) {
        return Promise.resolve([]);
      }
      return Promise.resolve({
        ...samplePoi,
        lat: 48.5,
        lon: -113.8,
        addresses: [
          {
            street: "Old Street",
            city: "Old City",
            state_province: "Old State",
            country: "Old Country",
          },
        ],
      });
    });

    render(
      <POIEditDrawer
        poi={{
          ...samplePoi,
          addresses: [
            {
              street: "Old Street",
              city: "Old City",
              state_province: "Old State",
              country: "Old Country",
            },
          ],
        }}
        isOpen={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />
    );

    const recalcBtn = await screen.findByTestId("recalculate-address-btn");
    expect(recalcBtn).toBeInTheDocument();

    fireEvent.click(recalcBtn);

    await waitFor(() => {
      expect(reverseGeocode).toHaveBeenCalledWith(48.5, -113.8);
      const streetInput = screen.getByTestId("street-input-0") as HTMLInputElement;
      expect(streetInput.value).toBe("100 Moose Wilson Rd");
    });
  });
});
