"use strict";

const storageKey = "gift-list.v1";
let people = readPeople();
const amountFormat = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const amount = (cents) => amountFormat.format(cents / 100);
const sum = (items, value) => items.reduce((total, item) => total + value(item), 0);
const spent = (person) => sum(person.gifts, (gift) => gift.bought ? gift.price : 0);
const storeSearches = [
  ["Google Shopping", "https://www.google.com/search?tbm=shop", "q"],
  ["Amazon", "https://www.amazon.com/s", "k"],
  ["Walmart", "https://www.walmart.com/search", "q"],
  ["Target", "https://www.target.com/s", "searchTerm"],
  ["eBay", "https://www.ebay.com/sch/i.html", "_nkw"],
];

const get = (id) => document.getElementById(id);
const peopleList = get("people-list");
const editor = get("editor");
const nameField = get("editor-name");
const amountField = get("editor-amount");
const removeItem = get("remove-item");
const confirmation = get("confirm-delete");
const addPerson = get("add-person");
const dialogs = [editor, confirmation];
let editing;
let historyClosing = false;
let afterDialogClose;

function readPeople() {
  return JSON.parse(localStorage.getItem(storageKey) ?? "[]").map((person, personIndex) => {
    person.id ??= `legacy-person-${personIndex}`;
    person.gifts.forEach((gift, giftIndex) => {
      gift.id ??= `legacy-gift-${giftIndex}`;
    });
    return person;
  });
}

function element(tag, classes, text) {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, classes, action, label) {
  const control = element("button", classes, text);
  control.type = "button";
  if (label) control.setAttribute("aria-label", label);
  control.addEventListener("click", action);
  return control;
}

function save() {
  localStorage.setItem(storageKey, JSON.stringify(people));
}

function asciiDigit(digit) {
  const code = digit.codePointAt(0);
  if (code <= 0x39) return digit;
  let runStart = code;
  while (/\p{Nd}/u.test(String.fromCodePoint(runStart - 1))) runStart--;
  return String((code - runStart) % 10);
}

function parseCents(value) {
  let decimal = value.trim().replace(/\p{Nd}/gu, asciiDigit).replace("٫", ".");
  if (decimal.includes("٬")) {
    if (!/^\d{1,3}(?:٬\d{3})+(?:[.,]\d{1,2})?$/.test(decimal)) return null;
    decimal = decimal.replaceAll("٬", "");
  }
  if (!/^(?:\d+|\d*[.,]\d{1,2})$/.test(decimal)) return null;
  const cents = Math.round(Number(decimal.replace(",", ".")) * 100);
  return cents <= 99999999999 ? cents : null;
}

function budgetStatus(remaining) {
  if (remaining < 0) return `${amount(-remaining)} over budget`;
  if (remaining === 0) return "On budget";
  return `${amount(remaining)} left in budget`;
}

function updateOverview() {
  const budget = sum(people, (person) => person.budget);
  const totalSpent = sum(people, spent);
  const planned = sum(people, (person) => sum(person.gifts, (gift) => gift.price));
  const amounts = [totalSpent, budget, planned].map(amount);
  get("total-spent").textContent = amounts[0];
  get("total-budget").textContent = amounts[1];
  get("total-planned").textContent = amounts[2];
  get("overview-totals").classList.toggle("wide-totals", amounts.some((value) => value.length > 7));
  const status = get("overview-status");
  status.textContent = people.length ? budgetStatus(budget - totalSpent) : "Add a person to start planning.";
  status.classList.toggle("over", totalSpent > budget);
}

function updatePersonBudget(person, summary, bar) {
  const totalSpent = spent(person);
  const over = totalSpent > person.budget;
  summary.textContent = `${amount(totalSpent)} of ${amount(person.budget)} spent · ${budgetStatus(person.budget - totalSpent)}`;
  summary.classList.toggle("over", over);
  bar.max = person.budget || 1;
  bar.value = over ? bar.max : totalSpent;
  bar.classList.toggle("over", over);
  bar.setAttribute("aria-valuetext", summary.textContent);
}

function checkbox(gift, field, label, onChange) {
  const wrapper = element("label");
  const input = element("input");
  input.type = "checkbox";
  input.checked = gift[field];
  input.setAttribute("aria-label", `${label}: ${gift.name}`);
  input.addEventListener("change", () => {
    gift[field] = input.checked;
    save();
    onChange();
  });
  wrapper.append(input, label);
  return wrapper;
}

function renderPriceComparison(name) {
  const comparison = element("details", "gift-comparison");
  const toggle = element("summary", null, "Compare prices");
  toggle.setAttribute("aria-label", `Compare prices for ${name}`);
  const links = element("ul", "store-links");
  for (const [store, address, parameter] of storeSearches) {
    const url = new URL(address);
    url.searchParams.set(parameter, name);
    const link = element("a", null, store);
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const item = element("li");
    item.append(link);
    links.append(item);
  }
  comparison.append(toggle, links);
  return comparison;
}

function renderGift(person, gift, refreshTotals) {
  const item = element("li", "gift");
  const heading = element("div", "gift-heading");
  const detail = element("div");
  detail.append(element("strong", "gift-name", gift.name), element("span", "gift-price", amount(gift.price)));
  heading.append(detail, button("Edit", "secondary", () => openEditor("gift", person, gift), `Edit gift: ${gift.name}`));
  const controls = element("div", "gift-controls");
  controls.append(checkbox(gift, "bought", "Bought", refreshTotals), checkbox(gift, "wrapped", "Wrapped", refreshTotals));
  item.append(heading, controls, renderPriceComparison(gift.name));
  return item;
}

function renderPerson(person) {
  const card = element("article", "person");
  const heading = element("div", "person-heading");
  const detail = element("div");
  const summary = element("p", "budget-line");
  detail.append(element("h3", null, person.name), summary);
  const editPerson = button("Edit", "secondary", () => openEditor("person", person, person), `Edit person: ${person.name}`);
  heading.append(detail, editPerson);
  const bar = element("progress");
  bar.setAttribute("aria-label", `Budget used for ${person.name}`);
  const refreshBudget = () => updatePersonBudget(person, summary, bar);
  refreshBudget();
  card.append(heading, bar);
  if (person.gifts.length) {
    const gifts = element("ul", "gifts");
    for (const gift of person.gifts) {
      gifts.append(renderGift(person, gift, () => {
        refreshBudget();
        updateOverview();
      }));
    }
    card.append(gifts);
  } else {
    card.append(element("p", "empty-note", "No gift ideas yet."));
  }
  const addGift = button("+ Add gift idea", "secondary", () => openEditor("gift", person), `Add gift idea for ${person.name}`);
  card.append(addGift);
  return { card, editPerson, addGift };
}

function render(focusPerson, focusOn) {
  updateOverview();
  const cards = people.map((person) => renderPerson(person));
  peopleList.replaceChildren(...cards.map(({ card }) => card));
  if (!people.length) {
    const empty = element("div", "empty");
    empty.append(element("strong", null, "Who are you shopping for?"),
      element("p", "empty-note", "Add your first person, then start collecting gift ideas."));
    peopleList.append(empty);
  }
  if (focusOn) (cards[people.indexOf(focusPerson)]?.[focusOn] ?? addPerson).focus();
}

function historyDialogDepth() {
  return history.state?.giftListDialogDepth ?? 0;
}

function showDialog(dialog) {
  history.pushState({ giftListDialogDepth: dialogs.indexOf(dialog) + 1 }, "");
  dialog.showModal();
}

function hideDialogs(depth) {
  for (const dialog of dialogs.slice(depth).reverse()) {
    if (dialog.open) dialog.close();
  }
}

function closeDialogs(depth, onClose) {
  historyClosing = true;
  afterDialogClose = onClose;
  history.go(depth - historyDialogDepth());
}

function restoreDialogHistory() {
  const depth = historyDialogDepth();
  hideDialogs(depth);
  const openDepth = confirmation.open ? 2 : editor.open ? 1 : 0;
  if (depth > openDepth) {
    historyClosing = true;
    history.go(openDepth - depth);
    return;
  }
  historyClosing = false;
  const onClose = afterDialogClose;
  afterDialogClose = undefined;
  onClose?.();
}

window.addEventListener("popstate", restoreDialogHistory);
dialogs.forEach((dialog, depth) => {
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    if (!historyClosing) closeDialogs(depth);
  });
});

function openEditor(kind, person, item) {
  if (historyClosing || editor.open) return;
  const isPerson = kind === "person";
  editing = { kind, person, item };
  get("editor-title").textContent = `${item ? "Edit" : "Add"} ${isPerson ? "person" : "gift idea"}`;
  get("editor-amount-label").textContent = isPerson ? "Budget" : "Price";
  nameField.value = item?.name ?? "";
  nameField.setCustomValidity("");
  amountField.setCustomValidity("");
  amountField.value = item ? ((isPerson ? item.budget : item.price) / 100).toFixed(2) : "";
  removeItem.hidden = !item;
  showDialog(editor);
}

window.addEventListener("storage", (event) => {
  if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
  people = readPeople();
  if (editor.open && editing.person) {
    const { kind, person, item } = editing;
    const nextPerson = people.find(({ id }) => id === person.id);
    const nextItem = kind === "person" ? nextPerson : nextPerson?.gifts.find(({ id }) => id === item?.id);
    if (!nextPerson || (item && !nextItem)) {
      hideDialogs(0);
      if (!historyClosing) restoreDialogHistory();
    } else {
      if (item) {
        const field = kind === "person" ? "budget" : "price";
        if (nameField.value.trim() === item.name) nameField.value = nextItem.name;
        if (parseCents(amountField.value) === item[field]) {
          amountField.value = (nextItem[field] / 100).toFixed(2);
        }
      }
      editing = { kind, person: nextPerson, item: nextItem };
      if (confirmation.open) showDeleteDetail();
    }
  }
  render();
});

addPerson.addEventListener("click", () => openEditor("person"));
get("cancel-editor").addEventListener("click", () => {
  if (!historyClosing) closeDialogs(0);
});
nameField.addEventListener("input", () => nameField.setCustomValidity(""));
amountField.addEventListener("input", () => amountField.setCustomValidity(""));
get("editor-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (historyClosing) return;
  const name = nameField.value.trim();
  if (!name) {
    nameField.setCustomValidity("Enter a name.");
    nameField.reportValidity();
    return;
  }
  const cents = parseCents(amountField.value);
  if (cents === null) {
    amountField.setCustomValidity("Enter 0 to 999999999.99 without grouping. Use a point or comma for up to two decimal places.");
    amountField.reportValidity();
    return;
  }
  const { kind, person, item } = editing;
  let focusPerson = person;
  if (kind === "person") {
    if (item) {
      Object.assign(item, { name, budget: cents });
    } else {
      focusPerson = { id: crypto.randomUUID(), name, budget: cents, gifts: [] };
      people.push(focusPerson);
    }
  } else if (item) {
    Object.assign(item, { name, price: cents });
  } else {
    person.gifts.push({ id: crypto.randomUUID(), name, price: cents, bought: false, wrapped: false });
  }
  save();
  closeDialogs(0, () => render(focusPerson, kind === "person" && item ? "editPerson" : "addGift"));
});

function showDeleteDetail() {
  const { kind, item } = editing;
  get("confirm-detail").textContent = kind === "person"
    ? `“${item.name}” and all their gift ideas will be removed.`
    : `“${item.name}” will be removed from the list.`;
}

removeItem.addEventListener("click", () => {
  if (historyClosing || confirmation.open) return;
  get("confirm-title").textContent = editing.kind === "person" ? "Delete this person?" : "Delete this gift idea?";
  showDeleteDetail();
  showDialog(confirmation);
});

get("confirm-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (historyClosing) return;
  if (event.submitter?.value !== "delete") {
    closeDialogs(1);
    return;
  }
  const { kind, person, item } = editing;
  const items = kind === "person" ? people : person.gifts;
  items.splice(items.indexOf(item), 1);
  save();
  closeDialogs(0, () => render(person, "addGift"));
});

restoreDialogHistory();
render();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Could not enable offline use.", error);
  });
}
