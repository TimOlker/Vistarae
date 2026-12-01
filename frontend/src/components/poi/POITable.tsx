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

import React, { useState, useMemo, useContext, useRef, useEffect } from "react";
import type { POIMapFeature, VisitState } from "../../types/map";
import type { TableConfig } from "../../types/filter";
import {
  Star,
  MapPin,
  Eye,
  Edit3,
  Filter,
  CheckSquare,
  Square,
  Search,
  Download,
} from "lucide-react";
import { BulkActionsToolbar } from "../bulk/BulkActionsToolbar";
import { ToastContext } from "../../context/ToastContext";
import { exportExplorerPOIs, type ExportFormat } from "../../services/exportApi";
import { getPOIMissingFields } from "../../utils/poiAudit";

export interface POITableProps {
  pois: POIMapFeature[];
  selectedPoiId?: string | null;
  isViewportFilterActive: boolean;
  onToggleViewportFilter: (active: boolean) => void;
  onSelectPOI: (poi: POIMapFeature) => void;
  onEditPOI?: (poi: POIMapFeature) => void;
  tableConfig?: TableConfig;
  multiSelectMode?: boolean;
  onToggleMultiSelectMode?: () => void;
  selectedPoiIds?: string[];
  onToggleSelectPoi?: (id: string) => void;
  onToggleSelectAll?: () => void;
  onOpenBulkEdit?: () => void;
  onOpenBulkDelete?: () => void;
  onDeselectAll?: () => void;
}

export const POITable: React.FC<POITableProps> = ({
  pois,
  selectedPoiId,
  isViewportFilterActive,
  onToggleViewportFilter,
  onSelectPOI,
  onEditPOI,
  tableConfig,
  multiSelectMode = false,
  onToggleMultiSelectMode,
  selectedPoiIds = [],
  onToggleSelectPoi,
  onToggleSelectAll,
  onOpenBulkEdit,
  onOpenBulkDelete,
  onDeselectAll,
}) => {
  const [searchTerm, setSearchTerm] = useState("");
  const toastContext = useContext(ToastContext);
  const showToast = toastContext?.showToast;
  const [exportFormat, setExportFormat] = useState<ExportFormat>("csv");
  const [isExporting, setIsExporting] = useState(false);
  const clickTimeoutRef = useRef<{ [key: string]: any }>({});

  useEffect(() => {
    return () => {
      Object.values(clickTimeoutRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const handleRowClick = (poi: POIMapFeature) => {
    if (multiSelectMode && onToggleSelectPoi) {
      onToggleSelectPoi(poi.id);
      return;
    }
    if (clickTimeoutRef.current[poi.id]) {
      clearTimeout(clickTimeoutRef.current[poi.id]);
      delete clickTimeoutRef.current[poi.id];
    }
    clickTimeoutRef.current[poi.id] = setTimeout(() => {
      onSelectPOI(poi);
      delete clickTimeoutRef.current[poi.id];
    }, 250);
  };

  const handleRowDoubleClick = (poi: POIMapFeature) => {
    if (clickTimeoutRef.current[poi.id]) {
      clearTimeout(clickTimeoutRef.current[poi.id]);
      delete clickTimeoutRef.current[poi.id];
    }
    if (onEditPOI) {
      onEditPOI(poi);
    }
  };

  const handleExportSelected = async () => {
    if (!selectedPoiIds || selectedPoiIds.length === 0) {
      if (showToast) {
        showToast("No records selected. Please select at least one record to export.", "warning");
      }
      return;
    }
    try {
      setIsExporting(true);
      await exportExplorerPOIs(selectedPoiIds, exportFormat);
      if (showToast) {
        showToast(`Successfully exported ${selectedPoiIds.length} POI(s)`, "success");
      }
    } catch (err: any) {
      if (showToast) {
        showToast(err.message || "Failed to export selected POIs", "error");
      }
    } finally {
      setIsExporting(false);
    }
  };
  // Filter POIs by searchTerm matching name, address, description, reason_to_visit, etc.
  const filteredPois = useMemo(() => {
    if (!searchTerm.trim()) return pois;
    const term = searchTerm.trim().toLowerCase();
    return pois.filter((poi) => {
      const name = (poi.name || "").toLowerCase();
      const addr = (poi.address || "").toLowerCase();
      const city = (poi.city || "").toLowerCase();
      const state = (poi.state || "").toLowerCase();
      const country = (poi.country || "").toLowerCase();
      const desc = (poi.description || "").toLowerCase();
      const reason = (poi.reason_to_visit || "").toLowerCase();
      const tags = (poi.tags || []).join(" ").toLowerCase();
      return (
        name.includes(term) ||
        addr.includes(term) ||
        city.includes(term) ||
        state.includes(term) ||
        country.includes(term) ||
        desc.includes(term) ||
        reason.includes(term) ||
        tags.includes(term)
      );
    });
  }, [pois, searchTerm]);

  // Sort POIs based on tableConfig if specified
  const sortedPois = useMemo(() => {
    if (!tableConfig?.sort || tableConfig.sort.direction === "unsorted") {
      return filteredPois;
    }
    const { column, direction } = tableConfig.sort;
    const modifier = direction === "desc" ? -1 : 1;

    return [...filteredPois].sort((a, b) => {
      let valA: any = "";
      let valB: any = "";

      if (column === "name") {
        valA = a.name || "";
        valB = b.name || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "street_address") {
        valA = (a as any).street_address || a.address || "";
        valB = (b as any).street_address || b.address || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "city") {
        valA = a.city || "";
        valB = b.city || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "state" || column === "state_province" || column === "admin_level_1") {
        valA = (a as any).state_province || a.state || (a as any).admin_level_1 || "";
        valB = (b as any).state_province || b.state || (b as any).admin_level_1 || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "admin_level_2") {
        valA = (a as any).admin_level_2 || "";
        valB = (b as any).admin_level_2 || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "country") {
        valA = a.country || "";
        valB = b.country || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "postal_code") {
        valA = (a as any).postal_code || "";
        valB = (b as any).postal_code || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "rating") {
        valA = a.rating ?? -1;
        valB = b.rating ?? -1;
        return (valA - valB) * modifier;
      }
      if (column === "visit_state") {
        valA = a.visit_state || "";
        valB = b.visit_state || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "tags") {
        valA = (a.tags || []).join(",");
        valB = (b.tags || []).join(",");
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "description") {
        valA = a.description || "";
        valB = b.description || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "reason_to_visit") {
        valA = a.reason_to_visit || "";
        valB = b.reason_to_visit || "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "recommended_duration_hours") {
        valA = a.recommended_duration_hours ?? -1;
        valB = b.recommended_duration_hours ?? -1;
        return (valA - valB) * modifier;
      }
      if (column === "recommended_visit_days") {
        valA = a.recommended_visit_days ?? -1;
        valB = b.recommended_visit_days ?? -1;
        return (valA - valB) * modifier;
      }
      if (column === "visit_pending") {
        valA = a.visit_pending ? 1 : 0;
        valB = b.visit_pending ? 1 : 0;
        return (valA - valB) * modifier;
      }
      if (column === "visited_date") {
        valA =
          a.visited_dates && a.visited_dates.length > 0
            ? a.visited_dates[0]
            : "";
        valB =
          b.visited_dates && b.visited_dates.length > 0
            ? b.visited_dates[0]
            : "";
        return valA.localeCompare(valB) * modifier;
      }
      if (column === "created_at" || column === "date_added") {
        const timeA = (a as any).created_at ? new Date((a as any).created_at).getTime() : 0;
        const timeB = (b as any).created_at ? new Date((b as any).created_at).getTime() : 0;
        return (timeA - timeB) * modifier;
      }
      return 0;
    });
  }, [filteredPois, tableConfig]);

  // Determine active columns and order
  const activeColumns = useMemo(() => {
    const defaultCols = ["name", "city", "rating", "visit_state", "tags", "created_at"];
    if (tableConfig) {
      const visibleSet = new Set(tableConfig.visible_columns);
      const order =
        tableConfig.column_order.length > 0
          ? tableConfig.column_order
          : defaultCols;
      return order.filter((col) => visibleSet.has(col));
    }
    return [...defaultCols];
  }, [tableConfig]);

  const allFilteredSelected = useMemo(() => {
    if (sortedPois.length === 0) return false;
    return sortedPois.every((p) => selectedPoiIds.includes(p.id));
  }, [sortedPois, selectedPoiIds]);

  const renderVisitBadge = (state: VisitState) => {
    switch (state) {
      case "visited_return":
        return (
          <span
            style={{
              padding: "3px 8px",
              borderRadius: "9999px",
              fontSize: "11px",
              fontWeight: 600,
              background: "#ecfdf5",
              color: "#047857",
              border: "1px solid #a7f3d0",
            }}
          >
            Visited (Return)
          </span>
        );
      case "visited_do_not_return":
        return (
          <span
            style={{
              padding: "3px 8px",
              borderRadius: "9999px",
              fontSize: "11px",
              fontWeight: 600,
              background: "#fffbeb",
              color: "#b45309",
              border: "1px solid #fde68a",
            }}
          >
            Visited (No Return)
          </span>
        );
      default:
        return (
          <span
            style={{
              padding: "3px 8px",
              borderRadius: "9999px",
              fontSize: "11px",
              fontWeight: 600,
              background: "#eff6ff",
              color: "#1d4ed8",
              border: "1px solid #bfdbfe",
            }}
          >
            Not Visited
          </span>
        );
    }
  };

  const renderStars = (rating: number | null | undefined) => {
    if (!rating) return <span style={{ color: "var(--text-muted)" }}>—</span>;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: "2px" }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={13}
            fill={star <= rating ? "#f59e0b" : "none"}
            color={star <= rating ? "#f59e0b" : "var(--text-muted)"}
          />
        ))}
      </div>
    );
  };

  const renderColumnHeader = (colId: string) => {
    switch (colId) {
      case "name":
        return "Name";
      case "street_address":
        return "Street Address";
      case "city":
        return "City / Town";
      case "state":
      case "state_province":
        return "State / Province";
      case "admin_level_1":
        return "Admin Level 1";
      case "admin_level_2":
        return "Admin Level 2";
      case "country":
        return "Country";
      case "postal_code":
        return "Postal Code";
      case "rating":
        return "Rating";
      case "visit_state":
        return "Status";
      case "tags":
        return "Tags";
      case "description":
        return "Description";
      case "reason_to_visit":
        return "Reason to Visit";
      case "recommended_duration_hours":
        return "Duration (Hours)";
      case "recommended_visit_days":
        return "Itinerary Days";
      case "visit_pending":
        return "Visit Pending";
      case "visited_date":
        return "Visited Date";
      case "created_at":
      case "date_added":
        return "Date Added";
      default:
        return colId;
    }
  };

  const renderCell = (colId: string, poi: POIMapFeature) => {
    switch (colId) {
      case "name": {
        const missing = getPOIMissingFields(poi);
        return (
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontWeight: 600, color: "#111827" }}>{poi.name}</span>
            {missing.length > 0 && (
              <span
                data-testid={`poi-defect-badge-${poi.id}`}
                title={`Missing: ${missing.join(", ")}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "2px 6px",
                  borderRadius: "10px",
                  background: "#fef2f2",
                  color: "#dc2626",
                  border: "1px solid #fecaca",
                  fontSize: "10px",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                }}
              >
                Missing: {missing.join(", ")}
              </span>
            )}
          </div>
        );
      }
      case "street_address": {
        const displayVal =
          (poi as any).street_address ||
          poi.address ||
          (poi.addresses?.[0] as any)?.street ||
          "—";
        return (
          <span
            data-testid={`poi-street-address-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {displayVal}
          </span>
        );
      }
      case "city": {
        const displayCity =
          poi.city ||
          poi.addresses?.find((a: any) => a.city?.trim())?.city ||
          "—";
        return (
          <span style={{ color: "var(--text-secondary, #475569)" }}>
            {displayCity}
          </span>
        );
      }
      case "state":
      case "state_province": {
        const displayState =
          (poi as any).state_province ||
          poi.state ||
          poi.addresses?.find((a: any) => a.state_province?.trim())
            ?.state_province ||
          "—";
        return (
          <span
            data-testid={`poi-state-province-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {displayState}
          </span>
        );
      }
      case "admin_level_1": {
        const displayVal =
          (poi as any).admin_level_1 ||
          (poi.addresses?.[0] as any)?.admin_level_1 ||
          (poi as any).state_province ||
          poi.state ||
          "—";
        return (
          <span
            data-testid={`poi-admin-level-1-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {displayVal}
          </span>
        );
      }
      case "admin_level_2": {
        const displayVal =
          (poi as any).admin_level_2 ||
          poi.addresses?.find((a: any) => a.admin_level_2?.trim())?.admin_level_2 ||
          (poi.addresses?.[0] as any)?.admin_level_2 ||
          "—";
        return (
          <span
            data-testid={`poi-admin-level-2-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {displayVal}
          </span>
        );
      }
      case "postal_code": {
        const displayVal =
          (poi as any).postal_code ||
          (poi.addresses?.[0] as any)?.postal_code ||
          "—";
        return (
          <span
            data-testid={`poi-postal-code-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {displayVal}
          </span>
        );
      }
      case "country": {
        const displayCountry =
          poi.country ||
          poi.addresses?.find((a: any) => a.country?.trim())?.country ||
          "—";
        return (
          <span style={{ color: "var(--text-secondary, #475569)" }}>
            {displayCountry}
          </span>
        );
      }
      case "rating":
        return renderStars(poi.rating);
      case "visit_state":
        return renderVisitBadge(poi.visit_state);
      case "tags":
        return (
          <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
            {(poi.tags || []).slice(0, 3).map((tag) => (
              <span
                key={tag}
                style={{
                  background: "var(--bg-hover, #f1f5f9)",
                  color: "var(--text-secondary, #475569)",
                  padding: "2px 6px",
                  borderRadius: "4px",
                  fontSize: "11px",
                }}
              >
                {tag}
              </span>
            ))}
          </div>
        );
      case "description":
        return (
          <span
            title={poi.description || undefined}
            data-testid={`poi-desc-cell-${poi.id}`}
            style={{
              display: "inline-block",
              maxWidth: "180px",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: "var(--text-secondary, #475569)",
            }}
          >
            {poi.description || "—"}
          </span>
        );
      case "reason_to_visit":
        return (
          <span
            title={poi.reason_to_visit || undefined}
            data-testid={`poi-reason-cell-${poi.id}`}
            style={{
              display: "inline-block",
              maxWidth: "200px",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              color: "var(--accent, #2563eb)",
              fontWeight: 500,
            }}
          >
            {poi.reason_to_visit || "—"}
          </span>
        );
      case "recommended_duration_hours":
        return (
          <span
            data-testid={`poi-duration-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {poi.recommended_duration_hours != null
              ? `${poi.recommended_duration_hours} hrs`
              : "—"}
          </span>
        );
      case "recommended_visit_days":
        return (
          <span
            data-testid={`poi-days-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {poi.recommended_visit_days != null
              ? `${poi.recommended_visit_days} days`
              : "—"}
          </span>
        );
      case "visit_pending":
        return (
          <span
            data-testid={`poi-visit-pending-cell-${poi.id}`}
            style={{
              padding: "2px 8px",
              borderRadius: "9999px",
              fontSize: "11px",
              fontWeight: 600,
              background: poi.visit_pending ? "#fef3c7" : "#f1f5f9",
              color: poi.visit_pending ? "#b45309" : "#64748b",
              border: poi.visit_pending
                ? "1px solid #fde68a"
                : "1px solid #e2e8f0",
            }}
          >
            {poi.visit_pending ? "Pending" : "No"}
          </span>
        );
      case "visited_date": {
        const firstVisitedDate =
          poi.visited_dates && poi.visited_dates.length > 0
            ? poi.visited_dates[0]
            : null;
        return (
          <span
            data-testid={`poi-visited-date-cell-${poi.id}`}
            title={
              poi.visited_dates && poi.visited_dates.length > 1
                ? poi.visited_dates.join(", ")
                : undefined
            }
            style={{ color: "var(--text-secondary, #475569)" }}
          >
            {firstVisitedDate || "—"}
          </span>
        );
      }
      case "created_at":
      case "date_added": {
        const rawDate = (poi as any).created_at;
        if (!rawDate) return <span style={{ color: "var(--text-muted, #94a3b8)" }}>—</span>;
        const d = new Date(rawDate);
        const formatted = isNaN(d.getTime())
          ? String(rawDate)
          : d.toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "numeric",
              minute: "2-digit",
            });
        return (
          <span
            data-testid={`poi-created-at-cell-${poi.id}`}
            style={{ color: "var(--text-secondary, #475569)", whiteSpace: "nowrap" }}
          >
            {formatted}
          </span>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div
      className="poi-table-container"
      data-testid="poi-table-container"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--bg-surface, #ffffff)",
        borderRadius: "var(--radius-md, 10px)",
        border: "1px solid var(--border-color, #e2e8f0)",
        overflow: "hidden",
      }}
    >
      {/* Header controls bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "10px 16px",
          borderBottom: "1px solid var(--border-color, #e2e8f0)",
          background: "var(--bg-card, #ffffff)",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 700, margin: 0 }}>
            Points of Interest ({pois.length})
          </h3>

          {/* Multi-Select Toggle Button */}
          {onToggleMultiSelectMode && (
            <button
              type="button"
              onClick={onToggleMultiSelectMode}
              data-testid="multi-select-toggle-btn"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 8px",
                borderRadius: "5px",
                fontSize: "12px",
                fontWeight: 600,
                border: "1px solid #D1D5DB",
                backgroundColor: multiSelectMode ? "#EFF6FF" : "#F9FAFB",
                color: multiSelectMode ? "#2563EB" : "#4B5563",
                cursor: "pointer",
              }}
            >
              {multiSelectMode ? (
                <CheckSquare size={14} />
              ) : (
                <Square size={14} />
              )}
              <span>
                {multiSelectMode ? "Cancel Multi-Select" : "Multi-Select"}
              </span>
            </button>
          )}

          {/* Export Selected Button & Format Dropdown */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
              data-testid="export-format-select"
              aria-label="Export format"
              style={{
                padding: "4px 8px",
                borderRadius: "5px",
                fontSize: "12px",
                border: "1px solid #D1D5DB",
                backgroundColor: "#ffffff",
                color: "#374151",
                cursor: "pointer",
              }}
            >
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
              <option value="yaml">YAML</option>
            </select>
            <button
              type="button"
              onClick={handleExportSelected}
              disabled={isExporting}
              data-testid="export-selected-btn"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 10px",
                borderRadius: "5px",
                fontSize: "12px",
                fontWeight: 600,
                border: "1px solid #D1D5DB",
                backgroundColor: "#F9FAFB",
                color: "#1F2937",
                cursor: isExporting ? "not-allowed" : "pointer",
              }}
            >
              <Download size={13} />
              <span>{isExporting ? "Exporting..." : `Export Selected (${selectedPoiIds.length})`}</span>
            </button>
          </div>
        </div>

        {/* Search input and Viewport Filter Toggle */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
          {/* Text search filter */}
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: "8px",
                color: "var(--text-muted, #94a3b8)",
                pointerEvents: "none",
              }}
            />
            <input
              type="text"
              data-testid="poi-table-search-input"
              placeholder="Search POIs, description, why visit..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                padding: "4px 8px 4px 28px",
                borderRadius: "var(--radius-md, 6px)",
                border: "1px solid var(--border-color, #e2e8f0)",
                fontSize: "12px",
                width: "220px",
                background: "var(--bg-surface, #ffffff)",
                color: "var(--text-primary, #0f172a)",
              }}
            />
          </div>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--text-secondary, #475569)",
              cursor: "pointer",
            }}
          >
            <Filter
              size={14}
              color={isViewportFilterActive ? "var(--accent)" : "inherit"}
            />
            <span>Filter to map viewport</span>
            <input
              type="checkbox"
              checked={isViewportFilterActive}
              onChange={(e) => onToggleViewportFilter(e.target.checked)}
              style={{ cursor: "pointer", accentColor: "var(--accent, #2563eb)" }}
            />
          </label>
        </div>
      </div>

      {/* Bulk Actions Toolbar */}
      {multiSelectMode &&
        selectedPoiIds.length > 0 &&
        onOpenBulkEdit &&
        onOpenBulkDelete &&
        onDeselectAll && (
          <BulkActionsToolbar
            selectedCount={selectedPoiIds.length}
            onOpenBulkEdit={onOpenBulkEdit}
            onOpenBulkDelete={onOpenBulkDelete}
            onDeselectAll={onDeselectAll}
          />
        )}

      {/* Table content */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        {sortedPois.length === 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "48px 16px",
              textAlign: "center",
              color: "var(--text-muted, #94a3b8)",
              gap: "12px",
            }}
          >
            <MapPin size={32} strokeWidth={1.5} />
            <p style={{ fontSize: "14px", fontWeight: 500 }}>
              {isViewportFilterActive
                ? "No POIs found in the current map viewport."
                : "No POIs match your filter criteria or none saved yet."}
            </p>
            {isViewportFilterActive && (
              <button
                type="button"
                onClick={() => onToggleViewportFilter(false)}
                style={{
                  fontSize: "12px",
                  color: "var(--accent, #2563eb)",
                  textDecoration: "underline",
                  fontWeight: 600,
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                Disable viewport filter to view all POIs
              </button>
            )}
          </div>
        ) : (
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              textAlign: "left",
              fontSize: "13px",
            }}
          >
            <thead>
              <tr
                style={{
                  borderBottom: "1px solid var(--border-color, #e2e8f0)",
                  background: "var(--bg-hover, #f8fafc)",
                  color: "var(--text-muted, #64748b)",
                  fontSize: "11px",
                  textTransform: "uppercase",
                  fontWeight: 700,
                }}
              >
                {/* Master checkbox column if multi-select mode */}
                {multiSelectMode && (
                  <th style={{ padding: "10px 14px", width: "40px" }}>
                    <input
                      type="checkbox"
                      data-testid="master-select-all-checkbox"
                      aria-label="Select all visible POIs"
                      checked={allFilteredSelected}
                      onChange={onToggleSelectAll}
                      style={{ cursor: "pointer", accentColor: "#2563eb" }}
                    />
                  </th>
                )}

                {activeColumns.map((colId) => (
                  <th key={colId} style={{ padding: "10px 14px" }}>
                    {renderColumnHeader(colId)}
                  </th>
                ))}
                <th style={{ padding: "10px 14px", textAlign: "right" }}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedPois.map((poi) => {
                const isSelected = poi.id === selectedPoiId;
                const isChecked = selectedPoiIds.includes(poi.id);

                return (
                  <tr
                    key={poi.id}
                    onClick={() => handleRowClick(poi)}
                    onDoubleClick={() => handleRowDoubleClick(poi)}
                    data-testid={`poi-row-${poi.id}`}
                    style={{
                      borderBottom: "1px solid var(--border-color, #f1f5f9)",
                      background: isChecked
                        ? "#F0FDF4"
                        : isSelected
                          ? "var(--accent-light, #eff6ff)"
                          : "transparent",
                      cursor: "pointer",
                      transition: "background 100ms ease",
                    }}
                  >
                    {/* Row checkbox in multi-select mode */}
                    {multiSelectMode && (
                      <td
                        style={{ padding: "10px 14px" }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          data-testid={`poi-checkbox-${poi.id}`}
                          aria-label={`Select ${poi.name}`}
                          checked={isChecked}
                          onChange={() => onToggleSelectPoi?.(poi.id)}
                          style={{ cursor: "pointer", accentColor: "#2563eb" }}
                        />
                      </td>
                    )}

                    {activeColumns.map((colId) => (
                      <td key={colId} style={{ padding: "10px 14px" }}>
                        {renderCell(colId, poi)}
                      </td>
                    ))}

                    <td style={{ padding: "10px 14px", textAlign: "right" }}>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                        }}
                      >
                        <button
                          type="button"
                          title="Center on map"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPOI(poi);
                          }}
                          style={{
                            padding: "4px",
                            borderRadius: "4px",
                            color: "var(--text-secondary)",
                            background: "none",
                            border: "none",
                            cursor: "pointer",
                          }}
                        >
                          <Eye size={15} />
                        </button>
                        {onEditPOI && (
                          <button
                            type="button"
                            title="Edit details"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditPOI(poi);
                            }}
                            style={{
                              padding: "4px",
                              borderRadius: "4px",
                              color: "var(--text-secondary)",
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                            }}
                          >
                            <Edit3 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
