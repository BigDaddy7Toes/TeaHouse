const STORAGE_KEY = "siss-tea-house-journal-v1";

function createEmptyState() {
  return {
    perfumes: [],
    combos: [],
    wishlist: [],
    brandSuggestions: [],
    skippedRecommendations: [],
    recommendationSlots: [],
    likedNotes: [],
    dislikedNotes: [],
    profile: { name: "", notes: "", bio: "" },
  };
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function collectBrands(brands) {
  const unique = new Map();
  brands.forEach((value) => {
    if (typeof value !== "string") return;
    const brand = value.trim();
    if (brand && !unique.has(brand.toLocaleLowerCase())) {
      unique.set(brand.toLocaleLowerCase(), brand);
    }
  });
  return [...unique.values()].sort((a, b) => a.localeCompare(b));
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function sorted(items, method) {
  return [...items].sort((a, b) => {
    if (method === "name") return a.name.localeCompare(b.name);
    if (method === "recent") return b.createdAt - a.createdAt;
    return b.rating - a.rating || a.name.localeCompare(b.name);
  });
}

function newItemMessage(item, previousItems, kind) {
  let message = `Added a new ${kind}.`;
  if (previousItems.length >= 10) {
    const previousRanking = sorted(previousItems, "rating");
    const newRanking = sorted([...previousItems, item], "rating");
    if (item.rating > previousRanking[0].rating) {
      message += "\nYou have a new favorite!";
    } else if (newRanking.slice(0, 10).some((ranked) => ranked.id === item.id)) {
      message += "\nThis made your top 10!";
    }
  }
  return message;
}

function ratingColor(rating) {
  const fraction = Number(rating) / 100;
  const blue = [135, 206, 250];
  const pink = [255, 40, 130];
  const color = blue.map((channel, index) => Math.round(channel + (pink[index] - channel) * fraction));
  return `rgb(${color.join(", ")})`;
}

class JournalStore {
  constructor(storage = null) {
    this.storage = storage;
    this.state = this.load();
  }

  load() {
    try {
      const saved = JSON.parse((this.storage || window.localStorage).getItem(STORAGE_KEY) || "{}");
      const emptyState = createEmptyState();
      return {
        perfumes: Array.isArray(saved.perfumes) ? saved.perfumes : [],
        combos: Array.isArray(saved.combos) ? saved.combos : [],
        wishlist: Array.isArray(saved.wishlist) ? saved.wishlist : [],
        brandSuggestions: collectBrands([
          ...(Array.isArray(saved.brandSuggestions) ? saved.brandSuggestions : []),
          ...(Array.isArray(saved.perfumes) ? saved.perfumes : []).map((item) => item?.brand),
          ...(Array.isArray(saved.wishlist) ? saved.wishlist : []).map((item) => item?.brand),
        ]),
        skippedRecommendations: Array.isArray(saved.skippedRecommendations) ? saved.skippedRecommendations : [],
        recommendationSlots: Array.isArray(saved.recommendationSlots) ? saved.recommendationSlots : [],
        likedNotes: Array.isArray(saved.likedNotes) ? saved.likedNotes : [],
        dislikedNotes: Array.isArray(saved.dislikedNotes) ? saved.dislikedNotes : [],
        profile: {
          name: typeof saved.profile?.name === "string" ? saved.profile.name : emptyState.profile.name,
          notes: typeof saved.profile?.notes === "string" ? saved.profile.notes : emptyState.profile.notes,
          bio: typeof saved.profile?.bio === "string" ? saved.profile.bio : emptyState.profile.bio,
        },
      };
    } catch (error) {
      console.error("Could not read the saved tea journal.", error);
      return createEmptyState();
    }
  }

  save() {
    try {
      this.state.brandSuggestions = collectBrands([
        ...this.state.brandSuggestions,
        ...this.state.perfumes.map((item) => item.brand),
        ...this.state.wishlist.map((item) => item.brand),
      ]);
      (this.storage || window.localStorage).setItem(STORAGE_KEY, JSON.stringify(this.state));
      return true;
    } catch (error) {
      console.error("Could not save the tea journal.", error);
      return false;
    }
  }
}

class JournalView {
  constructor(store) {
    this.store = store;
    this.toastTimeout = null;
    this.elements = {
      perfumeForm: document.querySelector("#perfume-form"),
      perfumeId: document.querySelector("#perfume-id"),
      perfumeName: document.querySelector("#perfume-name"),
      perfumeDrinkName: document.querySelector("#perfume-drink-name"),
      perfumeBrand: document.querySelector("#perfume-brand"),
      perfumeNotes: document.querySelector("#perfume-notes"),
      perfumeAddons: document.querySelector("#perfume-addons"),
      perfumeRating: document.querySelector("#perfume-rating"),
      perfumeRatingOutput: document.querySelector("#perfume-rating-output"),
      perfumeFormHeading: document.querySelector("#perfume-form-heading"),
      perfumeSubmit: document.querySelector("#perfume-submit"),
      perfumeCancel: document.querySelector("#perfume-cancel"),
      perfumeList: document.querySelector("#perfume-list"),
      perfumeListCount: document.querySelector("#perfume-list-count"),
      perfumeSort: document.querySelector("#perfume-sort"),
      comboForm: document.querySelector("#combo-form"),
      comboId: document.querySelector("#combo-id"),
      comboName: document.querySelector("#combo-name"),
      comboRating: document.querySelector("#combo-rating"),
      comboRatingOutput: document.querySelector("#combo-rating-output"),
      comboFormHeading: document.querySelector("#combo-form-heading"),
      comboSubmit: document.querySelector("#combo-submit"),
      comboCancel: document.querySelector("#combo-cancel"),
      comboOptions: document.querySelector("#combo-perfume-options"),
      comboList: document.querySelector("#combo-list"),
      comboSort: document.querySelector("#combo-sort"),
      wishlistForm: document.querySelector("#wishlist-form"),
      wishlistId: document.querySelector("#wishlist-id"),
      wishlistDrinkName: document.querySelector("#wishlist-drink-name"),
      wishlistName: document.querySelector("#wishlist-name"),
      wishlistBrand: document.querySelector("#wishlist-brand"),
      wishlistNotes: document.querySelector("#wishlist-notes"),
      wishlistBubbles: document.querySelector("#wishlist-bubbles"),
      wishlistAddons: document.querySelector("#wishlist-addons"),
      wishlistHasRating: document.querySelector("#wishlist-has-rating"),
      wishlistRatingRow: document.querySelector("#wishlist-rating-row"),
      wishlistRating: document.querySelector("#wishlist-rating"),
      wishlistRatingOutput: document.querySelector("#wishlist-rating-output"),
      wishlistFormHeading: document.querySelector("#wishlist-form-heading"),
      wishlistSubmit: document.querySelector("#wishlist-submit"),
      wishlistCancel: document.querySelector("#wishlist-cancel"),
      wishlistList: document.querySelector("#wishlist-list"),
      cafeSearchForm: document.querySelector("#cafe-search-form"),
      cafeLocation: document.querySelector("#cafe-location"),
      cafeSearchStatus: document.querySelector("#cafe-search-status"),
      cafeSearchResults: document.querySelector("#cafe-search-results"),
      profileButton: document.querySelector("#profile-button"),
      profileForm: document.querySelector("#profile-form"),
      profileName: document.querySelector("#profile-name"),
      profileNotes: document.querySelector("#profile-notes"),
      profileBio: document.querySelector("#profile-bio"),
      perfumeCount: document.querySelector("#perfume-count"),
      comboCount: document.querySelector("#combo-count"),
      topRating: document.querySelector("#top-rating"),
      toast: document.querySelector("#toast"),
      tabs: document.querySelector(".tabs"),
      exportButton: document.querySelector("#export-button"),
    };
  }

  get state() {
    return this.store.state;
  }

  renderNotes(notes) {
    if (!notes.length) return "";
    return `<div class="note-list">${notes.map((note) => `<span class="note-chip">${escapeHTML(note)}</span>`).join("")}</div>`;
  }

  renderRatingBadge(rating) {
    return `<div class="rating-badge"><span style="color: ${ratingColor(rating)}">${escapeHTML(rating)}</span><small>OUT OF 100</small></div>`;
  }

  renderPerfumes() {
    const { state, elements } = this;
    const perfumes = sorted(state.perfumes, elements.perfumeSort.value);
    elements.perfumeCount.textContent = state.perfumes.length;
    elements.perfumeListCount.textContent = `${state.perfumes.length} saved`;
    elements.topRating.textContent = state.perfumes.length
      ? `${Math.max(...state.perfumes.map((perfume) => perfume.rating))}/100`
      : "—";

    if (!perfumes.length) {
      elements.perfumeList.innerHTML = '<div class="card empty-state"><strong>Your collection starts here.</strong>Add a matcha above with the flavors you love.</div>';
    } else {
      elements.perfumeList.innerHTML = perfumes.map((perfume) => `
        <article class="card item-card">
          <div class="item-main">
            <div class="item-title-row">
              <h3>${escapeHTML(perfume.drinkName || perfume.name)}</h3>
              ${perfume.brand ? `<span class="item-brand">${escapeHTML(perfume.brand)}</span>` : ""}
            </div>
            ${perfume.drinkName ? `<p class="combo-perfumes">The Tea: ${escapeHTML(perfume.name)}</p>` : ""}
            ${this.renderNotes(perfume.notes)}
            ${perfume.addons ? `<p class="combo-perfumes">Add ons: ${escapeHTML(perfume.addons)}</p>` : ""}
          </div>
          ${this.renderRatingBadge(perfume.rating)}
          <div class="item-actions">
            <button class="text-button" type="button" data-edit-perfume="${escapeHTML(perfume.id)}" aria-label="Edit ${escapeHTML(perfume.name)}">Edit</button>
            <button class="text-button" type="button" data-delete-perfume="${escapeHTML(perfume.id)}" aria-label="Delete ${escapeHTML(perfume.name)}">Delete</button>
          </div>
        </article>
      `).join("");
    }
    this.renderComboOptions();
  }

  selectedComboIds() {
    return [...this.elements.comboOptions.querySelectorAll('input[name="combo-perfume"]:checked')]
      .map((input) => input.value);
  }

  renderComboOptions(selectedIds = this.selectedComboIds()) {
    const { state, elements } = this;
    if (!state.perfumes.length) {
      elements.comboOptions.innerHTML = '<p class="hint">Add teas to your collection first.</p>';
      return;
    }
    elements.comboOptions.innerHTML = state.perfumes.map((perfume) => {
      const isSelected = selectedIds.includes(perfume.id);
      const shouldDisable = !isSelected && selectedIds.length >= 10;
      return `
        <label class="checkbox-option${shouldDisable ? " is-disabled" : ""}">
          <input type="checkbox" name="combo-perfume" value="${escapeHTML(perfume.id)}" ${isSelected ? "checked" : ""} ${shouldDisable ? "disabled" : ""}>
          <span>${escapeHTML(perfume.name)}</span>
        </label>
      `;
    }).join("");
  }

  renderCombos() {
    const { state, elements } = this;
    const combos = sorted(state.combos, elements.comboSort.value);
    elements.comboCount.textContent = state.combos.length;
    if (!combos.length) {
      elements.comboList.innerHTML = '<div class="card empty-state"><strong>No combinations yet.</strong>Pick up to 10 teas above to create a blend.</div>';
      return;
    }
    elements.comboList.innerHTML = combos.map((combo) => {
      const perfumes = combo.perfumeIds
        .map((id) => state.perfumes.find((perfume) => perfume.id === id))
        .filter(Boolean);
      const names = perfumes.map((perfume) => perfume.name);
      const notes = perfumes.flatMap((perfume) => perfume.notes)
        .filter((note, index, all) => all.indexOf(note) === index);
      return `
        <article class="card item-card">
          <div class="item-main">
            <div class="item-title-row"><h3>${escapeHTML(combo.name)}</h3></div>
            <p class="combo-perfumes">${names.length ? names.map(escapeHTML).join(" · ") : "No teas selected"}</p>
            ${this.renderNotes(notes)}
          </div>
          ${this.renderRatingBadge(combo.rating)}
          <div class="item-actions">
            <button class="text-button" type="button" data-edit-combo="${escapeHTML(combo.id)}" aria-label="Edit ${escapeHTML(combo.name)}">Edit</button>
            <button class="text-button" type="button" data-delete-combo="${escapeHTML(combo.id)}" aria-label="Delete ${escapeHTML(combo.name)}">Delete</button>
          </div>
        </article>
      `;
    }).join("");
  }

  renderWishlist() {
    const { state, elements } = this;
    if (!state.wishlist.length) {
      elements.wishlistList.innerHTML = '<div class="card empty-state"><strong>Your wishlist is empty.</strong>Add drinks you would like to try.</div>';
      return;
    }
    elements.wishlistList.innerHTML = state.wishlist.map((perfume) => `
      <article class="card item-card">
        <div class="item-main">
          <div class="item-title-row">
            <h3>${escapeHTML(perfume.drinkName || perfume.name)}</h3>
            ${perfume.brand ? `<span class="item-brand">${escapeHTML(perfume.brand)}</span>` : ""}
          </div>
          ${perfume.drinkName ? `<p class="combo-perfumes">The Tea: ${escapeHTML(perfume.name)}</p>` : ""}
          ${this.renderNotes(perfume.notes)}
          ${perfume.bubbles ? `<p class="combo-perfumes">Bubbles: ${escapeHTML(perfume.bubbles)}</p>` : ""}
          ${perfume.addons ? `<p class="combo-perfumes">Add ons: ${escapeHTML(perfume.addons)}</p>` : ""}
        </div>
        ${typeof perfume.rating === "number" ? this.renderRatingBadge(perfume.rating) : ""}
        <div class="item-actions">
          <button class="text-button" type="button" data-edit-wishlist="${escapeHTML(perfume.id)}" aria-label="Edit ${escapeHTML(perfume.drinkName || perfume.name)}">Edit</button>
          <button class="text-button" type="button" data-remove-wishlist="${escapeHTML(perfume.id)}" aria-label="Remove ${escapeHTML(perfume.drinkName || perfume.name)} from wishlist">Remove</button>
        </div>
      </article>
    `).join("");
  }

  render() {
    this.renderPerfumes();
    this.renderCombos();
    this.renderWishlist();
  }

  showToast(message) {
    const { toast } = this.elements;
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(
      () => toast.classList.remove("is-visible"),
      message.includes("\n") ? 5000 : 2600,
    );
  }

  updateRating(input, output) {
    const fraction = Number(input.value) / 100;
    const highColor = input === this.elements.comboRating ? [255, 50, 157] : [81, 201, 36];
    input.style.setProperty("--rating-color", `rgb(${highColor.map((channel) => Math.round(channel * fraction)).join(", ")})`);
    output.value = input.value;
  }

  resetPerfumeForm() {
    const { elements } = this;
    elements.perfumeForm.reset();
    elements.perfumeId.value = "";
    elements.perfumeRating.value = "75";
    this.updateRating(elements.perfumeRating, elements.perfumeRatingOutput);
    elements.perfumeFormHeading.textContent = "Add a Matcha";
    elements.perfumeSubmit.textContent = "Add Matcha";
    elements.perfumeCancel.classList.add("is-hidden");
  }

  resetComboForm() {
    const { elements } = this;
    elements.comboForm.reset();
    elements.comboId.value = "";
    elements.comboRating.value = "75";
    this.updateRating(elements.comboRating, elements.comboRatingOutput);
    elements.comboFormHeading.textContent = "Create a combination";
    elements.comboSubmit.textContent = "Save combination";
    elements.comboCancel.classList.add("is-hidden");
    this.renderComboOptions([]);
  }

  resetWishlistForm() {
    const { elements } = this;
    elements.wishlistForm.reset();
    elements.wishlistId.value = "";
    elements.wishlistRatingRow.hidden = true;
    this.updateRating(elements.wishlistRating, elements.wishlistRatingOutput);
    elements.wishlistFormHeading.textContent = "Add to your wishlist";
    elements.wishlistSubmit.textContent = "Add to wishlist";
    elements.wishlistCancel.classList.add("is-hidden");
  }

  editWishlistItem(item) {
    const { elements } = this;
    elements.wishlistId.value = item.id;
    elements.wishlistDrinkName.value = item.drinkName || "";
    elements.wishlistName.value = item.name;
    elements.wishlistBrand.value = item.brand || "";
    elements.wishlistNotes.value = item.notes.join(", ");
    elements.wishlistBubbles.value = item.bubbles || "";
    elements.wishlistAddons.value = item.addons || "";
    elements.wishlistHasRating.checked = typeof item.rating === "number";
    elements.wishlistRatingRow.hidden = !elements.wishlistHasRating.checked;
    elements.wishlistRating.value = elements.wishlistHasRating.checked ? item.rating : 75;
    this.updateRating(elements.wishlistRating, elements.wishlistRatingOutput);
    elements.wishlistFormHeading.textContent = "Edit wishlist drink";
    elements.wishlistSubmit.textContent = "Save changes";
    elements.wishlistCancel.classList.remove("is-hidden");
    elements.wishlistName.focus();
  }

  editPerfume(perfume) {
    const { elements } = this;
    elements.perfumeId.value = perfume.id;
    elements.perfumeName.value = perfume.name;
    elements.perfumeDrinkName.value = perfume.drinkName || "";
    elements.perfumeBrand.value = perfume.brand;
    elements.perfumeNotes.value = perfume.notes.join(", ");
    elements.perfumeAddons.value = perfume.addons || "";
    elements.perfumeRating.value = perfume.rating;
    this.updateRating(elements.perfumeRating, elements.perfumeRatingOutput);
    elements.perfumeFormHeading.textContent = "Edit Matcha";
    elements.perfumeSubmit.textContent = "Save changes";
    elements.perfumeCancel.classList.remove("is-hidden");
    elements.perfumeName.focus();
  }

  editCombo(combo) {
    const { elements } = this;
    elements.comboId.value = combo.id;
    elements.comboName.value = combo.name;
    elements.comboRating.value = combo.rating;
    this.updateRating(elements.comboRating, elements.comboRatingOutput);
    elements.comboFormHeading.textContent = "Edit combination";
    elements.comboSubmit.textContent = "Save changes";
    elements.comboCancel.classList.remove("is-hidden");
    this.renderComboOptions(combo.perfumeIds);
    elements.comboName.focus();
  }

  showPanel(panelId) {
    const { elements } = this;
    document.body.dataset.activePanel = panelId;
    const tabs = [...elements.tabs.querySelectorAll('[role="tab"]')];
    const isTabPanel = tabs.some((tab) => tab.dataset.panel === panelId);
    tabs.forEach((tab) => {
      const isSelected = tab.dataset.panel === panelId;
      tab.classList.toggle("is-active", isSelected);
      tab.setAttribute("aria-selected", String(isSelected));
      tab.tabIndex = isSelected || (!isTabPanel && tab === tabs[0]) ? 0 : -1;
    });
    document.querySelectorAll(".panel").forEach((panel) => {
      const isVisible = panel.id === panelId;
      panel.classList.toggle("is-visible", isVisible);
      panel.hidden = !isVisible;
    });
    elements.profileButton.setAttribute("aria-pressed", String(panelId === "profile-panel"));
  }

  populateProfile() {
    const { state, elements } = this;
    elements.profileName.value = state.profile.name;
    elements.profileNotes.value = state.profile.notes;
    elements.profileBio.value = state.profile.bio;
  }
}

class JournalApp {
  constructor() {
    this.store = new JournalStore();
    this.view = new JournalView(this.store);
    this.bindEvents();
    this.view.updateRating(this.view.elements.perfumeRating, this.view.elements.perfumeRatingOutput);
    this.view.updateRating(this.view.elements.comboRating, this.view.elements.comboRatingOutput);
    this.view.updateRating(this.view.elements.wishlistRating, this.view.elements.wishlistRatingOutput);
    this.view.populateProfile();
    this.view.render();
  }

  get state() {
    return this.store.state;
  }

  get elements() {
    return this.view.elements;
  }

  saveState() {
    const saved = this.store.save();
    if (!saved) this.view.showToast("Could not save. Check the available storage on this device.");
    return saved;
  }

  bindBrandSuggestions(input) {
    const list = document.getElementById(input.getAttribute("aria-controls"));
    let active = -1;
    const close = () => {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    };
    const render = () => {
      const query = input.value.trim().toLocaleLowerCase();
      const matches = this.state.brandSuggestions.filter((brand) => brand.toLocaleLowerCase().includes(query));
      list.replaceChildren(...matches.map((brand, index) => {
        const option = document.createElement("span");
        option.id = `${list.id}-${index}`;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        option.textContent = brand;
        return option;
      }));
      active = -1;
      input.removeAttribute("aria-activedescendant");
      list.hidden = matches.length === 0;
      input.setAttribute("aria-expanded", String(!list.hidden));
    };
    const choose = (option) => {
      input.value = option.textContent;
      close();
      input.focus();
    };
    input.addEventListener("focus", render);
    input.addEventListener("click", render);
    input.addEventListener("input", render);
    input.addEventListener("blur", close);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        close();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (list.hidden) render();
        const options = [...list.children];
        if (!options.length) return;
        event.preventDefault();
        active = event.key === "ArrowDown"
          ? (active + 1) % options.length
          : (active <= 0 ? options.length - 1 : active - 1);
        options.forEach((option, index) => option.setAttribute("aria-selected", String(index === active)));
        input.setAttribute("aria-activedescendant", options[active].id);
        options[active].scrollIntoView({ block: "nearest" });
      } else if (event.key === "Enter" && !list.hidden && active >= 0) {
        event.preventDefault();
        choose(list.children[active]);
      }
    });
    list.addEventListener("pointerdown", (event) => event.preventDefault());
    list.addEventListener("click", (event) => {
      const option = event.target.closest('[role="option"]');
      if (option) choose(option);
    });
  }

  saveWishlistItem(drink) {
    const existing = this.state.wishlist.find((item) => item.id === this.elements.wishlistId.value);
    const normalizedName = (drink.drinkName || drink.name).trim().toLocaleLowerCase();
    if (!existing && this.state.perfumes.some((item) => (item.drinkName || item.name).trim().toLocaleLowerCase() === normalizedName)) {
      this.view.showToast("That drink is already in your collection.");
      return false;
    }
    if (this.state.wishlist.some((item) => item.id !== existing?.id && (item.drinkName || item.name).trim().toLocaleLowerCase() === normalizedName)) {
      this.view.showToast("That drink is already on your wishlist.");
      return false;
    }

    const item = { ...existing, ...drink, id: existing?.id || makeId(), createdAt: existing?.createdAt || Date.now() };
    const previousWishlist = this.state.wishlist;
    this.state.wishlist = existing
      ? previousWishlist.map((entry) => entry.id === existing.id ? item : entry)
      : [...previousWishlist, item];
    if (!this.saveState()) {
      this.state.wishlist = previousWishlist;
      return false;
    }
    this.view.renderWishlist();
    this.view.showToast(existing ? "Wishlist drink updated." : "Added to your wishlist.");
    return true;
  }

  handlePerfumeSubmit(event) {
    event.preventDefault();
    const { elements } = this;
    const name = elements.perfumeName.value.trim();
    const existing = this.state.perfumes.find((perfume) => perfume.id === elements.perfumeId.value);
    if (!name) return;

    const perfume = {
      id: existing?.id || makeId(),
      name,
      drinkName: elements.perfumeDrinkName.value.trim(),
      brand: elements.perfumeBrand.value.trim(),
      notes: elements.perfumeNotes.value.split(",").map((note) => note.trim()).filter(Boolean),
      addons: elements.perfumeAddons.value.trim(),
      rating: Number(elements.perfumeRating.value),
      createdAt: existing?.createdAt || Date.now(),
    };
    const message = existing ? "Matcha updated." : newItemMessage(perfume, this.state.perfumes, "matcha");
    this.state.perfumes = existing
      ? this.state.perfumes.map((item) => item.id === existing.id ? perfume : item)
      : [...this.state.perfumes, perfume];
    if (this.saveState()) {
      this.view.resetPerfumeForm();
      this.view.render();
      this.view.showToast(message);
    }
  }

  handlePerfumeListClick(event) {
    const editButton = event.target.closest("[data-edit-perfume]");
    const deleteButton = event.target.closest("[data-delete-perfume]");
    if (editButton) {
      const perfume = this.state.perfumes.find((item) => item.id === editButton.dataset.editPerfume);
      if (perfume) this.view.editPerfume(perfume);
      return;
    }
    if (!deleteButton) return;
    const perfume = this.state.perfumes.find((item) => item.id === deleteButton.dataset.deletePerfume);
    if (!perfume || !window.confirm(`Delete "${perfume.name}" from your collection?`)) return;
    this.state.perfumes = this.state.perfumes.filter((item) => item.id !== perfume.id);
    this.state.combos = this.state.combos.map((combo) => ({
      ...combo,
      perfumeIds: combo.perfumeIds.filter((id) => id !== perfume.id),
    }));
    if (this.saveState()) {
      this.view.render();
      this.view.showToast("Matcha deleted. Your combinations were kept.");
    }
  }

  handleComboSubmit(event) {
    event.preventDefault();
    const { elements } = this;
    const name = elements.comboName.value.trim();
    const perfumeIds = this.view.selectedComboIds();
    if (!name) return;
    if (perfumeIds.length === 0) {
      this.view.showToast("Choose at least one tea for the combination.");
      return;
    }
    if (perfumeIds.length > 10) {
      this.view.showToast("A combination can include up to 10 teas.");
      return;
    }

    const existing = this.state.combos.find((combo) => combo.id === elements.comboId.value);
    const combo = {
      id: existing?.id || makeId(),
      name,
      perfumeIds,
      rating: Number(elements.comboRating.value),
      createdAt: existing?.createdAt || Date.now(),
    };
    const message = existing ? "Combination updated." : newItemMessage(combo, this.state.combos, "combination");
    this.state.combos = existing
      ? this.state.combos.map((item) => item.id === existing.id ? combo : item)
      : [...this.state.combos, combo];
    if (this.saveState()) {
      this.view.resetComboForm();
      this.view.render();
      this.view.showToast(message);
    }
  }

  handleComboListClick(event) {
    const editButton = event.target.closest("[data-edit-combo]");
    const deleteButton = event.target.closest("[data-delete-combo]");
    if (editButton) {
      const combo = this.state.combos.find((item) => item.id === editButton.dataset.editCombo);
      if (combo) this.view.editCombo(combo);
      return;
    }
    if (!deleteButton) return;
    const combo = this.state.combos.find((item) => item.id === deleteButton.dataset.deleteCombo);
    if (!combo || !window.confirm(`Delete the "${combo.name}" combination?`)) return;
    this.state.combos = this.state.combos.filter((item) => item.id !== combo.id);
    if (this.saveState()) {
      this.view.renderCombos();
      this.view.showToast("Combination deleted.");
    }
  }

  handleWishlistSubmit(event) {
    event.preventDefault();
    const { elements } = this;
    if (!elements.wishlistName.value.trim()) {
      this.view.showToast("Please enter the tea.");
      elements.wishlistName.focus();
      return;
    }
    const saved = this.saveWishlistItem({
      drinkName: elements.wishlistDrinkName.value.trim(),
      name: elements.wishlistName.value.trim(),
      brand: elements.wishlistBrand.value.trim(),
      notes: elements.wishlistNotes.value.split(",").map((note) => note.trim()).filter(Boolean),
      bubbles: elements.wishlistBubbles.value.trim(),
      addons: elements.wishlistAddons.value.trim(),
      rating: elements.wishlistHasRating.checked ? Number(elements.wishlistRating.value) : null,
    });
    if (saved) this.view.resetWishlistForm();
  }

  handleWishlistClick(event) {
    const editButton = event.target.closest("[data-edit-wishlist]");
    if (editButton) {
      const item = this.state.wishlist.find((entry) => entry.id === editButton.dataset.editWishlist);
      if (item) this.view.editWishlistItem(item);
      return;
    }
    const removeButton = event.target.closest("[data-remove-wishlist]");
    if (!removeButton) return;
    const perfume = this.state.wishlist.find((item) => item.id === removeButton.dataset.removeWishlist);
    if (!perfume) return;
    this.state.wishlist = this.state.wishlist.filter((item) => item.id !== perfume.id);
    if (this.saveState()) {
      if (this.elements.wishlistId.value === perfume.id) this.view.resetWishlistForm();
      this.view.renderWishlist();
      this.view.showToast("Removed from your wishlist.");
    }
  }

  handleCafeSearch(event) {
    event.preventDefault();
    const { cafeLocation, cafeSearchStatus, cafeSearchResults } = this.elements;
    const location = cafeLocation.value.trim();
    cafeSearchResults.replaceChildren();
    if (!location) {
      cafeSearchStatus.textContent = "Please enter a city or ZIP code.";
      cafeLocation.focus();
      return;
    }

    cafeSearchStatus.textContent = `Map searches near ${location}:`;
    [["Cafes", "cafe"], ["Boba shops", "boba tea shop"]].forEach(([label, query]) => {
      const card = document.createElement("article");
      card.className = "card cafe-map-card";
      const heading = document.createElement("h3");
      heading.textContent = label;
      const search = encodeURIComponent(`${query} ${location}`);
      const map = document.createElement("iframe");
      map.title = `${label} near ${location} on Google Maps`;
      map.src = `https://maps.google.com/maps?q=${search}&output=embed`;
      map.referrerPolicy = "no-referrer";
      const link = document.createElement("a");
      link.className = "button button-primary cafe-search-link";
      link.href = `https://www.google.com/maps/search/?api=1&query=${search}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `Open ${label.toLowerCase()} in Google Maps`;
      card.append(heading, map, link);
      cafeSearchResults.append(card);
    });
  }

  exportBackup() {
    const backup = new Blob([JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      ...this.state,
    }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(backup);
    const link = document.createElement("a");
    link.href = url;
    link.download = `siss-tea-house-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  handleProfileSubmit(event) {
    event.preventDefault();
    const previous = this.state.profile;
    this.state.profile = {
      name: this.elements.profileName.value.trim(),
      notes: this.elements.profileNotes.value.trim(),
      bio: this.elements.profileBio.value.trim(),
    };
    if (!this.saveState()) {
      this.state.profile = previous;
      return;
    }
    this.view.showToast("Profile saved.");
  }

  bindEvents() {
    const { elements } = this;
    this.bindBrandSuggestions(elements.perfumeBrand);
    this.bindBrandSuggestions(elements.wishlistBrand);
    elements.wishlistForm.addEventListener("submit", (event) => this.handleWishlistSubmit(event));
    elements.wishlistList.addEventListener("click", (event) => this.handleWishlistClick(event));
    elements.wishlistCancel.addEventListener("click", () => this.view.resetWishlistForm());
    elements.wishlistHasRating.addEventListener("change", () => {
      elements.wishlistRatingRow.hidden = !elements.wishlistHasRating.checked;
    });
    elements.wishlistRating.addEventListener("input", () =>
      this.view.updateRating(elements.wishlistRating, elements.wishlistRatingOutput));
    elements.cafeSearchForm.addEventListener("submit", (event) => this.handleCafeSearch(event));
    elements.cafeLocation.addEventListener("input", () => {
      elements.cafeSearchResults.replaceChildren();
      elements.cafeSearchStatus.textContent = "";
    });
    elements.perfumeRating.addEventListener("input", () =>
      this.view.updateRating(elements.perfumeRating, elements.perfumeRatingOutput));
    elements.comboRating.addEventListener("input", () =>
      this.view.updateRating(elements.comboRating, elements.comboRatingOutput));
    elements.perfumeForm.addEventListener("submit", (event) => this.handlePerfumeSubmit(event));
    elements.perfumeList.addEventListener("click", (event) => this.handlePerfumeListClick(event));
    elements.perfumeCancel.addEventListener("click", () => this.view.resetPerfumeForm());
    elements.perfumeSort.addEventListener("change", () => this.view.renderPerfumes());
    elements.comboOptions.addEventListener("change", () => this.view.renderComboOptions());
    elements.comboForm.addEventListener("submit", (event) => this.handleComboSubmit(event));
    elements.comboList.addEventListener("click", (event) => this.handleComboListClick(event));
    elements.comboCancel.addEventListener("click", () => this.view.resetComboForm());
    elements.comboSort.addEventListener("change", () => this.view.renderCombos());
    elements.tabs.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-panel]");
      if (tab) this.view.showPanel(tab.dataset.panel);
    });
    elements.tabs.addEventListener("keydown", (event) => {
      const tabs = [...elements.tabs.querySelectorAll('[role="tab"]')];
      const currentIndex = tabs.indexOf(event.target.closest('[role="tab"]'));
      if (currentIndex < 0) return;

      let nextIndex;
      if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      else return;

      event.preventDefault();
      this.view.showPanel(tabs[nextIndex].dataset.panel);
      tabs[nextIndex].focus();
    });
    elements.profileButton.addEventListener("click", () => this.view.showPanel("profile-panel"));
    elements.profileForm.addEventListener("submit", (event) => this.handleProfileSubmit(event));
    elements.exportButton.addEventListener("click", () => this.exportBackup());
  }
}

class OfflineApp {
  static register() {
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch((error) => {
          console.error("Could not register the offline app worker.", error);
        });
      });
    }
  }
}

new JournalApp();
OfflineApp.register();
