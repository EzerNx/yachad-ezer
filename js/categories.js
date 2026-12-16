// Catégories communes à tout le site (migration 010).
// La personne choisit la catégorie en envoyant sa demande ; un intercesseur peut la corriger
// pour une demande qui lui est confiée, l'admin pour toutes (fonction set_request_category).
import { sb, h, t, toast } from "./app.js?v=17";

export const CATEGORIES = ["famille", "sante", "finances", "mariage", "vie_spirituelle", "travail", "autre"];

export const catLabel = (c) => t("cat." + (CATEGORIES.includes(c) ? c : "autre"));

// Petite liste déroulante « Catégorie » sur une carte de demande.
// onSaved(nouvelleCatégorie) est appelé quand la base a accepté le changement.
export function categoryPicker(r, onSaved) {
  const id = "cat-" + r.id;
  const sel = h("select", { id, class: "cat-select" },
    CATEGORIES.map((c) => h("option", { value: c, selected: c === (r.category || "autre") }, catLabel(c))));
  sel.addEventListener("change", async () => {
    const before = r.category || "autre";
    sel.disabled = true;
    const { error } = await sb.rpc("set_request_category", { p_request_id: r.id, p_category: sel.value });
    sel.disabled = false;
    if (error) { sel.value = before; toast(t("cat.err")); return; }
    r.category = sel.value;
    toast(t("cat.saved", { cat: catLabel(sel.value) }));
    onSaved && onSaved(sel.value);
  });
  return h("label", { class: "cat-pick", for: id }, h("span", {}, t("cat.change")), sel);
}

// Les boutons de filtre : « Toutes » puis seulement les catégories présentes, avec leur nombre.
export function categoryFilter(items, current, onPick) {
  const counts = {};
  for (const r of items) counts[r.category || "autre"] = (counts[r.category || "autre"] || 0) + 1;
  const present = CATEGORIES.filter((c) => counts[c]);
  if (present.length < 2 && current === "toutes") return null;   // rien à filtrer
  const opts = [["toutes", t("cat.all") + " · " + items.length], ...present.map((c) => [c, catLabel(c) + " · " + counts[c]])];
  return h("div", { class: "pc-bar cat-filter" },
    h("span", { class: "pc-label" }, t("cat.filterLabel")),
    h("div", { class: "segmented", role: "group", "aria-label": t("cat.filter") },
      opts.map(([v, l]) => h("button", { type: "button", "aria-pressed": String(v === current), onclick: () => onPick(v) }, l))));
}
