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

import { apiFetch } from "./api";

export interface CuratedList {
  id: string;
  user_id: string;
  title: string;
  description?: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export async function fetchUserLists(): Promise<CuratedList[]> {
  return apiFetch<CuratedList[]>("/api/lists");
}

export async function createList(title: string, description?: string): Promise<CuratedList> {
  return apiFetch<CuratedList>("/api/lists", {
    method: "POST",
    body: JSON.stringify({ title, description, is_public: false }),
  });
}

export async function deleteList(listId: string): Promise<void> {
  return apiFetch<void>(`/api/lists/${listId}`, {
    method: "DELETE",
  });
}

export async function attachPoiToList(
  poiId: string,
  listId: string,
): Promise<{ modified_count: number }> {
  return apiFetch<{ modified_count: number }>(`/api/pois/${poiId}/lists/${listId}`, {
    method: "POST",
  });
}

export async function detachPoiFromList(
  poiId: string,
  listId: string,
): Promise<{ modified_count: number; remaining_in_list_count?: number | null }> {
  return apiFetch<{ modified_count: number; remaining_in_list_count?: number | null }>(
    `/api/pois/${poiId}/lists/${listId}`,
    {
      method: "DELETE",
    },
  );
}
