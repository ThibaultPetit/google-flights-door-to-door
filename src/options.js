const STORAGE_KEY = "d2dTransfers";
const rows = document.getElementById("transfer-rows");
const message = document.getElementById("message");

chrome.storage.sync.get(STORAGE_KEY, (result) => {
  render(result[STORAGE_KEY] || window.D2D_DEFAULT_TRANSFERS);
});

document.getElementById("add-row").addEventListener("click", () => {
  addRow("", 30, 10, "Airport to city center");
});

document.getElementById("reset").addEventListener("click", () => {
  render(window.D2D_DEFAULT_TRANSFERS);
  save();
});

document.getElementById("save").addEventListener("click", save);

function render(transfers) {
  rows.innerHTML = "";
  Object.entries(transfers)
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([airport, transfer]) => {
      addRow(airport, transfer.minutes, transfer.price, transfer.label);
    });
}

function addRow(airport, minutes, price, label) {
  const row = document.createElement("tr");
  row.innerHTML = `
    <td><input data-field="airport" maxlength="3" value="${escapeHtml(airport)}"></td>
    <td><input data-field="minutes" type="number" min="0" step="1" value="${Number(minutes) || 0}"></td>
    <td><input data-field="price" type="number" min="0" step="1" value="${Number(price) || 0}"></td>
    <td><input data-field="label" value="${escapeHtml(label || "")}"></td>
    <td><button type="button" data-remove>Remove</button></td>
  `;
  row.querySelector("[data-remove]").addEventListener("click", () => row.remove());
  rows.append(row);
}

function save() {
  const transfers = {};
  rows.querySelectorAll("tr").forEach((row) => {
    const airport = row.querySelector('[data-field="airport"]').value.trim().toUpperCase();
    const minutes = Number(row.querySelector('[data-field="minutes"]').value);
    const price = Number(row.querySelector('[data-field="price"]').value);
    const label = row.querySelector('[data-field="label"]').value.trim();
    if (!/^[A-Z]{3}$/.test(airport) || !Number.isFinite(minutes) || !Number.isFinite(price)) return;
    transfers[airport] = {
      minutes: Math.max(0, Math.round(minutes)),
      price: Math.max(0, Math.round(price)),
      label: label || `${airport} to city center`
    };
  });

  chrome.storage.sync.set({ [STORAGE_KEY]: transfers }, () => {
    message.textContent = "Saved.";
    window.setTimeout(() => {
      message.textContent = "";
    }, 1800);
  });
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
