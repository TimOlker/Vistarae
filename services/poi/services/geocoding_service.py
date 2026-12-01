# Copyright (c) 2026 Tim Olker
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# SPDX-License-Identifier: Apache-2.0

"""Intelligent geocoding and boundary-aware addressing service (T-030, T-031).

Enforces:
- PostGIS geocoding_cache SHA-256 pre-check (REQ-EXT-022, REQ-EXT-027)
- 1 request per second rate limiting for OpenStreetMap Nominatim (REQ-EXT-023)
- Custom User-Agent: VistaraeTravelEngine/1.0
- Reverse geocoding fallback for missing street/administrative components (REQ-EXT-024)
- Trans-boundary multi-address generation (REQ-EXT-025)
- Standard English ISO 3166-1 country normalization (REQ-EXT-026)
"""

from __future__ import annotations

import hashlib
import json
import logging
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from vistarae_core.adapters.geocoding.rate_limiter import TokenBucketRateLimiter
from vistarae_core.domain.entities import GeocodingCacheEntry
from vistarae_core.domain.value_objects import AddressRecord
from vistarae_core.ports.repositories import IGeocodingCacheRepository
from vistarae_core.schemas.scraping import (
    ReverseGeocodeResponse as ScrapingReverseGeocodeResponse,
)
from vistarae_core.services.address_normalizer import AddressNormalizer

from services.poi.services.enhanced_location_resolver import EnhancedLocationResolver
from services.poi.services.geocode_service import ReverseGeocodeService

logger = logging.getLogger("vistarae.geocoding")

NOMINATIM_RATE_LIMITER = TokenBucketRateLimiter(rate_per_second=1.0, capacity=1.0)
CUSTOM_USER_AGENT = "VistaraeTravelEngine/1.0"


def compute_query_hash(query: str) -> str:
    """Computes normalized SHA-256 hash of address query string (REQ-EXT-022)."""
    norm = query.strip().lower()
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


class GeocodingService:
    """Provides cached, rate-limited forward and reverse geocoding."""

    def __init__(
        self,
        cache_repo: IGeocodingCacheRepository,
        rate_limiter: TokenBucketRateLimiter | None = None,
        http_client: httpx.AsyncClient | None = None,
        timeout_seconds: float = 3.0,
    ) -> None:
        """Initializes the geocoding service.

        Args:
            cache_repo: Persistent geocache database repository.
            rate_limiter: Token bucket rate limiter (defaults to 1 req/sec).
            http_client: Optional httpx.AsyncClient for testing.
            timeout_seconds: HTTP request timeout ceiling.
        """
        self._cache_repo = cache_repo
        self._rate_limiter = rate_limiter or NOMINATIM_RATE_LIMITER
        self._client = http_client
        self._timeout_seconds = timeout_seconds
        self._reverse_service = ReverseGeocodeService(
            cache_repo=cache_repo,
            rate_limiter=self._rate_limiter,
            http_client=http_client,
            timeout_seconds=timeout_seconds,
        )
        self._enhanced_resolver = EnhancedLocationResolver(
            http_client=http_client,
            timeout_seconds=timeout_seconds,
        )

    async def geocode(
        self,
        query: str,
        transboundary_hints: str | None = None,
        country_hint: str | None = None,
    ) -> tuple[float | None, float | None, list[AddressRecord], bool]:
        """Geocodes a destination name or address query string.

        Args:
            query: Location query string.
            transboundary_hints: Optional text hints indicating multiple traversed divisions.
            country_hint: Optional country hint to aid disambiguation.

        Returns:
            Tuple of (latitude, longitude, list of AddressRecords, is_cached_bool).
        """
        if not query.strip():
            return None, None, [], False

        # Extract country hint from query if not explicitly passed (e.g. "Barakesh, Yemen")
        inferred_country = country_hint
        if not inferred_country and "," in query:
            parts = [p.strip() for p in query.split(",") if p.strip()]
            if len(parts) >= 2:
                inferred_country = parts[-1]

        query_hash = compute_query_hash(query)

        # 1. Pre-check PostGIS geocoding_cache (REQ-EXT-022, REQ-EXT-027)
        cached_entry = await self._cache_repo.get(query_hash)
        if cached_entry is not None and cached_entry.status == "SUCCESS":
            logger.info("MSG ->| Geocache forward hit for hash=%s", query_hash)
            try:
                data = json.loads(cached_entry.formatted_address)
                lat = cached_entry.lat
                lon = cached_entry.lon
                raw_addrs = data.get("addresses", [])
                addresses = [AddressRecord(**a) for a in raw_addrs]
                cached_res_name = data.get("resolved_name")
                if cached_res_name and addresses:
                    if addresses[0].raw_geocoding is None:
                        addresses[0].raw_geocoding = {}
                    addresses[0].raw_geocoding["resolved_name"] = cached_res_name
                return lat, lon, addresses, True
            except Exception as exc:
                logger.warning("Could not deserialize cached geocoding entry: %s", exc)

        # 2. Acquire token for 1 req/sec Nominatim rate limit (REQ-EXT-023)
        await self._rate_limiter.acquire()

        # 3. Perform outbound HTTP request to OpenStreetMap Nominatim search
        url = "https://nominatim.openstreetmap.org/search"
        params = {
            "q": query.strip(),
            "format": "jsonv2",
            "addressdetails": 1,
            "limit": 1,
            "accept-language": "en",
        }
        headers = {
            "User-Agent": CUSTOM_USER_AGENT,
            "Accept": "application/json",
            "Accept-Language": "en",
        }

        logger.info("MSG   |-> Nominatim forward geocode query='%s'", query)

        lat: float | None = None
        lon: float | None = None
        base_address: AddressRecord | None = None
        resolved_canonical_name: str | None = None

        try:
            if self._client is not None:
                resp = await self._client.get(
                    url, params=params, headers=headers, timeout=self._timeout_seconds
                )
            else:
                async with httpx.AsyncClient() as client:
                    resp = await client.get(
                        url, params=params, headers=headers, timeout=self._timeout_seconds
                    )

            logger.info("MSG   |<- Nominatim response status=%d", resp.status_code)

            if resp.status_code == 200:
                results = resp.json()
                if results and len(results) > 0:
                    first = results[0]
                    lat = float(first["lat"])
                    lon = float(first["lon"])
                    parsed = AddressNormalizer.parse_nominatim_iso_address(first)
                    base_address = AddressNormalizer.normalize_address(
                        AddressRecord(
                            street=parsed["street_address"],
                            city=parsed["locality"],
                            state_province=parsed["admin_level_1"],
                            country=parsed["country"],
                            postal_code=parsed["postal_code"],
                            country_code=parsed["country_code"],
                            admin_level_1=parsed["admin_level_1"],
                            admin_level_2=parsed["admin_level_2"],
                            locality=parsed["locality"],
                            raw_geocoding=first,
                        )
                    )
        except Exception as exc:
            logger.warning("MSG   |<- Nominatim search request failed: %s", exc)

        # 3b. Enhanced location resolution fallback if Nominatim missed (Wikipedia, Wikidata, Gemini)
        if lat is None or lon is None:
            logger.info(
                "MSG   |-> Nominatim miss for query='%s'; attempting enhanced location resolution",
                query,
            )
            try:
                candidates = await self._enhanced_resolver.resolve_canonical_poi(
                    query, country_hint=inferred_country
                )
                for cand in candidates:
                    if cand.latitude is not None and cand.longitude is not None:
                        lat = cand.latitude
                        lon = cand.longitude
                        resolved_canonical_name = cand.canonical_name
                        try:
                            rev = await self._reverse_service.reverse_geocode(lat, lon)
                            rev_cc = rev.country_code
                            if not rev_cc and rev.country:
                                mapped = AddressNormalizer.country_to_iso_code(rev.country)
                                if mapped != "XX":
                                    rev_cc = mapped
                            base_address = AddressNormalizer.normalize_address(
                                AddressRecord(
                                    street=rev.street,
                                    city=rev.city,
                                    state_province=rev.state_province,
                                    country=rev.country,
                                    postal_code=rev.postal_code,
                                    country_code=rev_cc,
                                    admin_level_1=rev.state_province,
                                    admin_level_2=rev.city,
                                    locality=rev.city,
                                    raw_geocoding={
                                        "resolved_name": cand.canonical_name,
                                        "source": cand.source,
                                    },
                                )
                            )
                        except Exception as rev_err:
                            logger.debug("Reverse geocode for candidate failed: %s", rev_err)
                        break
                    elif (
                        cand.canonical_name
                        and cand.canonical_name.strip().lower() != query.strip().lower()
                    ):
                        await self._rate_limiter.acquire()
                        sub_q = (
                            f"{cand.canonical_name}, {cand.country}"
                            if cand.country
                            else cand.canonical_name
                        )
                        logger.info(
                            "MSG   |-> Re-querying Nominatim with canonical name: '%s'", sub_q
                        )
                        sub_params = {**params, "q": sub_q}
                        try:
                            if self._client is not None:
                                sub_resp = await self._client.get(
                                    url,
                                    params=sub_params,
                                    headers=headers,
                                    timeout=self._timeout_seconds,
                                )
                            else:
                                async with httpx.AsyncClient() as client:
                                    sub_resp = await client.get(
                                        url,
                                        params=sub_params,
                                        headers=headers,
                                        timeout=self._timeout_seconds,
                                    )
                            if sub_resp.status_code == 200:
                                sub_results = sub_resp.json()
                                if sub_results and len(sub_results) > 0:
                                    first = sub_results[0]
                                    lat = float(first["lat"])
                                    lon = float(first["lon"])
                                    parsed = AddressNormalizer.parse_nominatim_iso_address(first)
                                    first["resolved_name"] = cand.canonical_name
                                    first["source"] = cand.source
                                    resolved_canonical_name = cand.canonical_name
                                    base_address = AddressNormalizer.normalize_address(
                                        AddressRecord(
                                            street=parsed["street_address"],
                                            city=parsed["locality"],
                                            state_province=parsed["admin_level_1"],
                                            country=parsed["country"],
                                            postal_code=parsed["postal_code"],
                                            country_code=parsed["country_code"],
                                            admin_level_1=parsed["admin_level_1"],
                                            admin_level_2=parsed["admin_level_2"],
                                            locality=parsed["locality"],
                                            raw_geocoding=first,
                                        )
                                    )
                                    break
                        except Exception as sub_err:
                            logger.debug(
                                "Nominatim canonical query '%s' failed: %s", sub_q, sub_err
                            )
            except Exception as res_err:
                logger.warning("Enhanced location resolution failed for '%s': %s", query, res_err)

        # 4. Reverse geocoding fallback for missing street/administrative components (REQ-EXT-024)
        if lat is not None and lon is not None and (not base_address or not base_address.country):
            try:
                rev = await self._reverse_service.reverse_geocode(lat, lon)
                raw_geo = base_address.raw_geocoding if base_address else {}
                if resolved_canonical_name:
                    raw_geo = raw_geo or {}
                    raw_geo["resolved_name"] = resolved_canonical_name
                rev_cc = rev.country_code
                if not rev_cc and rev.country:
                    mapped = AddressNormalizer.country_to_iso_code(rev.country)
                    if mapped != "XX":
                        rev_cc = mapped
                base_address = AddressNormalizer.normalize_address(
                    AddressRecord(
                        street=rev.street,
                        city=rev.city,
                        state_province=rev.state_province,
                        country=rev.country,
                        postal_code=rev.postal_code,
                        country_code=rev_cc,
                        admin_level_1=rev.state_province,
                        admin_level_2=rev.city,
                        locality=rev.city,
                        raw_geocoding=raw_geo,
                    )
                )
            except Exception as exc:
                logger.warning("Reverse geocode fallback failed: %s", exc)

        # 5. Trans-boundary multi-address expansion (REQ-EXT-025, REQ-EXT-026)
        division_source = transboundary_hints or query
        if base_address:
            addresses = AddressNormalizer.expand_transboundary_addresses(
                division_source, base_address=base_address
            )
        else:
            addresses = AddressNormalizer.expand_transboundary_addresses(division_source)

        if resolved_canonical_name and addresses:
            for a in addresses:
                if not a.raw_geocoding:
                    a.raw_geocoding = {}
                a.raw_geocoding["resolved_name"] = resolved_canonical_name

        # 6. Cache result (positive or negative) with TTL (REQ-EXT-022, REQ-EXT-027)
        now = datetime.now(UTC)
        if lat is not None and lon is not None and addresses:
            cache_payload: dict[str, Any] = {
                "addresses": [a.model_dump() for a in addresses],
            }
            if resolved_canonical_name:
                cache_payload["resolved_name"] = resolved_canonical_name

            entry = GeocodingCacheEntry(
                query_hash=query_hash,
                lat=round(lat, 5),
                lon=round(lon, 5),
                formatted_address=json.dumps(cache_payload),
                status="SUCCESS",
                created_at=now,
                expires_at=now + timedelta(days=90),
            )
            await self._cache_repo.set(entry)

            # If resolved canonical name is distinct from query, cache under canonical hash too
            if (
                resolved_canonical_name
                and resolved_canonical_name.strip().lower() != query.strip().lower()
            ):
                canonical_hash = compute_query_hash(resolved_canonical_name)
                canonical_entry = GeocodingCacheEntry(
                    query_hash=canonical_hash,
                    lat=round(lat, 5),
                    lon=round(lon, 5),
                    formatted_address=json.dumps(cache_payload),
                    status="SUCCESS",
                    created_at=now,
                    expires_at=now + timedelta(days=90),
                )
                await self._cache_repo.set(canonical_entry)
        else:
            # Negative caching: cache NOT_FOUND with 30-day TTL to avoid re-querying Nominatim for non-existent POIs
            entry = GeocodingCacheEntry(
                query_hash=query_hash,
                lat=0.0,
                lon=0.0,
                formatted_address=json.dumps({"addresses": []}),
                status="NOT_FOUND",
                created_at=now,
                expires_at=now + timedelta(days=30),
            )
            await self._cache_repo.set(entry)

        return lat, lon, addresses, False

    async def reverse_geocode(self, lat: float, lng: float) -> list[AddressRecord]:
        """Reverse geocodes coordinates into normalized AddressRecords."""
        resp = await self._reverse_service.reverse_geocode(lat, lng)
        rec = AddressNormalizer.normalize_address(
            AddressRecord(
                street=resp.street,
                city=resp.city,
                state_province=resp.state_province,
                country=resp.country,
                postal_code=resp.postal_code,
            )
        )
        return [rec]

    async def reverse_geocode_structured(
        self, lat: float, lng: float
    ) -> ScrapingReverseGeocodeResponse:
        """Reverse geocodes coordinates returning full structured details."""
        resp = await self._reverse_service.reverse_geocode(lat, lng)
        rec = AddressNormalizer.normalize_address(
            AddressRecord(
                street=resp.street,
                city=resp.city,
                state_province=resp.state_province,
                country=resp.country,
                postal_code=resp.postal_code,
            )
        )
        norm_country = rec.country or "Unknown"
        country_code = AddressNormalizer.country_to_iso_code(norm_country)

        parts: list[str] = []
        if rec.street:
            parts.append(rec.street)
        if rec.postal_code and rec.city:
            parts.append(f"{rec.postal_code} {rec.city}")
        elif rec.city:
            parts.append(rec.city)
        if rec.state_province and rec.state_province != rec.city:
            parts.append(rec.state_province)
        if norm_country != "Unknown":
            parts.append(norm_country)

        formatted = ", ".join(parts) if parts else norm_country

        return ScrapingReverseGeocodeResponse(
            formatted_address=formatted,
            country=norm_country,
            country_code=country_code,
            city=rec.city,
            postcode=rec.postal_code,
            addresses=[rec],
        )
