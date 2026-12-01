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
import { render, screen, fireEvent } from "@testing-library/react";
import { MultiAddressEditor, AddressRecord } from "../../../components/poi/MultiAddressEditor";

describe("MultiAddressEditor (T042 / REQ-GEO-003, REQ-GEO-005)", () => {
  const initialAddresses: AddressRecord[] = [
    {
      street: "9035 Village Dr",
      postal_code: "95389",
      locality: "Yosemite Valley",
      admin_level_2: "Mariposa County",
      admin_level_1: "California",
      country: "United States",
      skip_address: false,
    },
  ];

  it("renders structured address fields: street, postal code, locality, admin level 1 & 2, country", () => {
    render(
      <MultiAddressEditor
        addresses={initialAddresses}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByTestId("street-input-0")).toHaveValue("9035 Village Dr");
    expect(screen.getByTestId("postal-code-input-0")).toHaveValue("95389");
    expect(screen.getByTestId("locality-input-0")).toHaveValue("Yosemite Valley");
    expect(screen.getByTestId("admin-level-2-input-0")).toHaveValue("Mariposa County");
    expect(screen.getByTestId("admin-level-1-input-0")).toHaveValue("California");
    expect(screen.getByTestId("country-input-0")).toHaveValue("United States");
    expect(screen.getByTestId("skip-address-checkbox-0")).not.toBeChecked();
  });

  it("toggles skip_address checkbox and disables address input fields when checked", () => {
    const onChangeMock = vi.fn();
    const { rerender } = render(
      <MultiAddressEditor
        addresses={initialAddresses}
        onChange={onChangeMock}
      />
    );

    const skipCheckbox = screen.getByTestId("skip-address-checkbox-0");
    fireEvent.click(skipCheckbox);

    expect(onChangeMock).toHaveBeenCalledWith([
      expect.objectContaining({
        skip_address: true,
      }),
    ]);

    // Rerender with skip_address=true
    const skippedAddresses: AddressRecord[] = [
      {
        ...initialAddresses[0],
        skip_address: true,
      },
    ];

    rerender(
      <MultiAddressEditor
        addresses={skippedAddresses}
        onChange={onChangeMock}
      />
    );

    expect(screen.getByTestId("street-input-0")).toBeDisabled();
    expect(screen.getByTestId("postal-code-input-0")).toBeDisabled();
    expect(screen.getByTestId("locality-input-0")).toBeDisabled();
    expect(screen.getByTestId("admin-level-2-input-0")).toBeDisabled();
    expect(screen.getByTestId("admin-level-1-input-0")).toBeDisabled();
    expect(screen.getByTestId("country-input-0")).toBeDisabled();
  });

  it("adds a new address entry with default skip_address: false", () => {
    const onChangeMock = vi.fn();
    render(
      <MultiAddressEditor
        addresses={[]}
        onChange={onChangeMock}
      />
    );

    const addBtn = screen.getByTestId("add-address-button");
    fireEvent.click(addBtn);

    expect(onChangeMock).toHaveBeenCalledWith([
      expect.objectContaining({
        street: "",
        postal_code: "",
        locality: "",
        city: "",
        admin_level_2: "",
        admin_level_1: "",
        state_province: "",
        country: "",
        skip_address: false,
      }),
    ]);
  });

  it("removes an address when trash button is clicked", () => {
    const onChangeMock = vi.fn();
    render(
      <MultiAddressEditor
        addresses={initialAddresses}
        onChange={onChangeMock}
      />
    );

    const removeBtn = screen.getByTestId("remove-address-button-0");
    fireEvent.click(removeBtn);

    expect(onChangeMock).toHaveBeenCalledWith([]);
  });

  it("renders Recalculate Address button next to Address #1 and fires callback on click", () => {
    const onRecalculateMock = vi.fn();
    render(
      <MultiAddressEditor
        addresses={initialAddresses}
        onChange={vi.fn()}
        onRecalculateAddress={onRecalculateMock}
      />
    );

    const recalcBtn = screen.getByTestId("recalculate-address-btn");
    expect(recalcBtn).toBeInTheDocument();
    expect(recalcBtn).toHaveTextContent("Recalculate Address");

    fireEvent.click(recalcBtn);
    expect(onRecalculateMock).toHaveBeenCalledWith(0);
  });
});
