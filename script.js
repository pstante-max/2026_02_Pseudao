const seedInput = document.getElementById("seedInput");
const seedButton = document.getElementById("seedButton");
const seedStatus = document.getElementById("seedStatus");
const mappingTableBody = document.querySelector("#mappingTable tbody");
const tableInput = document.getElementById("tableInput");
const tableOutput = document.getElementById("tableOutput");
const columnSelect = document.getElementById("columnSelect");
const analyzeButton = document.getElementById("analyzeButton");
const processButton = document.getElementById("processButton");
const processStatus = document.getElementById("processStatus");
const hasHeaderCheckbox = document.getElementById("hasHeader");

const unknownDialog = document.getElementById("unknownDialog");
const unknownForm = document.getElementById("unknownForm");
const unknownValue = document.getElementById("unknownValue");
const existingBlock = document.getElementById("existingBlock");
const existingValue = document.getElementById("existingValue");
const newBlock = document.getElementById("newBlock");
const counterpartValue = document.getElementById("counterpartValue");
const counterpartLabel = document.getElementById("counterpartLabel");
const cancelDialog = document.getElementById("cancelDialog");

const surnameMap = new Map();
const initialsMap = new Map();
const idMap = new Map();
let idCounter = 1;

const normalize = (value) => value.trim();

const generateId = () => {
  const id = `LK${String(idCounter).padStart(3, "0")}`;
  idCounter += 1;
  return id;
};

const registerPair = (surname, initials, idOverride = null) => {
  const normalizedSurname = normalize(surname);
  const normalizedInitials = normalize(initials);
  if (!normalizedSurname || !normalizedInitials) {
    return null;
  }

  let id = idOverride || surnameMap.get(normalizedSurname) || initialsMap.get(normalizedInitials);
  if (!id) {
    id = generateId();
  }

  surnameMap.set(normalizedSurname, id);
  initialsMap.set(normalizedInitials, id);
  idMap.set(id, { surname: normalizedSurname, initials: normalizedInitials });
  return id;
};

const renderMappingTable = () => {
  mappingTableBody.innerHTML = "";
  const rows = Array.from(idMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  rows.forEach(([id, entry]) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${id}</td>
      <td>${entry.surname}</td>
      <td>${entry.initials}</td>
    `;
    mappingTableBody.appendChild(row);
  });
};

const seedFromInput = () => {
  const lines = seedInput.value.split(/\r?\n/).filter(Boolean);
  let added = 0;
  lines.forEach((line) => {
    const [surname, initials] = line.split(/[,;\t]/).map((part) => part.trim());
    if (surname && initials) {
      registerPair(surname, initials);
      added += 1;
    }
  });
  seedStatus.textContent = added
    ? `${added} Zuordnung(en) geladen.`
    : "Keine neuen Zuordnungen gefunden.";
  renderMappingTable();
};

const detectDelimiter = (line) => {
  if (line.includes("\t")) return "\t";
  if (line.includes(";")) return ";";
  return ",";
};

const updateColumnOptions = () => {
  const lines = tableInput.value.split(/\r?\n/).filter(Boolean);
  if (!lines.length) {
    columnSelect.innerHTML = "";
    return;
  }
  const delimiter = detectDelimiter(lines[0]);
  const columns = lines[0].split(delimiter);
  columnSelect.innerHTML = "";
  columns.forEach((value, index) => {
    const option = document.createElement("option");
    const label = hasHeaderCheckbox.checked ? value.trim() || `Spalte ${index + 1}` : `Spalte ${index + 1}`;
    option.value = String(index);
    option.textContent = label;
    columnSelect.appendChild(option);
  });
};

const resetDialog = () => {
  unknownForm.reset();
  existingBlock.classList.add("hidden");
  newBlock.classList.add("hidden");
  existingValue.value = "";
  counterpartValue.value = "";
};

const showUnknownDialog = (value) =>
  new Promise((resolve, reject) => {
    resetDialog();
    unknownValue.textContent = `Eintrag: ${value}`;
    unknownDialog.showModal();

    const onCancel = () => {
      cleanup();
      reject(new Error("Dialog abgebrochen"));
    };

    const onSubmit = (event) => {
      event.preventDefault();
      const formData = new FormData(unknownForm);
      const entryType = formData.get("entryType");
      const linkMode = formData.get("linkMode");
      const existing = normalize(existingValue.value);
      const counterpart = normalize(counterpartValue.value);
      if (linkMode === "existing" && !existing) {
        alert("Bitte einen vorhandenen Nachnamen oder ein Kürzel eingeben.");
        return;
      }
      if (linkMode === "new" && !counterpart) {
        alert("Bitte das Gegenstück ergänzen.");
        return;
      }
      cleanup();
      resolve({ entryType, linkMode, existing, counterpart });
    };

    const cleanup = () => {
      unknownDialog.close();
      cancelDialog.removeEventListener("click", onCancel);
      unknownForm.removeEventListener("submit", onSubmit);
    };

    cancelDialog.addEventListener("click", onCancel);
    unknownForm.addEventListener("submit", onSubmit);
  });

const getIdForValue = async (value) => {
  const trimmed = normalize(value);
  if (!trimmed) return "";
  if (surnameMap.has(trimmed)) return surnameMap.get(trimmed);
  if (initialsMap.has(trimmed)) return initialsMap.get(trimmed);

  const { entryType, linkMode, existing, counterpart } = await showUnknownDialog(trimmed);
  if (linkMode === "existing") {
    const knownId = surnameMap.get(existing) || initialsMap.get(existing);
    if (!knownId) {
      alert("Der angegebene Eintrag wurde nicht gefunden. Es wird eine neue ID angelegt.");
      return registerPair(
        entryType === "surname" ? trimmed : counterpart,
        entryType === "surname" ? counterpart : trimmed
      );
    }
    if (entryType === "surname") {
      surnameMap.set(trimmed, knownId);
    } else {
      initialsMap.set(trimmed, knownId);
    }
    renderMappingTable();
    return knownId;
  }

  const newId = registerPair(
    entryType === "surname" ? trimmed : counterpart,
    entryType === "surname" ? counterpart : trimmed
  );
  renderMappingTable();
  return newId;
};

const processTable = async () => {
  const rawLines = tableInput.value.split(/\r?\n/).filter((line) => line.length > 0);
  if (!rawLines.length) {
    processStatus.textContent = "Bitte eine Tabelle eingeben.";
    return;
  }
  const delimiter = detectDelimiter(rawLines[0]);
  const columnIndex = Number(columnSelect.value || 0);
  const outputLines = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const columns = rawLines[i].split(delimiter);
    if (hasHeaderCheckbox.checked && i === 0) {
      outputLines.push(rawLines[i]);
      continue;
    }
    if (columnIndex >= columns.length) {
      outputLines.push(rawLines[i]);
      continue;
    }
    const value = columns[columnIndex];
    try {
      const id = await getIdForValue(value);
      columns[columnIndex] = id;
    } catch (error) {
      processStatus.textContent = "Vorgang abgebrochen.";
      return;
    }
    outputLines.push(columns.join(delimiter));
  }

  tableOutput.value = outputLines.join("\n");
  processStatus.textContent = "Tabelle pseudonymisiert.";
};

unknownForm.addEventListener("change", (event) => {
  if (event.target.name === "linkMode") {
    if (event.target.value === "existing") {
      existingBlock.classList.remove("hidden");
      newBlock.classList.add("hidden");
    } else {
      existingBlock.classList.add("hidden");
      newBlock.classList.remove("hidden");
    }
  }
  if (event.target.name === "entryType") {
    const isSurname = event.target.value === "surname";
    counterpartLabel.textContent = isSurname ? "Kürzel" : "Nachname";
    newBlock.classList.remove("hidden");
    existingBlock.classList.toggle("hidden", unknownForm.linkMode.value !== "existing");
  }
});

seedButton.addEventListener("click", seedFromInput);
analyzeButton.addEventListener("click", updateColumnOptions);
processButton.addEventListener("click", processTable);

hasHeaderCheckbox.addEventListener("change", updateColumnOptions);
tableInput.addEventListener("input", updateColumnOptions);

updateColumnOptions();
