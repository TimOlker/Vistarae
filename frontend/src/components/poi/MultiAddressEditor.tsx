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

import React from "react";
import { Plus, Trash2, MapPin, RefreshCw } from "lucide-react";
import type { components } from "../../types/api";

export type AddressRecord = components["schemas"]["AddressRecord"];

export interface MultiAddressEditorProps {
  addresses: AddressRecord[];
  onChange: (addresses: AddressRecord[]) => void;
  disabled?: boolean;
  onRecalculateAddress?: (index: number) => void;
  isRecalculating?: boolean;
}

export const MultiAddressEditor: React.FC<MultiAddressEditorProps> = ({
  addresses,
  onChange,
  disabled = false,
  onRecalculateAddress,
  isRecalculating = false,
}) => {
  const handleAddAddress = () => {
    const newAddress: AddressRecord = {
      street: "",
      postal_code: "",
      locality: "",
      city: "",
      admin_level_2: "",
      admin_level_1: "",
      state_province: "",
      country: "",
      skip_address: false,
    };
    onChange([...addresses, newAddress]);
  };

  const handleRemoveAddress = (index: number) => {
    const updated = addresses.filter((_, i) => i !== index);
    onChange(updated);
  };

  const handleFieldChange = (
    index: number,
    field: keyof AddressRecord,
    value: any,
  ) => {
    const updated = addresses.map((addr, i) => {
      if (i === index) {
        const next: AddressRecord = { ...addr, [field]: value };
        if (field === "locality") {
          next.city = value;
        } else if (field === "city") {
          next.locality = value;
        } else if (field === "admin_level_1") {
          next.state_province = value;
        } else if (field === "state_province") {
          next.admin_level_1 = value;
        }
        return next;
      }
      return addr;
    });
    onChange(updated);
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        width: "100%",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <label
          style={{
            fontSize: "12px",
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            gap: "6px",
            color: "var(--text-secondary, #475569)",
          }}
        >
          <MapPin size={14} style={{ color: "var(--accent, #2563eb)" }} />
          Addresses ({addresses.length})
        </label>
        {!disabled && (
          <button
            type="button"
            onClick={handleAddAddress}
            data-testid="add-address-button"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 8px",
              borderRadius: "var(--radius-sm, 6px)",
              background: "var(--accent-light, #eff6ff)",
              color: "var(--accent, #2563eb)",
              border: "1px solid var(--border-color, #e2e8f0)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Plus size={13} />
            Add Address
          </button>
        )}
      </div>

      {addresses.length === 0 ? (
        <div
          style={{
            padding: "16px",
            border: "1px dashed var(--border-color, #cbd5e1)",
            borderRadius: "var(--radius-md, 8px)",
            textAlign: "center",
            fontSize: "12px",
            color: "var(--text-muted, #94a3b8)",
          }}
        >
          No structured addresses entered. Click &ldquo;Add Address&rdquo; to
          add street, city, state, and country.
        </div>
      ) : (
        addresses.map((addr, index) => (
          <div
            key={index}
            data-testid={`address-card-${index}`}
            style={{
              padding: "12px",
              borderRadius: "var(--radius-md, 8px)",
              border: "1px solid var(--border-color, #e2e8f0)",
              background: addr.skip_address ? "var(--bg-muted, #f8fafc)" : "var(--bg-card, #ffffff)",
              opacity: addr.skip_address ? 0.75 : 1,
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              position: "relative",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderBottom: "1px solid var(--border-color, #f1f5f9)",
                paddingBottom: "6px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "var(--text-secondary, #475569)",
                  }}
                >
                  Address #{index + 1}
                </span>

                {index === 0 && onRecalculateAddress && (
                  <button
                    type="button"
                    data-testid="recalculate-address-btn"
                    disabled={disabled || isRecalculating}
                    onClick={() => onRecalculateAddress(index)}
                    title="Recalculate address from current coordinates"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "2px 8px",
                      fontSize: "11px",
                      fontWeight: 600,
                      borderRadius: "var(--radius-sm, 6px)",
                      background: "var(--accent-light, #eff6ff)",
                      color: "var(--accent, #2563eb)",
                      border: "1px solid #bfdbfe",
                      cursor: disabled || isRecalculating ? "not-allowed" : "pointer",
                      opacity: disabled || isRecalculating ? 0.6 : 1,
                    }}
                  >
                    <RefreshCw
                      size={11}
                      className={isRecalculating ? "animate-spin" : ""}
                    />
                    {isRecalculating ? "Recalculating..." : "Recalculate Address"}
                  </button>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                {/* Skip Address Checkbox (REQ-GEO-003, REQ-GEO-005) */}
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px",
                    fontSize: "11px",
                    color: "var(--text-muted, #64748b)",
                    cursor: disabled ? "not-allowed" : "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    data-testid={`skip-address-checkbox-${index}`}
                    disabled={disabled}
                    checked={Boolean(addr.skip_address)}
                    onChange={(e) =>
                      handleFieldChange(index, "skip_address", e.target.checked)
                    }
                  />
                  Skip Address / Not Available
                </label>

                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAddress(index)}
                    data-testid={`remove-address-button-${index}`}
                    title="Remove address"
                    style={{
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      padding: "2px",
                      color: "var(--danger, #ef4444)",
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Street input */}
            <div>
              <label
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  display: "block",
                  marginBottom: "4px",
                  color: "var(--text-secondary, #475569)",
                }}
              >
                Street Address
              </label>
              <input
                type="text"
                disabled={disabled || Boolean(addr.skip_address)}
                placeholder="e.g. 9035 Village Dr"
                maxLength={255}
                data-testid={`street-input-${index}`}
                value={addr.street || ""}
                onChange={(e) =>
                  handleFieldChange(index, "street", e.target.value)
                }
                style={{
                  width: "100%",
                  padding: "6px 10px",
                  borderRadius: "var(--radius-sm, 6px)",
                  border: "1px solid var(--border-color, #e2e8f0)",
                  background: "var(--bg-surface, #ffffff)",
                  color: "var(--text-primary, #0f172a)",
                  fontSize: "12px",
                }}
              />
            </div>

            {/* Postal Code & Locality (Town/City) Row */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "8px",
              }}
            >
              <div>
                <label
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    display: "block",
                    marginBottom: "4px",
                    color: "var(--text-secondary, #475569)",
                  }}
                >
                  Postal / ZIP Code
                </label>
                <input
                  type="text"
                  disabled={disabled || Boolean(addr.skip_address)}
                  placeholder="e.g. 95389"
                  maxLength={32}
                  data-testid={`postal-code-input-${index}`}
                  value={addr.postal_code || ""}
                  onChange={(e) =>
                    handleFieldChange(index, "postal_code", e.target.value)
                  }
                  style={{
                    width: "100%",
                    padding: "6px 10px",
                    borderRadius: "var(--radius-sm, 6px)",
                    border: "1px solid var(--border-color, #e2e8f0)",
                    background: "var(--bg-surface, #ffffff)",
                    color: "var(--text-primary, #0f172a)",
                    fontSize: "12px",
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    display: "block",
                    marginBottom: "4px",
                    color: "var(--text-secondary, #475569)",
                  }}
                >
                  Locality (Town/City)
                </label>
                <input
                  type="text"
                  disabled={disabled || Boolean(addr.skip_address)}
                  placeholder="e.g. Yosemite Valley"
                  maxLength={100}
                  data-testid={`locality-input-${index}`}
                  value={addr.locality || addr.city || ""}
                  onChange={(e) =>
                    handleFieldChange(index, "locality", e.target.value)
                  }
                  style={{
                    width: "100%",
                    padding: "6px 10px",
                    borderRadius: "var(--radius-sm, 6px)",
                    border: "1px solid var(--border-color, #e2e8f0)",
                    background: "var(--bg-surface, #ffffff)",
                    color: "var(--text-primary, #0f172a)",
                    fontSize: "12px",
                  }}
                />
              </div>
            </div>

            {/* Admin Level 2 (County/District) & Admin Level 1 (State/Province) Row */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "8px",
              }}
            >
              <div>
                <label
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    display: "block",
                    marginBottom: "4px",
                    color: "var(--text-secondary, #475569)",
                  }}
                >
                  Admin Level 2 (County/District)
                </label>
                <input
                  type="text"
                  disabled={disabled || Boolean(addr.skip_address)}
                  placeholder="e.g. Mariposa County"
                  maxLength={100}
                  data-testid={`admin-level-2-input-${index}`}
                  value={addr.admin_level_2 || ""}
                  onChange={(e) =>
                    handleFieldChange(index, "admin_level_2", e.target.value)
                  }
                  style={{
                    width: "100%",
                    padding: "6px 10px",
                    borderRadius: "var(--radius-sm, 6px)",
                    border: "1px solid var(--border-color, #e2e8f0)",
                    background: "var(--bg-surface, #ffffff)",
                    color: "var(--text-primary, #0f172a)",
                    fontSize: "12px",
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    fontSize: "11px",
                    fontWeight: 600,
                    display: "block",
                    marginBottom: "4px",
                    color: "var(--text-secondary, #475569)",
                  }}
                >
                  Admin Level 1 (State/Province)
                </label>
                <input
                  type="text"
                  disabled={disabled || Boolean(addr.skip_address)}
                  placeholder="e.g. CA or California"
                  maxLength={100}
                  data-testid={`admin-level-1-input-${index}`}
                  value={addr.admin_level_1 || addr.state_province || ""}
                  onChange={(e) =>
                    handleFieldChange(index, "admin_level_1", e.target.value)
                  }
                  style={{
                    width: "100%",
                    padding: "6px 10px",
                    borderRadius: "var(--radius-sm, 6px)",
                    border: "1px solid var(--border-color, #e2e8f0)",
                    background: "var(--bg-surface, #ffffff)",
                    color: "var(--text-primary, #0f172a)",
                    fontSize: "12px",
                  }}
                />
              </div>
            </div>

            {/* Country Row */}
            <div>
              <label
                style={{
                  fontSize: "11px",
                  fontWeight: 600,
                  display: "block",
                  marginBottom: "4px",
                  color: "var(--text-secondary, #475569)",
                }}
              >
                Country <span style={{ color: "var(--danger, #ef4444)" }}>*</span>
              </label>
              <input
                type="text"
                required
                disabled={disabled || Boolean(addr.skip_address)}
                placeholder="e.g. United States or US"
                maxLength={100}
                data-testid={`country-input-${index}`}
                value={addr.country || ""}
                onChange={(e) =>
                  handleFieldChange(index, "country", e.target.value)
                }
                style={{
                  width: "100%",
                  padding: "6px 10px",
                  borderRadius: "var(--radius-sm, 6px)",
                  border: !addr.country?.trim() && !addr.skip_address
                    ? "1px solid var(--warning, #f59e0b)"
                    : "1px solid var(--border-color, #e2e8f0)",
                  background: "var(--bg-surface, #ffffff)",
                  color: "var(--text-primary, #0f172a)",
                  fontSize: "12px",
                }}
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
};
