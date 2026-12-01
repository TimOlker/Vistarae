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
import { LocationFinderModal } from "../LocationFinderModal";

vi.mock("maplibre-gl", () => ({
  default: {
    Map: vi.fn().mockImplementation(() => ({
      on: vi.fn(),
      remove: vi.fn(),
      addControl: vi.fn(),
      flyTo: vi.fn(),
      setStyle: vi.fn(),
      setCenter: vi.fn(),
      resize: vi.fn(),
    })),
    NavigationControl: vi.fn(),
    Marker: vi.fn().mockImplementation(() => ({
      setLngLat: vi.fn().mockReturnThis(),
      addTo: vi.fn().mockReturnThis(),
      remove: vi.fn(),
      on: vi.fn(),
      getLngLat: vi.fn().mockReturnValue({ lat: 37.7749, lng: -122.4194 }),
    })),
  },
}));

vi.mock("../../../services/geocodeService", async () => {
  const actual = await vi.importActual("../../../services/geocodeService");
  return {
    ...actual,
    extractCoordinatesFromUrl: vi.fn(),
    forwardSearch: vi.fn(),
    forwardGeocode: vi.fn(),
    reverseGeocode: vi.fn(),
  };
});

describe("LocationFinderModal (Map Picker)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not close when clicking outside on the modal backdrop", () => {
    const onCloseMock = vi.fn();

    render(
      <LocationFinderModal
        isOpen={true}
        initialLat={37.7749}
        initialLng={-122.4194}
        onClose={onCloseMock}
        onApply={vi.fn()}
      />
    );

    const backdrop = screen.getByTestId("location-finder-backdrop");
    fireEvent.click(backdrop);

    expect(onCloseMock).not.toHaveBeenCalled();
  });

  it("closes when clicking Cancel or Close button", () => {
    const onCloseMock = vi.fn();

    render(
      <LocationFinderModal
        isOpen={true}
        initialLat={37.7749}
        initialLng={-122.4194}
        onClose={onCloseMock}
        onApply={vi.fn()}
      />
    );

    const cancelBtn = screen.getByRole("button", { name: /cancel/i });
    fireEvent.click(cancelBtn);

    expect(onCloseMock).toHaveBeenCalledTimes(1);
  });

  it("initializes map center and pin marker directly from initial coordinates", async () => {
    const maplibre = vi.mocked(await import("maplibre-gl")).default;

    render(
      <LocationFinderModal
        isOpen={true}
        initialLat={43.7904}
        initialLng={-110.6818}
        onClose={vi.fn()}
        onApply={vi.fn()}
      />
    );

    expect(maplibre.Map).toHaveBeenCalledWith(
      expect.objectContaining({
        center: [-110.6818, 43.7904],
        zoom: 14,
      })
    );

    expect(screen.getByText("43.79040°")).toBeInTheDocument();
    expect(screen.getByText("-110.68180°")).toBeInTheDocument();
  });

  it("extracts coordinates and navigates when pasting a website/Wikipedia URL", async () => {
    const { extractCoordinatesFromUrl } = await import(
      "../../../services/geocodeService"
    );
    const mockExtract = vi.mocked(extractCoordinatesFromUrl);
    mockExtract.mockResolvedValueOnce({
      latitude: 41.8902,
      longitude: 12.4922,
      place_name: "Colosseum",
      extraction_source: "wikipedia_adapter",
      street: "Piazza del Colosseo",
      city: "Rome",
      state_province: "Lazio",
      country: "Italy",
      postal_code: "00184",
      country_code: "it",
    });

    render(
      <LocationFinderModal
        isOpen={true}
        initialLat={37.7749}
        initialLng={-122.4194}
        onClose={vi.fn()}
        onApply={vi.fn()}
      />
    );

    const searchInput = screen.getByPlaceholderText(
      /search landmarks, attractions, cities, or paste a website url/i
    );
    fireEvent.change(searchInput, {
      target: { value: "https://en.wikipedia.org/wiki/Colosseum" },
    });

    // Wait for debounced search and extraction
    await vi.waitFor(() => {
      expect(mockExtract).toHaveBeenCalledWith(
        "https://en.wikipedia.org/wiki/Colosseum"
      );
    });

    await vi.waitFor(() => {
      expect(screen.getByText("41.89020°")).toBeInTheDocument();
      expect(screen.getByText("12.49220°")).toBeInTheDocument();
    });
  });
});
