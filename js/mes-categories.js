// Catégories PERSONNELLES de l'intercesseur (migration 011).
// Chacun crée ses catégories, choisit ses jours de prière, et y range les demandes
// qui lui sont confiées. Personne d'autre ne les voit, pas même l'admin.
import { sb, h, t, toast, explain } from "./app.js?v=20";
import { dayName } from "./profil.js?v=20";

export const state = {
  available: false,   // false tant que la migration 011 n'est pas faite
  cats: [],           // { id, name, weekdays, email_reminder }
  items: [],          // { category_id, assignment_id }
};

// Jour d'aujourd'hui, 1 = lundi … 7 = dimanche (comme dans la base).
export function todayIso() {
  const d = new Date().getDay();
  return d === 0 ? 7 : d;
}

export async function loadMyCategories() {
  const [c, i] = await Promise.all([
    sb.from("member_categories").select("id, name, weekdays, email_reminder").order("name"),
    sb.from("member_category_items").select("category_id, assignment_id"),
  ]);
  state.available = !c.error && !i.error;
  state.cats = state.available ? c.data : [];
  state.items = state.available ? i.data : [];
}

export const catsOf = (assignmentId) =>
  state.cats.filter((c) => state.items.some((i) => i.category_id === c.id && i.assignment_id === assignmentId));

export const todayCats = () => state.cats.filter((c) => (c.weekdays || []).includes(todayIso()));

// Le filtre « Mes catégories » appliqué à une liste d'attributions.
export function applyFilter(assignments, filter) {
  if (filter === "toutes") return assignments;
  const ids = filter === "aujourdhui" ? todayCats().map((c) => c.id) : [filter];
  return assignments.filter((a) => state.items.some((i) => ids.includes(i.category_id) && i.assignment_id === a.id));
}

const daysLabel = (w) => (w && w.length ? [...w].sort().map((d) => dayName(d, "short")).join(", ") : t("pc.noDays"));

// La barre « Mes catégories : Toutes · Aujourd'hui · Famille (lun., mar.) · … · Gérer »
export function personalBar(assignments, current, onPick, onManage) {
  if (!state.available) return null;
  const count = (f) => applyFilter(assignments, f).length;
  const manage = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t(state.cats.length ? "pc.manage" : "pc.create"));
  manage.addEventListener("click", onManage);
  if (!state.cats.length) {
    return h("div", { class: "pc-bar" }, h("span", { class: "hint" }, t("pc.intro")), manage);
  }
  const today = todayCats();
  const opts = [["toutes", t("pc.all")]];
  if (today.length) opts.push(["aujourdhui", t("pc.today", { day: dayName(todayIso(), "long") }) + " · " + count("aujourdhui")]);
  for (const c of state.cats) opts.push([c.id, c.name + " · " + count(c.id)]);
  return h("div", { class: "pc-bar" },
    h("span", { class: "pc-label" }, t("pc.label")),
    h("div", { class: "segmented", role: "group", "aria-label": t("pc.label") },
      opts.map(([v, l]) => h("button", { type: "button", "aria-pressed": String(v === current), onclick: () => onPick(v) }, l))),
    manage);
}

// Le petit encadré « Aujourd'hui (lundi) : Famille · 3 demandes » en haut de « À prier ».
export function todayBanner(assignments, onShow) {
  if (!state.available) return null;
  const today = todayCats();
  if (!today.length) return null;
  const n = applyFilter(assignments, "aujourdhui").length;
  const btn = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("pc.showToday"));
  btn.addEventListener("click", onShow);
  return h("div", { class: "pc-today" },
    h("p", {}, h("b", {}, t("pc.todayH", { day: dayName(todayIso(), "long") })), " ",
      today.map((c) => c.name).join(", ") + " · " + t(n === 1 ? "pc.n.one" : "pc.n.many", { n })),
    n ? btn : null);
}

// Sur chaque carte : « Mes catégories : [Famille] [Santé] » (appuyer = ranger / retirer).
export function cardChips(a, onChange) {
  if (!state.available || !state.cats.length) return null;
  return h("div", { class: "pc-chips" },
    h("span", { class: "hint" }, t("pc.label") + " :"),
    state.cats.map((c) => {
      const on = state.items.some((i) => i.category_id === c.id && i.assignment_id === a.id);
      const b = h("button", { type: "button", class: "chip-btn", "aria-pressed": String(on) }, c.name);
      b.addEventListener("click", async () => {
        b.disabled = true;
        const q = on
          ? sb.from("member_category_items").delete().eq("category_id", c.id).eq("assignment_id", a.id)
          : sb.from("member_category_items").insert({ category_id: c.id, assignment_id: a.id });
        const { error } = await q;
        b.disabled = false;
        if (error) { toast(t("pc.err")); return; }
        if (on) state.items = state.items.filter((i) => !(i.category_id === c.id && i.assignment_id === a.id));
        else state.items.push({ category_id: c.id, assignment_id: a.id });
        toast(t(on ? "pc.removed" : "pc.added", { cat: c.name }));
        onChange();
      });
      return b;
    }));
}

// Fenêtre « Mes catégories » : créer, renommer, choisir les jours, rappel, supprimer.
export function openManager(onChange) {
  const dlg = h("dialog", { class: "share-dialog pc-dialog", "aria-labelledby": "pc-h" });
  const close = () => { dlg.close(); dlg.remove(); onChange(); };
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });

  const dayPicker = (weekdays) => {
    const sel = new Set(weekdays || []);
    const box = h("div", { class: "pc-days", role: "group", "aria-label": t("pc.days") },
      [1, 2, 3, 4, 5, 6, 7].map((d) => {
        const b = h("button", { type: "button", class: "chip-btn", "aria-pressed": String(sel.has(d)), title: dayName(d, "long") }, dayName(d, "short"));
        b.addEventListener("click", () => {
          sel.has(d) ? sel.delete(d) : sel.add(d);
          b.setAttribute("aria-pressed", String(sel.has(d)));
        });
        return b;
      }));
    box.value = () => [...sel].sort((x, y) => x - y);
    return box;
  };

  const row = (c) => {
    const name = h("input", { type: "text", maxlength: "40", value: c.name, "aria-label": t("pc.name") });
    const days = dayPicker(c.weekdays);
    const mail = h("input", { type: "checkbox", checked: c.email_reminder });
    const save = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("pc.save"));
    const del = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t("pc.delete"));
    save.addEventListener("click", async () => {
      const changes = { name: name.value.trim(), weekdays: days.value(), email_reminder: mail.checked };
      if (!changes.name) { toast(t("pc.e.name")); return; }
      const { error } = await sb.from("member_categories").update(changes).eq("id", c.id);
      if (error) { toast(error.code === "23505" ? t("pc.e.dup") : explain(error)); return; }
      Object.assign(c, changes);
      toast(t("pc.saved"));
    });
    del.addEventListener("click", async () => {
      if (!confirmInline(del)) return;
      const { error } = await sb.from("member_categories").delete().eq("id", c.id);
      if (error) { toast(explain(error)); return; }
      state.cats = state.cats.filter((x) => x.id !== c.id);
      state.items = state.items.filter((i) => i.category_id !== c.id);
      draw();
    });
    return h("div", { class: "pc-row" },
      name, days,
      h("label", { class: "check" }, mail, h("span", {}, t("pc.mail"))),
      h("div", { class: "share-actions" }, save, del));
  };

  // Nouvelle catégorie
  const newName = h("input", { type: "text", id: "pc-new", maxlength: "40", placeholder: t("pc.ph") });
  const newDays = dayPicker([]);
  const newMail = h("input", { type: "checkbox", checked: true });
  const add = h("button", { class: "btn btn-primary btn-sm", type: "button" }, t("pc.add"));
  add.addEventListener("click", async () => {
    const name = newName.value.trim();
    if (!name) { toast(t("pc.e.name")); return; }
    add.disabled = true;
    const { data, error } = await sb.from("member_categories")
      .insert({ name, weekdays: newDays.value(), email_reminder: newMail.checked })
      .select("id, name, weekdays, email_reminder").single();
    add.disabled = false;
    if (error) { toast(error.code === "23505" ? t("pc.e.dup") : explain(error)); return; }
    state.cats.push(data);
    state.cats.sort((x, y) => x.name.localeCompare(y.name));
    newName.value = "";
    draw();
  });

  const listBox = h("div", { class: "stack" });
  const draw = () => listBox.replaceChildren(...(state.cats.length ? state.cats.map(row) : [h("p", { class: "muted" }, t("pc.none"))]));
  draw();

  const shut = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t("m.share.close"));
  shut.addEventListener("click", close);

  dlg.append(
    h("h2", { id: "pc-h" }, t("pc.title")),
    h("p", { class: "muted" }, t("pc.help")),
    listBox,
    h("section", { class: "pc-row pc-new" },
      h("label", { for: "pc-new" }, h("b", {}, t("pc.new"))),
      newName, newDays,
      h("label", { class: "check" }, newMail, h("span", {}, t("pc.mail"))),
      h("div", { class: "share-actions" }, add)),
    h("p", { class: "hint" }, t("pc.private")),
    h("div", { class: "share-foot" }, shut));
  document.body.append(dlg);
  dlg.showModal();
}

// « Supprimer » demande une confirmation sur le bouton lui-même (pas de fenêtre du navigateur).
function confirmInline(btn) {
  if (btn.dataset.armed === "1") return true;
  btn.dataset.armed = "1";
  btn.textContent = t("pc.confirm");
  setTimeout(() => { btn.dataset.armed = ""; btn.textContent = t("pc.delete"); }, 4000);
  return false;
}
