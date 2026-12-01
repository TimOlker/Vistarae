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
import { QueryBuilder } from "../../../components/filter/QueryBuilder";
import type { QueryGroup } from "../../../types/filter";

describe("QueryBuilder Component", () => {
  const initialGroup: QueryGroup = {
    id: "root-group",
    conjunction: "AND",
    rules: [
      {
        id: "c-1",
        field: "audit_status",
        operator: "equals",
        value: "needs_action",
      },
      {
        id: "c-2",
        field: "list_id",
        operator: "in_list",
        value: "list-1",
      },
      {
        id: "c-3",
        field: "date_added",
        operator: "preset",
        value: "last_30_days",
      },
    ],
  };

  const sampleLists = [
    { id: "list-1", title: "Favorite Tokyo Cafes" },
    { id: "list-2", title: "Kyoto Heritage Sites" },
  ];

  it("renders audit_status, list_id, and date_added conditions with proper controls", () => {
    const handleChange = vi.fn();
    render(
      <QueryBuilder
        queryGroup={initialGroup}
        onChange={handleChange}
        availableLists={sampleLists}
      />,
    );

    // Audit status select should be present with "needs_action" selected
    const auditSelect = screen.getByLabelText("Audit status value") as HTMLSelectElement;
    expect(auditSelect).toBeDefined();
    expect(auditSelect.value).toBe("needs_action");

    // Curated list select should be populated with sampleLists
    const listSelect = screen.getByLabelText("Curated list value") as HTMLSelectElement;
    expect(listSelect).toBeDefined();
    expect(listSelect.value).toBe("list-1");
    expect(screen.getByText("Favorite Tokyo Cafes")).toBeDefined();
    expect(screen.getByText("Kyoto Heritage Sites")).toBeDefined();

    // Date added preset select should be present with "last_30_days" selected
    const datePresetSelect = screen.getByLabelText("Date added preset value") as HTMLSelectElement;
    expect(datePresetSelect).toBeDefined();
    expect(datePresetSelect.value).toBe("last_30_days");
  });

  it("triggers onChange when changing audit status value", () => {
    const handleChange = vi.fn();
    render(
      <QueryBuilder
        queryGroup={initialGroup}
        onChange={handleChange}
        availableLists={sampleLists}
      />,
    );

    const auditSelect = screen.getByLabelText("Audit status value");
    fireEvent.change(auditSelect, { target: { value: "complete" } });

    expect(handleChange).toHaveBeenCalledTimes(1);
    const updated = handleChange.mock.calls[0][0] as QueryGroup;
    expect((updated.rules[0] as any).value).toBe("complete");
  });

  it("allows switching date_added to date input when operator is after", () => {
    const groupWithAfterDate: QueryGroup = {
      id: "root-group",
      conjunction: "AND",
      rules: [
        {
          id: "c-date",
          field: "date_added",
          operator: "after",
          value: "2026-01-01",
        },
      ],
    };

    const handleChange = vi.fn();
    render(
      <QueryBuilder
        queryGroup={groupWithAfterDate}
        onChange={handleChange}
      />,
    );

    const dateInput = screen.getByLabelText("Date value") as HTMLInputElement;
    expect(dateInput).toBeDefined();
    expect(dateInput.type).toBe("date");
    expect(dateInput.value).toBe("2026-01-01");
  });

  it("adds a new condition when clicking Add Condition", () => {
    const handleChange = vi.fn();
    render(
      <QueryBuilder
        queryGroup={{ id: "root", conjunction: "AND", rules: [] }}
        onChange={handleChange}
      />,
    );

    const addBtn = screen.getByTestId("add-clause-button");
    fireEvent.click(addBtn);

    expect(handleChange).toHaveBeenCalledTimes(1);
    const updated = handleChange.mock.calls[0][0] as QueryGroup;
    expect(updated.rules).toHaveLength(1);
  });
});
