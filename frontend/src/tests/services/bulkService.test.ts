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
import { bulkAttachLists, bulkDetachLists } from "../../services/bulkService";
import { createList, deleteList, attachPoiToList, detachPoiFromList } from "../../services/listService";

vi.mock("../../services/api", () => ({
  apiFetch: vi.fn(),
}));

import { apiFetch } from "../../services/api";

describe("bulkService and listService (T025 / US4)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("bulkAttachLists calls /api/pois/bulk-lists with attach action", async () => {
    (apiFetch as any).mockResolvedValue({ modified_count: 3 });

    const result = await bulkAttachLists(["poi-1", "poi-2", "poi-3"], ["list-1"]);

    expect(apiFetch).toHaveBeenCalledWith("/api/pois/bulk-lists", {
      method: "POST",
      body: JSON.stringify({
        poi_ids: ["poi-1", "poi-2", "poi-3"],
        list_ids: ["list-1"],
        action: "attach",
      }),
    });
    expect(result.modified_count).toBe(3);
  });

  it("bulkDetachLists calls /api/pois/bulk-lists with detach and receives remaining_in_list_count", async () => {
    (apiFetch as any).mockResolvedValue({ modified_count: 2, remaining_in_list_count: 0 });

    const result = await bulkDetachLists(["poi-1", "poi-2"], ["list-1"]);

    expect(apiFetch).toHaveBeenCalledWith("/api/pois/bulk-lists", {
      method: "POST",
      body: JSON.stringify({
        poi_ids: ["poi-1", "poi-2"],
        list_ids: ["list-1"],
        action: "detach",
      }),
    });
    expect(result.modified_count).toBe(2);
    expect(result.remaining_in_list_count).toBe(0);
  });

  it("listService methods createList and deleteList invoke correct endpoints", async () => {
    (apiFetch as any).mockResolvedValue({ id: "list-1", title: "Japan 2026" });

    const created = await createList("Japan 2026");
    expect(apiFetch).toHaveBeenCalledWith("/api/lists", {
      method: "POST",
      body: JSON.stringify({ title: "Japan 2026", is_public: false }),
    });
    expect(created.title).toBe("Japan 2026");

    await deleteList("list-1");
    expect(apiFetch).toHaveBeenCalledWith("/api/lists/list-1", {
      method: "DELETE",
    });
  });

  it("attachPoiToList and detachPoiFromList invoke single-POI list endpoints", async () => {
    (apiFetch as any).mockResolvedValue({ modified_count: 1 });

    await attachPoiToList("poi-1", "list-1");
    expect(apiFetch).toHaveBeenCalledWith("/api/pois/poi-1/lists/list-1", {
      method: "POST",
    });

    (apiFetch as any).mockResolvedValue({ modified_count: 1, remaining_in_list_count: 0 });
    const detachRes = await detachPoiFromList("poi-1", "list-1");
    expect(apiFetch).toHaveBeenCalledWith("/api/pois/poi-1/lists/list-1", {
      method: "DELETE",
    });
    expect(detachRes.remaining_in_list_count).toBe(0);
  });
});
