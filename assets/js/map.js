/* SOFTM-naver-map-adapter 시작: Leaflet 어댑터를 네이버 Maps JavaScript API v3로 교체 (2026-09-01) */
(() => {
  function createCareMap(elementId, { onSelect, onMove } = {}) {
    const container = document.getElementById(elementId);
    if (!container) throw new Error("지도 영역을 찾을 수 없습니다.");

    if (window.CARE_NAVER_MAP_STATUS?.authenticationFailed) {
      showMapError(container, "authentication");
      return createFallbackMap();
    }

    if (!window.naver?.maps) {
      showMapError(container, "load");
      return createFallbackMap();
    }

    const maps = window.naver.maps;
    const map = new maps.Map(container, {
      center: new maps.LatLng(37.5484, 127.0822),
      zoom: 14,
      minZoom: 11,
      maxZoom: 19,
      scrollWheel: true,
      zoomControl: true,
      zoomControlOptions: { position: maps.Position.RIGHT_BOTTOM }
    });

    const markers = new Map();
    let currentFacilities = [];
    let hasCompletedInitialIdle = false;
    let suppressMoveEventsUntil = 0;

    maps.Event.addListener(map, "idle", () => {
      if (!hasCompletedInitialIdle) {
        hasCompletedInitialIdle = true;
        return;
      }
      if (Date.now() < suppressMoveEventsUntil) return;
      onMove?.();
    });

    window.addEventListener("care:naver-map-auth-failure", () => {
      markers.forEach((marker) => marker.setMap(null));
      markers.clear();
      showMapError(container, "authentication");
    }, { once: true });

    function markerIcon(rank, isTop, isSelected) {
      const classes = ["care-marker"];
      if (isTop) classes.push("is-top");
      if (isSelected) classes.push("is-selected");
      return {
        content: `<div class="care-marker-wrap"><div class="${classes.join(" ")}"><span>${rank}</span></div></div>`,
        size: new maps.Size(48, 48),
        anchor: new maps.Point(24, 48)
      };
    }

    function update(facilities, selectedId) {
      currentFacilities = facilities;
      const activeIds = new Set(facilities.map((facility) => facility.id));

      markers.forEach((marker, id) => {
        if (!activeIds.has(id)) {
          marker.setMap(null);
          markers.delete(id);
        }
      });

      facilities.forEach((facility, index) => {
        const position = new maps.LatLng(facility.lat, facility.lng);
        const icon = markerIcon(index + 1, index === 0, facility.id === selectedId);
        let marker = markers.get(facility.id);

        if (!marker) {
          marker = new maps.Marker({
            position,
            map,
            icon,
            title: facility.name,
            clickable: true
          });
          maps.Event.addListener(marker, "click", () => onSelect?.(facility.id));
          markers.set(facility.id, marker);
          return;
        }

        marker.setPosition(position);
        marker.setIcon(icon);
        marker.setTitle(facility.name);
      });
    }

    function fit(facilities = currentFacilities) {
      if (!facilities.length) return;
      suppressMoveEvents();

      if (facilities.length === 1) {
        map.setCenter(new maps.LatLng(facilities[0].lat, facilities[0].lng));
        map.setZoom(16);
        return;
      }

      const bounds = new maps.LatLngBounds();
      facilities.forEach((facility) => bounds.extend(new maps.LatLng(facility.lat, facility.lng)));
      map.fitBounds(bounds, { top: 70, right: 60, bottom: 170, left: 60 });
      if (map.getZoom() > 14) map.setZoom(14);
    }

    function focus(facility, zoom = 16) {
      if (!facility) return;
      suppressMoveEvents();
      map.setCenter(new maps.LatLng(facility.lat, facility.lng));
      map.setZoom(zoom);
    }

    function invalidate() {
      const center = map.getCenter();
      maps.Event.trigger(map, "resize");
      map.setCenter(center);
    }

    function getBounds() {
      const bounds = map.getBounds();
      if (!bounds?.hasLatLng) return null;
      return {
        contains([lat, lng]) {
          return bounds.hasLatLng(new maps.LatLng(lat, lng));
        }
      };
    }

    function suppressMoveEvents() {
      suppressMoveEventsUntil = Date.now() + 800;
    }

    return { update, fit, focus, invalidate, getBounds };
  }

  function showMapError(container, reason) {
    const isFile = window.location.protocol === "file:";
    const allowedUrl = isFile
      ? "http://localhost"
      : `${window.location.protocol}//${window.location.hostname}`;
    const message = reason === "authentication"
      ? `네이버 클라우드 콘솔의 Web 서비스 URL에 ${allowedUrl} 주소를 등록한 뒤 다시 열어주세요.`
      : isFile
        ? "파일을 직접 열지 말고 npm run serve 실행 후 http://localhost:4173에서 접속해 주세요."
        : "인터넷 연결을 확인한 뒤 페이지를 새로고침해 주세요.";

    container.innerHTML = `<div class="care-map-error" role="alert"><strong>네이버 지도를 불러오지 못했어요</strong><p>${message}</p><small>센터 목록과 공단 평가정보는 계속 확인할 수 있습니다.</small></div>`;
  }

  function createFallbackMap() {
    return {
      update() {},
      fit() {},
      focus() {},
      invalidate() {},
      getBounds() { return null; }
    };
  }

  globalThis.CARE_MAP = Object.freeze({ createCareMap });
})();
/* SOFTM-naver-map-adapter 끝: 기존 검색·선택·지도영역 필터 계약을 네이버 지도에서 유지 (2026-09-01) */
