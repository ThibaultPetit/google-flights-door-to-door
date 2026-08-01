(function () {
  const STORAGE_KEY = "d2dTransfers";
  const ROUTE_RE = /\b([A-Z]{3})\s*[\u2013-]\s*([A-Z]{3})\b/;
  const PRICE_RE = /(?:€|\u20ac|\$|£)\s?\d+|\d+\s?(?:€|\u20ac|\$|£)/;
  const TIME_RANGE_RE = /\b\d{1,2}:\d{2}\s*[\u2013-]\s*\d{1,2}:\d{2}\b/;

  const defaultTransfers = { ...(window.D2D_DEFAULT_TRANSFERS || {}) };
  let transfers = { ...defaultTransfers };
  let scheduled = false;

  document.documentElement.dataset.d2dExtensionLoaded = "true";

  chrome.storage.sync.get(STORAGE_KEY, (result) => {
    transfers = mergeTransfers(result[STORAGE_KEY]);
    scheduleScan();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync" || !changes[STORAGE_KEY]) return;
    transfers = mergeTransfers(changes[STORAGE_KEY].newValue);
    resetBadges();
    scheduleScan();
  });

  new MutationObserver(scheduleScan).observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      enhanceFlightRows();
    });
  }

  function enhanceFlightRows() {
    findRouteNodes().forEach((routeNode) => {
      const routeMatch = textOf(routeNode).match(ROUTE_RE);
      if (!routeMatch) return;

      const arrivalAirport = routeMatch[2];
      const transfer = transfers[arrivalAirport];
      if (!transfer) return;

      const row = findFlightRow(routeNode);
      if (!row || row.dataset.d2dEnhanced === arrivalAirport) return;

      const timeNode = findSmallestTextNode(row, TIME_RANGE_RE, {
        preferLeft: true,
        maxTextLength: 80
      });
      const priceNode = findPriceNode(row);
      if (!timeNode || !priceNode) return;

      row.dataset.d2dEnhanced = arrivalAirport;
      row.classList.add("d2d-row-highlight");
      addTimeBadge(timeNode, transfer);
      addPriceBadge(priceNode, transfer);
    });
  }

  function findRouteNodes() {
    return uniqueElements([...document.querySelectorAll("span, div")]
      .filter((node) => {
        const text = textOf(node);
        if (!ROUTE_RE.test(text)) return false;
        if (text.length > 40) return false;
        return !node.closest(".d2d-route-adjustment, .d2d-price-adjustment, .d2d-total-adjustment");
      }));
  }

  function findFlightRow(routeNode) {
    const listItem = routeNode.closest("li");
    if (isFlightRow(listItem)) return listItem;

    let current = routeNode;
    for (let depth = 0; current && depth < 10; depth += 1) {
      if (isFlightRow(current)) return current;
      current = current.parentElement;
    }
    return null;
  }

  function isFlightRow(node) {
    if (!node) return false;
    const rect = node.getBoundingClientRect();
    const text = textOf(node);
    return (
      rect.width > 450 &&
      rect.height >= 35 &&
      rect.height <= 180 &&
      ROUTE_RE.test(text) &&
      TIME_RANGE_RE.test(text) &&
      PRICE_RE.test(text) &&
      !/train|trains|hauptbahnhof|st pancras/i.test(text)
    );
  }

  function findSmallestTextNode(root, regex, options = {}) {
    const candidates = [...root.querySelectorAll("span, div")]
      .map((node) => ({ node, text: textOf(node), rect: node.getBoundingClientRect() }))
      .filter(({ node, text, rect }) => {
        if (!text || !regex.test(text)) return false;
        if (options.maxTextLength && text.length > options.maxTextLength) return false;
        if (rect.width <= 0 || rect.height <= 0) return false;
        return !node.closest(".d2d-route-adjustment, .d2d-price-adjustment, .d2d-total-adjustment");
      });

    if (!candidates.length) return null;

    candidates.sort((a, b) => {
      if (options.preferLeft && Math.abs(a.rect.left - b.rect.left) > 8) {
        return a.rect.left - b.rect.left;
      }
      return a.text.length - b.text.length;
    });

    return candidates[0].node;
  }

  function findPriceNode(row) {
    const candidates = [...row.querySelectorAll("span, div")]
      .map((node) => ({ node, text: textOf(node), rect: node.getBoundingClientRect() }))
      .filter(({ node, text, rect }) => {
        if (!PRICE_RE.test(text)) return false;
        if (text.length > 60) return false;
        if (rect.width <= 0 || rect.height <= 0) return false;
        return !node.closest(".d2d-route-adjustment, .d2d-price-adjustment, .d2d-total-adjustment");
      });

    if (!candidates.length) return null;
    candidates.sort((a, b) => b.rect.left - a.rect.left || a.text.length - b.text.length);
    return candidates[0].node;
  }

  function addTimeBadge(timeNode, transfer) {
    const badge = document.createElement("span");
    badge.className = "d2d-route-adjustment";
    badge.title = transfer.label || "Airport transfer to city center";
    badge.textContent = `+${transfer.minutes}min`;
    timeNode.insertAdjacentElement("afterend", badge);
  }

  function addPriceBadge(priceNode, transfer) {
    const basePrice = parsePrice(priceNode.textContent);
    const badge = document.createElement("span");
    badge.className = "d2d-price-adjustment";
    badge.title = transfer.label || "Airport transfer to city center";
    badge.textContent = `+${transfer.price}\u20ac`;
    priceNode.insertAdjacentElement("afterend", badge);

    if (basePrice !== null) {
      const total = document.createElement("span");
      total.className = "d2d-total-adjustment";
      total.textContent = `${basePrice + transfer.price}\u20ac door to door`;
      badge.insertAdjacentElement("afterend", total);
    }
  }

  function resetBadges() {
    document.querySelectorAll("[data-d2d-enhanced]").forEach((node) => {
      node.removeAttribute("data-d2d-enhanced");
      node.classList.remove("d2d-row-highlight");
    });
    document.querySelectorAll(".d2d-route-adjustment, .d2d-price-adjustment, .d2d-total-adjustment")
      .forEach((badge) => badge.remove());
  }

  function parsePrice(text) {
    const normalized = text.replace(/[^\d.,]/g, "").replace(",", ".");
    const value = Number.parseFloat(normalized);
    return Number.isFinite(value) ? Math.round(value) : null;
  }

  function normalizeTransfers(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const normalized = {};
    Object.entries(value).forEach(([airport, transfer]) => {
      const code = airport.trim().toUpperCase();
      const minutes = Number(transfer && transfer.minutes);
      const price = Number(transfer && transfer.price);
      if (!/^[A-Z]{3}$/.test(code) || !Number.isFinite(minutes) || !Number.isFinite(price)) return;
      normalized[code] = {
        minutes: Math.max(0, Math.round(minutes)),
        price: Math.max(0, Math.round(price)),
        label: String((transfer && transfer.label) || `${code} to city center`)
      };
    });
    return normalized;
  }

  function mergeTransfers(value) {
    return {
      ...defaultTransfers,
      ...(normalizeTransfers(value) || {})
    };
  }

  function textOf(node) {
    return ((node && (node.innerText || node.textContent)) || "").replace(/\s+/g, " ").trim();
  }

  function uniqueElements(elements) {
    return [...new Set(elements)];
  }
})();
