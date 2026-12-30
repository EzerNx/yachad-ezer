// Script de la page admin.html (portail administrateur)
import { sb, h, fmtDate, relDate, toast, needLabel, statusLabel, requireRole, signOut, avatar,
         t, lang, onLangChange, copyText, EMAIL_REPLIES_ENABLED } from "../app.js?v=28";
import { languageName, countryName, fmtSlot, slotCells, dayName } from "../profil.js?v=28";
import { categoryPicker, categoryFilter, catLabel } from "../categories.js?v=28";
import { translateButton } from "../traduire.js?v=28";

const me = await requireRole(["admin"]);
// Niveau de connexion : sans le code à 6 chiffres (aal1), la base refuse les données
// de l'admin (migration 008). On l'explique au lieu d'afficher des listes vides.
const { data: aalInfo } = me ? await sb.auth.mfa.getAuthenticatorAssuranceLevel() : { data: null };
const sansCode = !!aalInfo && aalInfo.currentLevel !== "aal2";

let tab = "requests";
let requestFilter = "ouvertes";
let catFilter = "toutes";   // filtre par catégorie (migration 010)
let obsFilter = "a-traiter";
let tstFilter = "en_attente";
let contactFilter = "open";
let inboxSource = "form";   // onglet Messages : « form » (formulaire du site) ou « mail » (courriels reçus)
const mailDrafts = {};     // réponses en cours aux courriels reçus
// Nouveau courriel écrit par l'admin (fonction « envoyer-courriel », migration 018)
// Remonter en haut : sur téléphone c'est le contenu qui défile, pas la page
function scrollToTop() { document.getElementById("main")?.scrollTo({ top: 0 }); window.scrollTo({ top: 0 }); }
// Colonnes lues ; « attachment_names » arrive avec la migration 019 (relu sans elle avant)
const INBOX_COLS = "id, mailbox, from_email, from_name, subject, body, has_attachments, status, received_at, replies:inbound_replies(id, body, sent_at";
const OUTBOX_COLS = "id, mailbox, to_email, subject, body, sent_at";
const compose = { open: false, mailbox: "contact", to: "", subject: "", message: "" };
const loadingLangs = new Set();   // langues de réponse en cours de chargement
let loaded = false;
let loadFailed = false;
const TST_COLS = "id, body, display_name, lang, status, created_at, published_at";
const state = { requests: [], members: [], observations: [], testimonies: [], settings: null, availability: [], contact: [], contactMissing: false,
  categories: null, verses: [], versesMissing: false };
const replyDrafts = {};   // réponses modifiées à la main, gardées si la page se redessine
const replyLang = {};     // langue choisie pour chaque réponse

const one = (x) => (Array.isArray(x) ? x[0] : x) || null;   // relation 1-à-1 renvoyée en objet ou tableau
const member = (id) => state.members.find((m) => m.id === id);
const memberName = (id) => member(id)?.display_name || t("a.m.member");

if (me) {
  document.getElementById("meName").textContent = me.display_name || "Admin";
  document.getElementById("meAvatar").replaceWith(avatar(me.id, me.display_name, "lg"));
  document.querySelectorAll("[data-logout]").forEach((b) => b.addEventListener("click", signOut));
  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    tab = b.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach((x) => (x === b ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current")));
    render();
    scrollToTop();
  }));
  onLangChange(render);
  await loadAll();
}

// Les demandes. Avant la migration 010, la colonne « category » n'existe pas : on relit sans elle.
async function loadRequests() {
  const q = (extra) => sb.from("prayer_requests")
    .select("id, code, body, needs, wants_contact, status, created_at, expires_at, lang" + extra + ", private:request_private(first_name, contact_method, contact_value), assignments(id, member_id, prayed_at)")
    .order("created_at", { ascending: false });
  const r = await q(", category");
  return r.error ? q("") : r;
}

async function loadAll() {
  const PROFILE_COLS = "id, display_name, church, motivation, role, active, created_at, approved_at, engagement_at";
  const [r, m0, o, s, tst0, av, ct, cat, vs, ib, ob] = await Promise.all([
    loadRequests(),
    sb.from("profiles").select(PROFILE_COLS + ", languages, country, timezone").order("created_at"),
    sb.from("observations")
      .select("id, body, status, created_at, transmitted_at, member_id, request:prayer_requests(id, code, body, wants_contact, lang, private:request_private(first_name, contact_method, contact_value))")
      .order("created_at", { ascending: false }),
    sb.from("app_settings").select("auto_assign, per_request").eq("id", 1).maybeSingle(),
    sb.from("testimonies")
      .select(TST_COLS + ", social_consent_at")
      .order("created_at", { ascending: false }),
    sb.from("availability").select("member_id, weekday, start_min, end_min").order("weekday").order("start_min"),
    sb.from("contact_messages").select("id, kind, body, email, page, tech, lang, member_id, status, created_at").order("created_at", { ascending: false }),
    sb.from("prayer_requests").select("id, category"),   // colonne ajoutée par la migration 010 : peut manquer
    sb.from("daily_verses").select("id, verse_date, lang, body, reference").order("verse_date", { ascending: false }).limit(60),
    sb.from("inbound_emails")
      .select(INBOX_COLS + ", attachment_names)")
      .order("received_at", { ascending: false }).limit(200),
    sb.from("outbound_emails").select(OUTBOX_COLS + ", attachment_names").order("sent_at", { ascending: false }).limit(200),
  ]);
  // Avant la migration 004, les colonnes langues/pays/fuseau n'existent pas : on relit sans elles
  const m = m0.error ? await sb.from("profiles").select(PROFILE_COLS).order("created_at") : m0;
  // Avant la migration 015, la colonne social_consent_at n'existe pas : on relit sans elle
  const tst = tst0.error ? await sb.from("testimonies").select(TST_COLS).order("created_at", { ascending: false }) : tst0;
  const err = r.error || m.error || o.error || s.error;
  if (err) { console.error(err); loadFailed = true; render(); return; }
  state.requests = r.data;
  state.members = m.data;
  state.observations = o.data;
  state.settings = s.data;
  state.testimonies = tst.error ? [] : tst.data;   // table absente avant la migration 002
  state.availability = av.error ? [] : av.data;      // table absente avant la migration 004
  state.contact = ct.error ? [] : ct.data;            // table absente avant la migration 005
  state.contactMissing = !!ct.error;
  state.categories = cat.error ? null : new Map(cat.data.map((x) => [x.id, x.category]));   // null avant la migration 010
  state.verses = vs.error ? [] : vs.data;              // table absente avant la migration 013
  state.versesMissing = !!vs.error;
  let ib2 = ib;
  if (ib.error) ib2 = await sb.from("inbound_emails").select(INBOX_COLS + ")").order("received_at", { ascending: false }).limit(200);
  state.inbox = ib2.error ? [] : ib2.data;
  state.inboxMissing = !!ib2.error;
  let ob2 = ob;
  if (ob.error) ob2 = await sb.from("outbound_emails").select(OUTBOX_COLS).order("sent_at", { ascending: false }).limit(200);
  state.outbox = ob2.error ? [] : ob2.data;              // table absente avant la migration 018
  state.outboxMissing = !!ob2.error;
  loaded = true;
  loadFailed = false;
  render();
}

// Exécute une action, affiche un message, puis recharge
async function act(promise, okKey) {
  const { error } = await promise;
  if (error) { console.error(error); toast(t("a.actionErr", { msg: error.message || "?" })); return false; }
  if (okKey) toast(t(okKey));
  await loadAll();
  return true;
}

// Bouton de suppression avec confirmation intégrée (pas de fenêtre « confirm »)
function confirmButton(label, question, yesLabel, onYes, cls = "btn btn-ghost btn-sm") {
  const wrap = h("span", { class: "people" });
  const btn = h("button", { class: cls, type: "button" }, label);
  wrap.append(btn);
  btn.addEventListener("click", () => {
    const yes = h("button", { class: "btn btn-danger btn-sm", type: "button" }, yesLabel);
    const no = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("a.cancel"));
    wrap.replaceChildren(h("span", {}, question), yes, no);
    no.addEventListener("click", () => wrap.replaceChildren(btn));
    yes.addEventListener("click", () => { yes.disabled = true; onYes(); });
  });
  return wrap;
}

function setCount(id, n, hot) {
  const el = document.getElementById(id);
  el.textContent = n;
  el.classList.toggle("hot", !!hot && n > 0);
}

function pageHead(title, sub, action) {
  return h("div", { class: "page-head" }, h("div", {}, h("h1", {}, title), sub ? h("p", {}, sub) : null), action || null);
}

function segmented(label, options, current, onPick) {
  return h("div", { class: "segmented", role: "group", "aria-label": label },
    options.map(([v, l]) => h("button", { type: "button", "aria-pressed": String(v === current), onclick: () => onPick(v) }, l)));
}

function render() {
  const panel = document.getElementById("panel");
  if (loadFailed) { panel.replaceChildren(h("p", { class: "err" }, t("a.loadErr"))); return; }
  if (!loaded) return;
  setCount("c-requests", state.requests.filter((r) => r.status === "nouvelle").length, true);
  setCount("c-observations", state.observations.filter((o) => o.status === "nouvelle").length, true);
  setCount("c-members", state.members.filter((m) => m.role === "candidat").length, true);
  setCount("c-testimonies", state.testimonies.filter((x) => x.status === "en_attente").length, true);
  setCount("c-contact", state.contact.filter((x) => x.status === "nouveau").length
    + (state.inbox || []).filter((x) => x.status === "nouveau").length, true);
  const view = { requests: viewRequests, observations: viewObservations, members: viewMembers, testimonies: viewTestimonies, contact: viewContact, stats: viewStats, settings: viewSettings }[tab];
  panel.replaceChildren(...(sansCode ? [h("p", { class: "notice warn", role: "alert" }, t("a.mfa.required"))] : []), view());
}

/* ===================== DEMANDES ===================== */
function viewRequests() {
  const open = state.requests.filter((r) => r.status !== "fermee");
  const unassigned = state.requests.filter((r) => r.status === "nouvelle").length;
  const newObs = state.observations.filter((o) => o.status === "nouvelle").length;
  const active = state.members.filter((m) => m.active && ["intercesseur", "admin"].includes(m.role)).length;

  const distBtn = h("button", { class: "btn btn-primary btn-sm", type: "button" }, t("a.distribute"));
  distBtn.addEventListener("click", async () => {
    distBtn.disabled = true;
    const { data, error } = await sb.rpc("distribute_new_requests");
    distBtn.disabled = false;
    if (error) { toast(t("a.distribute.err", { msg: error.message })); return; }
    toast(data ? t("a.distribute.done", { n: data }) : t("a.distribute.none"));
    loadAll();
  });

  const byStatus = state.requests.filter((r) =>
    requestFilter === "toutes" ? true :
    requestFilter === "ouvertes" ? r.status !== "fermee" : r.status === requestFilter);
  const hasCat = state.requests.length && "category" in state.requests[0];
  if (catFilter !== "toutes" && !byStatus.some((r) => (r.category || "autre") === catFilter)) catFilter = "toutes";
  const list = catFilter === "toutes" ? byStatus : byStatus.filter((r) => (r.category || "autre") === catFilter);

  const waitMsg = unassigned
    ? t(unassigned === 1 ? "a.req.waitOne" : "a.req.waitMany", { n: unassigned })
    : t("a.req.allAssigned");

  return h("div", { class: "stack", style: "gap:24px" },
    pageHead(t("a.req.title"), t("a.req.hello", { name: me.display_name || "" }) + " " + waitMsg, distBtn),
    h("div", { class: "tiles" },
      h("div", { class: "tile" }, h("span", { class: "num" }, open.length), h("span", { class: "lbl" }, t("a.t.open"))),
      h("div", { class: unassigned ? "tile hot" : "tile" }, h("span", { class: "num" }, unassigned), h("span", { class: "lbl" }, t("a.t.unassigned"))),
      h("div", { class: newObs ? "tile hot" : "tile" }, h("span", { class: "num" }, newObs), h("span", { class: "lbl" }, t("a.t.obs"))),
      h("div", { class: "tile" }, h("span", { class: "num" }, active), h("span", { class: "lbl" }, t("a.t.active")))),
    h("div", { class: "toolbar" },
      segmented(t("a.f.label"),
        [["ouvertes", t("a.f.open")], ["nouvelle", t("a.f.unassigned")], ["fermee", t("a.f.closed")], ["toutes", t("a.f.all")]],
        requestFilter, (v) => { requestFilter = v; render(); })),
    hasCat ? categoryFilter(byStatus, catFilter, (v) => { catFilter = v; render(); }) : null,
    h("div", { class: "list" },
      list.length ? list.map(requestCard) : h("p", { class: "empty" }, t("a.req.empty"))));
}

function requestCard(r) {
  const p = one(r.private);
  const assigned = r.assignments || [];
  const available = state.members.filter((m) => m.active && ["intercesseur", "admin"].includes(m.role) && !assigned.some((a) => a.member_id === m.id));

  const pick = h("select", { "aria-label": t("a.add.aria", { code: r.code }) },
    h("option", { value: "" }, t("a.add")),
    available.map((m) => h("option", { value: m.id }, m.display_name || t("a.m.member"))));
  pick.addEventListener("change", async () => {
    if (!pick.value) return;
    const ok = await act(sb.from("assignments").insert({ request_id: r.id, member_id: pick.value }), "a.assigned");
    if (ok && r.status === "nouvelle") await act(sb.from("prayer_requests").update({ status: "assignee" }).eq("id", r.id));
  });

  const toggle = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t(r.status === "fermee" ? "a.reopen" : "a.close"));
  toggle.addEventListener("click", () => act(
    sb.from("prayer_requests").update({ status: r.status === "fermee" ? (assigned.length ? "assignee" : "nouvelle") : "fermee" }).eq("id", r.id),
    r.status === "fermee" ? "a.reopened" : "a.closed"));

  const del = confirmButton(t("a.delete"), t("a.delete.q"), t("a.delete.yes"),
    () => act(sb.from("prayer_requests").delete().eq("id", r.id), "a.deleted"));

  const foot = h("div", { class: "item-foot" },
    assigned.length
      ? h("div", { class: "people" }, assigned.map((a) => {
          const rm = h("button", { type: "button", "aria-label": t("a.remove.aria", { name: memberName(a.member_id) }) }, "×");
          rm.addEventListener("click", () => act(sb.from("assignments").delete().eq("id", a.id), "a.removed"));
          return h("span", { class: a.prayed_at ? "person-chip done" : "person-chip" },
            avatar(a.member_id, memberName(a.member_id)), memberName(a.member_id) + (a.prayed_at ? t("a.hasPrayed") : ""), rm);
        }))
      : h("span", { class: "hint" }, t("a.noone")),
    h("span", { class: "spacer" }),
    available.length && r.status !== "fermee" ? pick : null,
    toggle, del);

  return h("article", { class: "item" },
    h("div", { class: "item-head" },
      h("span", { class: "code" }, r.code),
      h("span", { class: r.status === "nouvelle" ? "pill new" : r.status === "fermee" ? "pill" : "pill ok" }, statusLabel(r.status)),
      r.lang ? h("span", { class: "pill plain", lang: r.lang }, window.YE.langName(r.lang)) : null,
      h("span", { class: "meta" }, t("a.received", { when: relDate(r.created_at), date: fmtDate(r.expires_at) }))),
    h("div", { class: "identity" },
      h("span", {}, h("b", {}, t("a.person")), (p && p.first_name) || t("a.anon")),
      p && p.contact_value
        ? h("span", {}, h("b", {}, t(p.contact_method === "courriel" ? "contact.mail" : "contact.tel")), p.contact_value)
        : h("span", { class: "muted" }, t(r.wants_contact ? "a.missingContact" : "a.noContact"))),
    h("p", { class: "body", lang: r.lang || null }, r.body),
    translateButton(r.body, r.lang),
    h("div", { class: "tags" },
      "category" in r ? h("span", { class: "tag cat" }, catLabel(r.category)) : null,
      (r.needs || []).map((n) => h("span", { class: n === "priere" ? "tag" : "tag gold" }, needLabel(n)))),
    "category" in r ? categoryPicker(r, () => render()) : null,
    foot);
}

/* ===================== OBSERVATIONS ===================== */
function viewObservations() {
  const list = state.observations.filter((o) =>
    obsFilter === "toutes" ? true : obsFilter === "transmise" ? o.status === "transmise" : o.status !== "transmise");
  return h("div", { class: "stack", style: "gap:24px" },
    pageHead(t("a.obs.title"), t("a.obs.sub")),
    h("div", { class: "toolbar" },
      segmented(t("a.of.label"), [["a-traiter", t("a.of.todo")], ["transmise", t("a.of.sent")], ["toutes", t("a.f.all")]],
        obsFilter, (v) => { obsFilter = v; render(); })),
    h("div", { class: "list" }, list.length ? list.map(obsCard) : h("p", { class: "empty" }, t("a.obs.empty"))));
}

// Le message à envoyer, dans la langue choisie pour cette réponse
function replyTemplate(o, p, l) {
  const greeting = p.first_name ? t("reply.greet.name", { name: p.first_name }, l) : t("reply.greet", null, l);
  return greeting + "\n\n" + t("reply.body", { code: o.request.code }, l) + "\n\n" + o.body + "\n\n" + t("reply.end", null, l);
}

function obsCard(o) {
  const r = o.request;
  const p = r ? one(r.private) : null;
  const canReply = r && r.wants_contact && p && p.contact_value;

  let reply = null;
  if (canReply && o.status !== "transmise") {
    // Par défaut : la langue dans laquelle la personne a écrit sa demande
    const l = replyLang[o.id] || r.lang || lang();
    // Le modèle de réponse est dans le fichier de cette langue : on le charge s'il manque,
    // puis on redessine (sinon le modèle sortirait en anglais ou en français).
    if (!window.YE.hasLang(l) && !loadingLangs.has(l)) {
      loadingLangs.add(l);
      window.YE.loadLang(l).then(() => { loadingLangs.delete(l); render(); });
    }
    const ta = h("textarea", { id: "reply-" + o.id, maxlength: "4000" });
    ta.value = replyDrafts[o.id] ?? replyTemplate(o, p, l);
    ta.addEventListener("input", () => { replyDrafts[o.id] = ta.value; updateMail(); });

    const replyLangs = [...new Set(["fr", "en", r.lang].filter(Boolean))].map((c) => [c, window.YE.langName(c)]);
    const langPick = segmented(t("a.reply.lang"), replyLangs, l, (v) => {
      replyLang[o.id] = v;
      delete replyDrafts[o.id];   // nouvelle langue = nouveau modèle
      render();
    });

    const copy = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("a.copy"));
    copy.addEventListener("click", () => copyText(ta.value, ta, t("a.copied"), t("a.copySel")));
    const mailHref = () => "mailto:" + encodeURIComponent(p.contact_value) + "?subject=" + encodeURIComponent(t("reply.subject", null, l)) + "&body=" + encodeURIComponent(ta.value);
    const mail = p.contact_method === "courriel" && !EMAIL_REPLIES_ENABLED
      ? h("a", { class: "btn btn-secondary btn-sm", href: mailHref() }, t("a.openMail"))
      : null;
    // WhatsApp : lien wa.me qui ouvre WhatsApp avec le numéro et la réponse déjà écrite.
    // Le site n'envoie rien : l'admin appuie sur Envoyer dans WhatsApp Business.
    const waHref = () => "https://wa.me/" + p.contact_value.replace(/\D/g, "") + "?text=" + encodeURIComponent(ta.value);
    const wa = p.contact_method === "whatsapp"
      ? h("a", { class: "btn btn-primary btn-sm", href: waHref(), target: "_blank", rel: "noopener noreferrer" }, t("a.reply.wa"))
      : null;
    function updateMail() { if (mail) mail.href = mailHref(); if (wa) wa.href = waHref(); }

    // Envoi direct par la fonction « send-reply » (si elle est déployée)
    let sendNow = null;
    // Message d'erreur qui reste affiché (un « toast » disparaît trop vite pour être lu)
    const errBox = h("p", { class: "err", role: "alert", hidden: true });
    const showSendError = (msg) => { errBox.textContent = t("a.sendMail.err", { msg }); errBox.hidden = false; };
    if (EMAIL_REPLIES_ENABLED && p.contact_method === "courriel") {
      sendNow = h("button", { class: "btn btn-primary btn-sm", type: "button" }, t("a.sendMail"));
      sendNow.addEventListener("click", async () => {
        sendNow.disabled = true; sendNow.textContent = t("a.sendMail.sending"); errBox.hidden = true;
        let { data, error } = await sb.functions.invoke("send-reply", {
          body: { observation_id: o.id, subject: t("reply.subject", null, l), message: ta.value },
        });
        // En cas d'erreur, la vraie raison est dans la réponse de la fonction : on la lit
        if (error && error.context && typeof error.context.json === "function") {
          try { data = await error.context.json(); } catch { /* réponse sans JSON */ }
          if (!data?.error && error.context.status) data = { error: "HTTP " + error.context.status + (error.context.status === 404 ? " (fonction non déployée ?)" : "") };
        }
        sendNow.disabled = false; sendNow.textContent = t("a.sendMail");
        if (error || !data?.ok) { showSendError(data?.error || error?.message || "?"); return; }
        delete replyDrafts[o.id];
        toast(t("a.sendMail.done"));
        loadAll();
      });
    }

    const sent = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("a.markSent"));
    sent.addEventListener("click", async () => {
      const ok = await act(sb.from("observations").update({ status: "transmise" })   /* la date est posée par le serveur (migration 006) */.eq("id", o.id), "a.markedSent");
      if (ok) delete replyDrafts[o.id];
    });
    reply = h("div", { class: "reply" },
      h("div", { class: "toolbar" },
        h("label", { for: "reply-" + o.id }, t("a.reply.label", { name: p.first_name || t("a.reply.someone"), contact: p.contact_value })),
        langPick),
      h("span", { class: "hint" }, t(p.contact_method === "whatsapp" ? "a.reply.hintWa" : p.contact_method === "telephone" ? "a.reply.hintTel" : "a.reply.hintMail")),
      ta,
      h("div", { class: "people" }, sendNow, wa, copy, mail, sent),
      errBox);
  }

  // Écrire un nouveau courriel à la personne (par exemple après un premier envoi, ou si sa réponse
  // est arrivée seulement dans Gmail) : l'adresse vient de sa demande.
  const write = canReply && p.contact_method === "courriel"
    ? h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t("a.obs.write"))
    : null;
  if (write) write.addEventListener("click", () => writeTo(p.contact_value, r.code));
  const read = o.status === "nouvelle" ? h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t("a.markRead")) : null;
  if (read) read.addEventListener("click", () => act(sb.from("observations").update({ status: "lue" }).eq("id", o.id)));

  return h("article", { class: "item" },
    h("div", { class: "item-head" },
      h("span", { class: "code" }, r ? r.code : "—"),
      h("span", { class: o.status === "nouvelle" ? "pill new" : o.status === "transmise" ? "pill ok" : "pill" },
        o.status === "nouvelle" ? t("a.obs.st.new") : o.status === "transmise" ? t("a.obs.st.sentOn", { date: fmtDate(o.transmitted_at) }) : t("a.obs.st.read")),
      h("span", { class: "meta" }, t("a.obs.by", { name: memberName(o.member_id), when: relDate(o.created_at) }))),
    h("p", { class: "body" }, o.body),
    translateButton(o.body, "auto"),
    r ? h("details", {}, h("summary", { class: "hint", style: "cursor:pointer" }, t("a.seeRequest")),
      h("p", { class: "body muted", style: "margin-top:8px", lang: r.lang || null }, r.body),
      translateButton(r.body, r.lang)) : null,
    !canReply ? h("p", { class: "hint" }, t(r && r.wants_contact ? "a.obs.noDetails" : "a.obs.internal")) : null,
    reply,
    read || write ? h("div", { class: "item-foot" }, read, write) : null);
}

/* ===================== INTERCESSEURS ===================== */
function deleteAccountButton(m) {
  return confirmButton(t("a.m.deleteAcc"), t("a.m.delete.q"), t("a.delete.yes"),
    () => act(sb.rpc("delete_member", { p_id: m.id }), "a.m.deleted"));
}

// Langues, pays, fuseau et créneaux d'un membre, en une ligne lisible
function profileFacts(m) {
  const slots = state.availability.filter((a) => a.member_id === m.id);
  const facts = [];
  if (m.languages?.length) facts.push(h("span", {}, h("b", {}, t("a.m.langs")), m.languages.map(languageName).join(", ")));
  if (m.country) facts.push(h("span", {}, h("b", {}, t("a.m.country")), countryName(m.country)));
  if (m.timezone) facts.push(h("span", {}, h("b", {}, t("m.acc.tz")), m.timezone.replace(/_/g, " ")));
  facts.push(h("span", {}, h("b", {}, t("a.m.dispo")),
    slots.length ? slots.slice(0, 6).map(fmtSlot).join(" · ") + (slots.length > 6 ? " · +" + (slots.length - 6) : "") : t("a.m.noDispo")));
  return h("div", { class: "identity facts" }, facts);
}

// Grille 7 jours × 24 heures, dans le fuseau de l'admin : combien d'intercesseurs actifs sont disponibles
function coverageView() {
  const active = new Map(state.members.filter((m) => m.active && ["intercesseur", "admin"].includes(m.role)).map((m) => [m.id, m]));
  const cells = {};   // "jour-heure" → ensemble de membres
  state.availability.forEach((a) => {
    const m = active.get(a.member_id);
    if (!m) return;
    slotCells(a, m.timezone || "America/Toronto").forEach((k) => (cells[k] ||= new Set()).add(a.member_id));
  });
  const max = Math.max(1, ...Object.values(cells).map((x) => x.size));
  const empty = Object.keys(cells).length === 0;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const head = h("tr", {}, h("th", { scope: "col" }, ""), [1, 2, 3, 4, 5, 6, 7].map((d) => h("th", { scope: "col" }, dayName(d, "short"))));
  const rows = Array.from({ length: 24 }, (_, hr) => h("tr", {},
    h("th", { scope: "row" }, String(hr).padStart(2, "0") + " h"),
    [1, 2, 3, 4, 5, 6, 7].map((d) => {
      const n = cells[d + "-" + hr]?.size || 0;
      return h("td", { class: n ? "" : "gap", style: n ? "--a:" + (0.18 + 0.82 * n / max).toFixed(2) : null,
        title: t("a.cov.cell", { day: dayName(d), hour: hr, n }) }, n || "");
    })));

  // Langues : demandes ouvertes d'un côté, intercesseurs actifs qui la parlent de l'autre
  const open = state.requests.filter((r) => r.status !== "fermee");
  const codes = [...new Set([...open.map((r) => r.lang || "fr"), ...[...active.values()].flatMap((m) => m.languages || [])])];
  const langRows = codes.map((c) => {
    const req = open.filter((r) => (r.lang || "fr") === c).length;
    const ppl = [...active.values()].filter((m) => (m.languages || []).includes(c)).length;
    return h("tr", { class: req && !ppl ? "warn" : "" },
      h("th", { scope: "row", lang: c }, languageName(c)), h("td", {}, req), h("td", {}, ppl));
  });

  return h("div", { class: "stack", style: "gap:14px" },
    h("h2", { style: "font-size:1.4rem" }, t("a.cov.h")),
    h("p", { class: "hint" }, t("a.cov.p", { tz })),
    empty ? h("p", { class: "empty" }, t("a.cov.empty"))
      : h("div", { class: "cov-wrap" }, h("table", { class: "coverage" }, h("thead", {}, head), h("tbody", {}, rows))),
    h("table", { class: "lang-table" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("a.cov.lang")), h("th", { scope: "col" }, t("a.cov.req")), h("th", { scope: "col" }, t("a.cov.ppl")))),
      h("tbody", {}, langRows)));
}

function viewMembers() {
  const openLoad = (id) => state.requests.filter((r) => r.status !== "fermee" && (r.assignments || []).some((a) => a.member_id === id && !a.prayed_at)).length;
  const candidates = state.members.filter((m) => m.role === "candidat");
  const refused = state.members.filter((m) => m.role === "refuse");
  const team = state.members.filter((m) => ["intercesseur", "admin"].includes(m.role));

  const candCard = (m) => {
    const yes = h("button", { class: "btn btn-primary btn-sm", type: "button" }, t("a.m.accept"));
    yes.addEventListener("click", () => act(sb.from("profiles").update({ role: "intercesseur", active: true, approved_at: new Date().toISOString() }).eq("id", m.id), "a.m.accepted"));
    const no = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("a.m.refuse"));
    no.addEventListener("click", () => act(sb.from("profiles").update({ role: "refuse", active: false }).eq("id", m.id), "a.m.refused"));
    return h("article", { class: "item" },
      h("div", { class: "item-head" },
        avatar(m.id, m.display_name, "lg"),
        h("div", { class: "stack", style: "gap:0" }, h("b", {}, m.display_name || t("a.m.noName")), h("span", { class: "hint" }, m.church || t("a.m.noChurch"))),
        h("span", { class: "meta" }, t("a.m.signedUp", { when: relDate(m.created_at) }))),
      h("p", { class: "body" }, m.motivation || t("a.m.noMotivation")),
      profileFacts(m),
      h("div", { class: "tags" }, m.engagement_at
        ? h("span", { class: "pill ok" }, t("a.m.pledgeOk"))
        : h("span", { class: "pill new" }, t("a.m.pledgeNo"))),
      h("div", { class: "item-foot" }, yes, no, h("span", { class: "spacer" }), deleteAccountButton(m)));
  };

  const teamCard = (m) => {
    const isMe = m.id === me.id;
    const toggle = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t(m.active ? "a.m.pause" : "a.m.resume"));
    toggle.addEventListener("click", () => act(sb.from("profiles").update({ active: !m.active }).eq("id", m.id), m.active ? "a.m.pausedToast" : "a.m.resumedToast"));
    return h("article", { class: "item member" },
      avatar(m.id, m.display_name, "lg"),
      h("div", { class: "info" },
        h("b", {}, (m.display_name || t("a.m.noName")) + (isMe ? t("a.m.you") : "")),
        h("span", {}, t(m.role === "admin" ? "role.admin" : "role.int") + " · " + t("a.m.load", { n: openLoad(m.id) }))),
      h("span", { class: m.active ? "pill ok" : "pill" }, t(m.active ? "a.m.active" : "a.m.paused")),
      isMe ? null : toggle,
      isMe ? null : deleteAccountButton(m),
      profileFacts(m));
  };

  const refusedCard = (m) => h("article", { class: "item member" },
    avatar(m.id, m.display_name, "lg"),
    h("div", { class: "info" }, h("b", {}, m.display_name || t("a.m.noName")), h("span", {}, t("a.m.signedUp", { when: relDate(m.created_at) }))),
    deleteAccountButton(m));

  return h("div", { class: "stack", style: "gap:24px" },
    pageHead(t("a.nav.members"), t("a.m.sub")),
    h("h2", { style: "font-size:1.4rem" }, t("a.m.cand")),
    candidates.length ? h("div", { class: "list" }, candidates.map(candCard)) : h("p", { class: "empty" }, t("a.m.noCand")),
    h("h2", { style: "font-size:1.4rem" }, t("a.m.team")),
    h("div", { class: "grid-2" }, team.map(teamCard)),
    coverageView(),
    refused.length ? h("h2", { style: "font-size:1.4rem" }, t("a.m.refusedList")) : null,
    refused.length ? h("p", { class: "hint" }, t("a.m.refusedHint")) : null,
    refused.length ? h("div", { class: "grid-2" }, refused.map(refusedCard)) : null);
}

/* ===================== TÉMOIGNAGES ===================== */
function viewTestimonies() {
  const list = state.testimonies.filter((x) => x.status === tstFilter);
  const card = (x) => {
    const publish = h("button", { class: "btn btn-primary btn-sm", type: "button" }, t("a.tst.publish"));
    publish.addEventListener("click", () => act(sb.from("testimonies").update({ status: "publie" }).eq("id", x.id), "a.tst.published"));
    const unpublish = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("a.tst.unpublish"));
    unpublish.addEventListener("click", () => act(sb.from("testimonies").update({ status: "en_attente" }).eq("id", x.id), "a.tst.unpublished"));
    const refuse = h("button", { class: "btn btn-secondary btn-sm", type: "button" }, t("a.tst.refuse"));
    refuse.addEventListener("click", () => act(sb.from("testimonies").update({ status: "refuse" }).eq("id", x.id), "a.tst.refused"));
    const del = confirmButton(t("a.delete"), t("a.m.delete.q"), t("a.delete.yes"),
      () => act(sb.from("testimonies").delete().eq("id", x.id), "a.tst.deleted"));
    return h("article", { class: "item" },
      h("div", { class: "item-head" },
        h("span", { class: x.status === "publie" ? "pill ok" : x.status === "refuse" ? "pill" : "pill new" }, t("a.tst.st." + x.status)),
        h("span", { class: "pill plain" }, (x.lang || "fr").toUpperCase()),
        h("span", { class: x.social_consent_at ? "pill ok" : "pill plain" }, t(x.social_consent_at ? "a.tst.social" : "a.tst.noSocial")),
        h("span", { class: "meta" }, t("a.tst.by", { name: x.display_name || t("tst.anon"), when: relDate(x.created_at) }))),
      h("p", { class: "body" }, x.body),
      h("div", { class: "item-foot" },
        x.status !== "publie" ? publish : unpublish,
        x.status === "en_attente" ? refuse : null,
        h("span", { class: "spacer" }), del));
  };
  return h("div", { class: "stack", style: "gap:24px" },
    pageHead(t("a.nav.tst"), t("a.tst.sub")),
    h("p", { class: "hint" }, t("a.tst.socialHint")),
    h("div", { class: "toolbar" },
      segmented(t("a.nav.tst"), [["en_attente", t("a.tst.f.pending")], ["publie", t("a.tst.f.published")], ["refuse", t("a.tst.f.refused")]],
        tstFilter, (v) => { tstFilter = v; render(); })),
    h("div", { class: "list" }, list.length ? list.map(card) : h("p", { class: "empty" }, t("a.tst.empty"))));
}

/* ===================== MESSAGES (« Nous contacter ») ===================== */
function viewContact() {
  const list = state.contact.filter((x) => contactFilter === "all" || x.status !== "traite");
  const setStatus = (x, status) => act(sb.from("contact_messages").update({ status }).eq("id", x.id), "a.ct.saved");
  const card = (x) => {
    const btn = (key, status, cls = "btn btn-secondary btn-sm") => {
      const b = h("button", { class: cls, type: "button" }, t(key));
      b.addEventListener("click", () => setStatus(x, status));
      return b;
    };
    const del = confirmButton(t("a.ct.del"), t("a.ct.del.q"), t("a.ct.del.yes"),
      () => act(sb.from("contact_messages").delete().eq("id", x.id), "a.ct.deleted"));
    // Le courriel reste du texte : un clic le copie (pour répondre depuis ta messagerie)
    let reply;
    if (x.email) {
      const copy = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t("a.ct.copy"));
      copy.addEventListener("click", () => copyText(x.email, null, t("a.ct.copied"), t("a.copySel")));
      reply = h("span", { class: "people" }, h("b", {}, t("a.ct.reply") + " : "), h("span", { class: "email" }, x.email), copy);
    } else {
      reply = h("span", { class: "muted" }, t("a.ct.noemail"));
    }
    const pillCls = { nouveau: "pill new", en_cours: "pill", traite: "pill ok" }[x.status] || "pill";
    return h("article", { class: "item" },
      h("div", { class: "item-head" },
        h("span", { class: pillCls }, t("a.ct.st." + x.status)),
        h("span", { class: "tag" }, t("ct.k." + x.kind)),
        x.lang && x.lang !== lang() ? h("span", { class: "pill plain", lang: x.lang }, window.YE.langName(x.lang)) : null,
        h("span", { class: "meta" }, relDate(x.created_at))),
      h("p", { class: "body", lang: x.lang || null }, x.body),
      x.lang && x.lang !== lang() ? translateButton(x.body, x.lang) : null,
      h("div", { class: "identity facts" },
        x.member_id ? h("span", {}, t("a.ct.member", { name: memberName(x.member_id) })) : null,
        x.page ? h("span", {}, h("b", {}, t("a.ct.page")), x.page) : null,
        x.tech ? h("span", {}, h("b", {}, t("a.ct.tech")), x.tech) : null),
      h("div", {}, reply),
      h("div", { class: "item-foot" },
        x.status === "nouveau" ? btn("a.ct.progress", "en_cours") : null,
        x.status !== "traite" ? btn("a.ct.done", "traite", "btn btn-primary btn-sm") : btn("a.ct.reopen", "en_cours"),
        h("span", { class: "spacer" }), del));
  };
  const newMail = (state.inbox || []).filter((x) => x.status === "nouveau").length;
  const newForm = state.contact.filter((x) => x.status === "nouveau").length;
  const source = segmented(t("a.ct.source"), [
    ["form", t("a.ct.src.form") + (newForm ? " · " + newForm : "")],
    ["mail", t("a.ct.src.mail") + (newMail ? " · " + newMail : "")],
  ], inboxSource, (v) => { inboxSource = v; render(); });
  if (inboxSource === "mail") return h("div", { class: "stack", style: "gap:24px" }, pageHead(t("a.ct.title"), t("a.ct.sub")), source, viewInbox());
  return h("div", { class: "stack", style: "gap:24px" },
    pageHead(t("a.ct.title"), t("a.ct.sub")),
    source,
    state.contactMissing ? h("p", { class: "err" }, t("a.ct.migration")) : null,
    h("div", { class: "toolbar" },
      segmented(t("a.nav.contact"), [["open", t("a.ct.open")], ["all", t("a.ct.all")]], contactFilter, (v) => { contactFilter = v; render(); })),
    h("div", { class: "list" }, list.length ? list.map(card) : h("p", { class: "empty" }, t("a.ct.empty"))));
}

/* ----- Courriels reçus sur contact@ et equipe@ (migration 014) ----- */
// Le texte arrive par le programme Cloudflare « courriel-entrant » ; une copie reste dans Gmail.
// La réponse part de la même adresse, par la fonction « repondre-courriel ».
let mailFilter = "open";
function viewInbox() {
  if (state.inboxMissing) return h("p", { class: "err" }, t("a.mail.migration"));
  const list = state.inbox.filter((x) =>
    mailFilter === "all" ? true : mailFilter === "spam" ? x.status === "pourriel" : !["archive", "pourriel"].includes(x.status));
  const setStatus = (x, status) => act(sb.from("inbound_emails").update({ status }).eq("id", x.id), "a.ct.saved");
  const pill = { nouveau: "pill new", lu: "pill", repondu: "pill ok", archive: "pill plain", pourriel: "pill plain" };

  const card = (x) => {
    const from = x.mailbox + "@yachadezer.com";
    const ta = h("textarea", { id: "mail-" + x.id, rows: "5", maxlength: "8000", placeholder: t("a.mail.ph") });
    ta.value = mailDrafts[x.id] ?? "";
    ta.addEventListener("input", () => { mailDrafts[x.id] = ta.value; });
    const send = h("button", { class: "btn btn-primary btn-sm", type: "button" }, t("a.mail.send", { from }));
    const pj = piecesPicker("reply-" + x.id);
    send.addEventListener("click", async () => {
      const message = ta.value.trim();
      if (message.length < 2) { toast(t("a.mail.empty.msg")); return; }
      send.disabled = true;
      let attachments;
      try { attachments = await pj.read(); } catch (e) { send.disabled = false; toast(t("a.pj.err.read", { name: e.message })); return; }
      const { data, error } = await sb.functions.invoke("repondre-courriel", { body: { email_id: x.id, message, attachments } });
      send.disabled = false;
      let msg = data && data.error;
      if (error && !msg) { try { msg = (await error.context.json()).error; } catch (e) { msg = error.message; } }
      if (error || !data || !data.ok) { toast(t("a.mail.err", { msg: msg || "?" })); return; }
      delete mailDrafts[x.id];
      pj.clear();
      toast(t("a.mail.sent", { from }));
      await loadAll();
    });
    const btn = (key, status) => {
      const b = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t(key));
      b.addEventListener("click", () => setStatus(x, status));
      return b;
    };
    return h("article", { class: "item" },
      h("div", { class: "item-head" },
        h("span", { class: pill[x.status] || "pill" }, t("a.mail.st." + x.status)),
        h("span", { class: "tag" }, from),
        x.has_attachments ? h("span", { class: "pill plain" }, t("a.mail.attach")) : null,
        h("span", { class: "meta" }, relDate(x.received_at))),
      h("p", {}, h("b", {}, x.from_name ? x.from_name + " · " : ""), h("span", { class: "email" }, x.from_email)),
      h("p", { class: "mail-subject" }, x.subject || t("a.mail.nosubject")),
      h("p", { class: "body mail-body" }, x.body || t("a.mail.nobody")),
      (x.replies || []).length ? h("div", { class: "obs-list" },
        [...x.replies].sort((a, b) => a.sent_at.localeCompare(b.sent_at)).map((r) =>
          h("div", { class: "testi-box" },
            h("span", { class: "hint" }, t("a.mail.replied", { from, when: relDate(r.sent_at) })),
            h("p", { class: "mail-body" }, r.body),
            pjLine(r.attachment_names)))) : null,
      x.status === "pourriel" ? null : h("div", { class: "field" },
        h("label", { for: "mail-" + x.id }, t("a.mail.reply", { to: x.from_email })), ta),
      x.status === "pourriel" ? null : pj.el,
      h("div", { class: "item-foot" },
        x.status === "pourriel" ? null : send,
        x.status === "nouveau" ? btn("a.mail.read", "lu") : null,
        x.status === "archive" || x.status === "pourriel" ? btn("a.ct.reopen", "lu") : btn("a.mail.archive", "archive"),
        h("span", { class: "spacer" }),
        x.status === "pourriel" ? null : btn("a.mail.spam", "pourriel")));
  };
  const newBtn = h("button", { class: compose.open ? "btn btn-secondary btn-sm" : "btn btn-primary btn-sm", type: "button" },
    t(compose.open ? "a.mail.new.cancel" : "a.mail.new"));
  newBtn.addEventListener("click", () => { compose.open = !compose.open; render(); });
  const sentCard = (x) => h("article", { class: "item" },
    h("div", { class: "item-head" },
      h("span", { class: "pill ok" }, t("a.mail.f.sent")),
      h("span", { class: "tag" }, x.mailbox + "@yachadezer.com"),
      h("span", { class: "meta" }, relDate(x.sent_at))),
    h("p", {}, t("a.mail.to.short"), " ", h("span", { class: "email" }, x.to_email)),
    h("p", { class: "mail-subject" }, x.subject),
    h("p", { class: "body mail-body" }, x.body),
    pjLine(x.attachment_names));
  const body = mailFilter === "sent"
    ? (state.outboxMissing ? h("p", { class: "err" }, t("a.mail.sent.migration"))
      : h("div", { class: "list" }, state.outbox.length ? state.outbox.map(sentCard) : h("p", { class: "empty" }, t("a.mail.sentList.empty"))))
    : h("div", { class: "list" }, list.length ? list.map(card) : h("p", { class: "empty" }, t("a.mail.empty")));
  return h("div", { class: "stack", style: "gap:16px" },
    h("p", { class: "muted" }, t("a.mail.sub")),
    h("div", { class: "toolbar" },
      segmented(t("a.ct.src.mail"), [["open", t("a.ct.open")], ["sent", t("a.mail.f.sent")], ["spam", t("a.mail.f.spam")], ["all", t("a.ct.all")]], mailFilter, (v) => { mailFilter = v; render(); }),
      h("span", { class: "spacer" }), newBtn),
    compose.open ? composeCard() : null,
    body);
}

// Pièces jointes d'un courriel de l'admin : jusqu'à 3 fichiers, 4 Mo chacun, 5 Mo en tout.
// Les fichiers choisis restent en mémoire (pickedFiles) le temps d'écrire, même si l'écran se redessine.
// La fonction serveur revérifie tout (_shared/pieces.ts) : ces contrôles-ci servent à prévenir tôt.
const pickedFiles = {};
const PJ_EXT = ["pdf", "jpg", "jpeg", "png", "gif", "webp", "heic", "txt", "doc", "docx", "odt", "rtf", "xls", "xlsx", "ods", "csv", "ppt", "pptx", "odp"];
const kb = (n) => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " Ko" : (n / 1024 / 1024).toFixed(1).replace(".", ",") + " Mo");
function piecesPicker(key) {
  const files = (pickedFiles[key] ||= []);
  const input = h("input", { type: "file", multiple: true, hidden: true, accept: PJ_EXT.map((e) => "." + e).join(",") });
  const list = h("div", { class: "pj-list" });
  const btn = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t("a.pj.add"));
  const draw = () => {
    list.replaceChildren(...files.map((f, i) => {
      const x = h("button", { class: "pj-del", type: "button", "aria-label": t("a.pj.remove", { name: f.name }) }, "×");
      x.addEventListener("click", () => { files.splice(i, 1); draw(); });
      return h("span", { class: "pj-chip" }, f.name + " · " + kb(f.size), x);
    }));
    btn.disabled = files.length >= 3;
  };
  btn.addEventListener("click", () => input.click());
  input.addEventListener("change", () => {
    for (const f of input.files) {
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      if (files.length >= 3) { toast(t("a.pj.err.count")); break; }
      if (!f.name.includes(".") || !PJ_EXT.includes(ext)) { toast(t("a.pj.err.type", { name: f.name })); continue; }
      if (f.size > 4 * 1024 * 1024) { toast(t("a.pj.err.size", { name: f.name })); continue; }
      if (files.reduce((n, g) => n + g.size, 0) + f.size > 5 * 1024 * 1024) { toast(t("a.pj.err.total")); continue; }
      files.push(f);
    }
    input.value = "";
    draw();
  });
  draw();
  // Lit les fichiers en base64 pour l'envoi
  const read = () => Promise.all(files.map((f) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ name: f.name, content: String(r.result).split(",")[1] || "" });
    r.onerror = () => reject(new Error(f.name));
    r.readAsDataURL(f);
  })));
  const clear = () => { files.length = 0; draw(); };
  return { el: h("div", { class: "pj" }, btn, input, list, h("p", { class: "hint" }, t("a.pj.hint"))), read, clear };
}
const pjLine = (names) => (names && names.length ? h("p", { class: "hint" }, "📎 " + names.join(" · ")) : null);

// Écrire un NOUVEAU courriel à une adresse tapée par l'admin (par exemple une personne
// dont le message est arrivé avant les « Courriels reçus », seulement dans Gmail).
function composeCard() {
  const from = () => compose.mailbox + "@yachadezer.com";
  const to = h("input", { id: "cmp-to", type: "email", autocomplete: "off", maxlength: "254", placeholder: "nom@exemple.com" });
  const subject = h("input", { id: "cmp-subject", type: "text", maxlength: "300" });
  const msg = h("textarea", { id: "cmp-msg", rows: "7", maxlength: "8000", placeholder: t("a.mail.ph") });
  to.value = compose.to; subject.value = compose.subject; msg.value = compose.message;
  to.addEventListener("input", () => { compose.to = to.value; });
  subject.addEventListener("input", () => { compose.subject = subject.value; });
  msg.addEventListener("input", () => { compose.message = msg.value; });
  const pj = piecesPicker("compose");
  const errBox = h("p", { class: "err", role: "alert", hidden: true });
  const fail = (text) => { errBox.textContent = text; errBox.hidden = false; };
  const send = h("button", { class: "btn btn-primary btn-sm", type: "button" }, t("a.mail.send", { from: from() }));
  send.addEventListener("click", async () => {
    errBox.hidden = true;
    const dest = to.value.trim();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]{2,}$/.test(dest)) return fail(t("a.mail.new.err.to"));
    if (!subject.value.trim()) return fail(t("a.mail.new.err.subject"));
    if (msg.value.trim().length < 2) return fail(t("a.mail.empty.msg"));
    send.disabled = true;
    let attachments;
    try { attachments = await pj.read(); } catch (e) { send.disabled = false; return fail(t("a.pj.err.read", { name: e.message })); }
    const { data, error } = await sb.functions.invoke("envoyer-courriel", {
      body: { mailbox: compose.mailbox, to: dest, subject: subject.value.trim(), message: msg.value.trim(), attachments },
    });
    send.disabled = false;
    let why = data && data.error;
    if (error && !why) {
      try { why = (await error.context.json()).error; } catch (e) { why = error.message; }
      if (error.context && error.context.status === 404) why = "fonction envoyer-courriel non déployée";
    }
    if (error || !data || !data.ok) return fail(t("a.mail.err", { msg: why || "?" }));
    toast(t("a.mail.new.sent", { to: dest, from: from() }));
    Object.assign(compose, { open: false, to: "", subject: "", message: "" });
    pj.clear();
    mailFilter = "sent";
    await loadAll();
  });
  return h("section", { class: "item compose" },
    h("h3", {}, t("a.mail.new.title")),
    h("p", { class: "hint" }, t("a.mail.new.hint")),
    segmented(t("a.mail.from"), [["contact", "contact@yachadezer.com"], ["equipe", "equipe@yachadezer.com"]], compose.mailbox, (v) => { compose.mailbox = v; render(); }),
    h("div", { class: "field" }, h("label", { for: "cmp-to" }, t("a.mail.to")), to),
    h("div", { class: "field" }, h("label", { for: "cmp-subject" }, t("a.mail.subject")), subject),
    h("div", { class: "field" }, h("label", { for: "cmp-msg" }, t("a.mail.msg")), msg),
    pj.el,
    errBox,
    h("div", { class: "item-foot" }, send));
}

// Depuis une observation : ouvrir « Nouveau courriel » avec l'adresse de la personne déjà remplie
function writeTo(email, code) {
  Object.assign(compose, { open: true, mailbox: "contact", to: email, subject: compose.subject || "Yachad Ezer · " + code });
  tab = "contact"; inboxSource = "mail"; mailFilter = "open";
  document.querySelectorAll("[data-tab]").forEach((x) => (x.dataset.tab === "contact" ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current")));
  render();
  scrollToTop();
}

/* ===================== STATISTIQUES ===================== */
// Tout est calculé ici, dans le navigateur, à partir des données déjà chargées.
// Les demandes sont effacées après 6 mois : les chiffres portent sur cette période.
const DAY = 86400000;
function weekStart(d) {   // lundi 0 h de la semaine de la date d
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
function fmtDelay(ms) {
  const hours = ms / 3600000;
  if (hours < 1) return t("a.st.lessHour");
  if (hours < 48) return t("a.st.hours", { n: Math.round(hours) });
  return t("a.st.days", { n: Math.round(hours / 24) });
}
// Barres horizontales : une seule couleur (l'or du site), le chiffre écrit à côté de chaque barre.
function barList(rows, labelOf) {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  const total = rows.reduce((a, [, n]) => a + n, 0) || 1;
  return h("ul", { class: "hbars" }, rows.map(([k, n]) =>
    h("li", { title: labelOf(k) + " : " + n + " (" + Math.round((n / total) * 100) + " %)" },
      h("span", { class: "hb-label" }, labelOf(k)),
      h("span", { class: "hb-track" }, h("span", { class: "hb-fill", style: "width:" + Math.max(2, (n / max) * 100) + "%" })),
      h("span", { class: "hb-num" }, n + " · " + Math.round((n / total) * 100) + " %"))));
}
// Nom d'une catégorie : les textes « cat.… » arrivent avec la PR des catégories (migration 010).
// Tant qu'ils manquent, on affiche le code tel quel (famille, sante…).
function catName(k) {
  const key = ["cat", k].join(".");
  const v = t(key);
  return v && v !== key ? v : k;
}
function viewStats() {
  const now = Date.now();
  const reqs = state.requests;
  const last30 = reqs.filter((r) => now - new Date(r.created_at) < 30 * DAY).length;
  const allAssign = reqs.flatMap((r) => r.assignments || []);
  const prayed7 = allAssign.filter((a) => a.prayed_at && now - new Date(a.prayed_at) < 7 * DAY).length;

  // Délai entre l'arrivée d'une demande et la première prière cochée
  const delays = reqs.map((r) => {
    const first = (r.assignments || []).map((a) => a.prayed_at).filter(Boolean).sort()[0];
    return first ? new Date(first) - new Date(r.created_at) : null;
  }).filter((x) => x != null && x >= 0);
  const avg = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : null;
  const waiting = reqs.filter((r) => r.status !== "fermee" && !(r.assignments || []).some((a) => a.prayed_at)).length;

  // Demandes par semaine (8 dernières semaines)
  const start = weekStart(now - 7 * 7 * DAY);
  const weeks = Array.from({ length: 8 }, (_, i) => new Date(start.getTime() + i * 7 * DAY));
  const perWeek = weeks.map((w) => reqs.filter((r) => { const d = new Date(r.created_at); return d >= w && d < new Date(w.getTime() + 7 * DAY); }).length);
  const maxW = Math.max(1, ...perWeek);
  const locale = document.documentElement.lang || undefined;
  const wkLabel = (d) => d.toLocaleDateString(locale, { day: "numeric", month: "short" });

  const count = (keyOf) => {
    const m = new Map();
    reqs.forEach((r) => { const k = keyOf(r); if (k) m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const byLang = count((r) => r.lang || "fr");
  const byCat = state.categories ? count((r) => state.categories.get(r.id) || "autre") : null;

  const tile = (num, lbl) => h("div", { class: "tile" }, h("span", { class: "num" }, num), h("span", { class: "lbl" }, lbl));
  return h("div", { class: "stack", style: "gap:24px" },
    pageHead(t("a.st.title"), t("a.st.sub")),
    h("div", { class: "tiles" },
      tile(last30, t("a.st.req30")),
      tile(prayed7, t("a.st.prayed7")),
      tile(avg == null ? "—" : fmtDelay(avg), t("a.st.delay")),
      tile(waiting, t("a.st.waiting"))),
    h("section", { class: "form-card stack", "aria-labelledby": "st-weeks" },
      h("h2", { id: "st-weeks", class: "card-title" }, t("a.st.weeks")),
      h("div", { class: "vbars", role: "img", "aria-label": t("a.st.weeks") + " : " + perWeek.join(", ") },
        perWeek.map((n, i) => h("div", { class: "vb", title: t("a.st.weekOf", { date: wkLabel(weeks[i]) }) + " : " + n },
          h("span", { class: "vb-num" }, n),
          h("span", { class: "vb-bar", style: "height:" + (n ? Math.max(4, (n / maxW) * 100) : 0) + "%" }),
          h("span", { class: "vb-lbl" }, wkLabel(weeks[i])))))),
    h("div", { class: "stats-2" },
      h("section", { class: "form-card stack", "aria-labelledby": "st-lang" },
        h("h2", { id: "st-lang", class: "card-title" }, t("a.st.byLang")),
        byLang.length ? barList(byLang, (k) => window.YE.langName(k)) : h("p", { class: "empty" }, t("a.st.none"))),
      byCat ? h("section", { class: "form-card stack", "aria-labelledby": "st-cat" },
        h("h2", { id: "st-cat", class: "card-title" }, t("a.st.byCat")),
        byCat.length ? barList(byCat, catName) : h("p", { class: "empty" }, t("a.st.none"))) : null),
    h("p", { class: "hint" }, t("a.st.note")));
}

/* ===================== VERSET DU JOUR ===================== */
// L'admin prépare les versets à l'avance. L'accueil montre celui du jour, dans la langue du visiteur.
function verseCard() {
  const box = h("section", { class: "form-card stack", style: "max-width:560px;gap:14px", "aria-labelledby": "vd-h" });
  const title = h("h2", { id: "vd-h", class: "card-title" }, t("a.vd.title"));
  if (state.versesMissing) {
    box.append(title, h("p", { class: "notice warn" }, t("a.vd.missing")));
    return box;
  }
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const date = h("input", { type: "date", id: "vd-date", value: today });
  const langSel = h("select", { id: "vd-lang" }, window.YE.langs().map((c) => h("option", { value: c, selected: c === "fr" }, window.YE.langName(c))));
  const body = h("textarea", { id: "vd-body", maxlength: "600", rows: "3" });
  const ref = h("input", { type: "text", id: "vd-ref", maxlength: "120", placeholder: "Psaume 23.1 · Louis Segond 1910" });
  const save = h("button", { class: "btn btn-primary", type: "button" }, t("a.vd.save"));
  save.addEventListener("click", async () => {
    if (body.value.trim().length < 3 || ref.value.trim().length < 2 || !date.value) { toast(t("a.vd.incomplete")); return; }
    save.disabled = true;
    // Même date et même langue : on remplace le verset (pas de doublon).
    await act(sb.from("daily_verses").upsert({ verse_date: date.value, lang: langSel.value, body: body.value.trim(), reference: ref.value.trim() },
      { onConflict: "verse_date,lang" }), "a.vd.saved");
    save.disabled = false;
  });
  const list = state.verses.slice(0, 14);
  box.append(title,
    h("p", { class: "muted" }, t("a.vd.explain")),
    h("div", { class: "field" }, h("label", { for: "vd-date" }, t("a.vd.date")), date),
    h("div", { class: "field" }, h("label", { for: "vd-lang" }, t("a.vd.lang")), langSel),
    h("div", { class: "field" }, h("label", { for: "vd-body" }, t("a.vd.body")), body),
    h("div", { class: "field" }, h("label", { for: "vd-ref" }, t("a.vd.ref")), ref),
    save,
    list.length ? h("ul", { class: "verse-admin" }, list.map((v) => h("li", {},
      h("div", {}, h("b", {}, v.verse_date), " · ", window.YE.langName(v.lang), v.verse_date > today ? h("span", { class: "pill plain" }, t("a.vd.planned")) : null),
      h("p", { lang: v.lang }, "« " + v.body + " » — " + v.reference),
      confirmButton(t("a.vd.del"), t("a.vd.delQ"), t("a.vd.delYes"),
        () => act(sb.from("daily_verses").delete().eq("id", v.id), "a.vd.deleted"))))) : h("p", { class: "hint" }, t("a.vd.none")));
  return box;
}

/* ===================== RÉGLAGES ===================== */
function viewSettings() {
  const s = state.settings || { auto_assign: true, per_request: 2 };
  const auto = h("input", { type: "checkbox", id: "set-auto", checked: s.auto_assign });
  const per = h("input", { type: "number", id: "set-per", min: "1", max: "10", value: String(s.per_request) });
  const save = h("button", { class: "btn btn-primary", type: "button" }, t("a.s.save"));
  save.addEventListener("click", () => {
    const n = Math.min(10, Math.max(1, parseInt(per.value, 10) || 2));
    act(sb.from("app_settings").update({ auto_assign: auto.checked, per_request: n }).eq("id", 1), "a.s.saved");
  });
  return h("div", { class: "stack", style: "gap:24px" },
    pageHead(t("a.nav.settings"), t("a.s.sub")),
    h("div", { class: "form-card stack", style: "max-width:560px;gap:20px" },
      h("p", { class: "muted" }, t("a.s.explain")),
      h("label", { class: "check" }, auto, h("span", {}, h("b", {}, t("a.s.auto")), h("br"), h("span", { class: "hint" }, t("a.s.auto.hint")))),
      h("div", { class: "field" }, h("label", { for: "set-per" }, t("a.s.per")), per),
      save),
    verseCard(),
    mfaCard(),
    annonceCard());
}

// Double authentification (TOTP) du compte admin : activer, ajouter une application de secours.
function mfaCard() {
  const box = h("div", { class: "form-card stack", style: "max-width:560px;gap:14px" });
  const err = h("p", { class: "err", role: "alert", hidden: true });
  const fail = (msg) => { err.textContent = msg; err.hidden = false; };

  async function render() {
    err.hidden = true;
    const { data, error } = await sb.auth.mfa.listFactors();
    if (error) { box.replaceChildren(err); fail(t("a.mfa.err", { msg: error.message })); return; }
    const verified = data.totp || [];
    const start = h("button", { class: verified.length ? "btn btn-secondary" : "btn btn-primary", type: "button" },
      t(verified.length ? "a.mfa.addBackup" : "a.mfa.enable"));
    start.addEventListener("click", () => enroll(data.all || []));
    box.replaceChildren(
      h("h2", { style: "font-size:1.15rem;margin:0" }, t("a.mfa.title")),
      h("p", { class: verified.length ? "notice" : "notice warn" },
        verified.length ? t("a.mfa.on", { n: verified.length }) : t("a.mfa.off")),
      start,
      h("p", { class: "hint" }, t("a.mfa.recovery")),
      err);
  }

  async function enroll(all) {
    err.hidden = true;
    // Ménage : une tentative abandonnée laisse un facteur « non vérifié » ; on le retire.
    for (const f of all.filter((x) => x.status === "unverified")) await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Yachad Ezer " + new Date().toISOString().slice(0, 16).replace("T", " "),
    });
    if (error) { fail(t("a.mfa.err", { msg: error.message })); return; }

    const code = h("input", { type: "text", id: "mfa-new", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", pattern: "[0-9]{6}" });
    const ok = h("button", { class: "btn btn-primary", type: "button" }, t("a.mfa.confirm"));
    const cancel = h("button", { class: "btn btn-secondary", type: "button" }, t("a.mfa.cancel"));
    cancel.addEventListener("click", async () => { await sb.auth.mfa.unenroll({ factorId: data.id }); render(); });
    ok.addEventListener("click", async () => {
      err.hidden = true;
      const v = code.value.replace(/\s/g, "");
      if (!/^\d{6}$/.test(v)) { fail(t("a.mfa.badCode")); return; }
      ok.disabled = true;
      const { error: e2 } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: v });
      ok.disabled = false;
      if (e2) { fail(t("a.mfa.badCode")); code.select(); return; }
      toast(t("a.mfa.done"));
      render();
    });
    box.replaceChildren(
      h("h2", { style: "font-size:1.15rem;margin:0" }, t("a.mfa.title")),
      h("p", {}, t("a.mfa.step1")),
      h("p", {}, t("a.mfa.step2")),
      h("img", { src: data.totp.qr_code, alt: "QR", width: "200", height: "200", style: "background:#fff;padding:8px;border-radius:12px" }),
      h("p", { class: "hint" }, t("a.mfa.key") + " : ", h("code", { style: "user-select:all;word-break:break-all" }, data.totp.secret)),
      h("div", { class: "field" }, h("label", { for: "mfa-new" }, t("a.mfa.step3")), code),
      h("div", { class: "toolbar" }, ok, cancel),
      err);
    code.focus();
  }

  render();
  return box;
}

// Annonce par courriel (fonction « annonce ») : aperçu, essai, puis envoi par lots.
function annonceCard() {
  const out = h("p", { class: "muted", role: "status" });
  const langs = h("p", { class: "hint" });
  const err = h("p", { class: "err", role: "alert", hidden: true });
  const confirm = h("input", { type: "text", id: "ann-confirm", autocomplete: "off", spellcheck: "false", placeholder: "ENVOYER" });
  const bPreview = h("button", { class: "btn btn-secondary", type: "button" }, t("a.ann.preview"));
  const bTest = h("button", { class: "btn btn-secondary", type: "button" }, t("a.ann.test"));
  const bSend = h("button", { class: "btn btn-primary", type: "button", disabled: true }, t("a.ann.send"));
  const buttons = [bPreview, bTest, bSend];
  confirm.addEventListener("input", () => { bSend.disabled = confirm.value.trim() !== "ENVOYER"; });

  // Appelle la fonction ; en cas d'erreur, on lit la vraie raison dans sa réponse.
  async function call(body) {
    let { data, error } = await sb.functions.invoke("annonce", { body });
    if (error && error.context && typeof error.context.json === "function") {
      try { data = await error.context.json(); } catch { /* réponse sans JSON */ }
      if (!data?.error && error.context.status) data = { error: "HTTP " + error.context.status + (error.context.status === 404 ? " (fonction non déployée ?)" : "") };
    }
    if (error || !data?.ok) throw new Error(data?.error || error?.message || "?");
    return data;
  }
  async function busy(fn) {
    buttons.forEach((b) => (b.disabled = true)); err.hidden = true;
    out.textContent = t("a.ann.working");
    try { await fn(); } catch (e) { err.textContent = t("a.ann.err", { msg: e.message }); err.hidden = false; out.textContent = ""; }
    bPreview.disabled = false; bTest.disabled = false; bSend.disabled = confirm.value.trim() !== "ENVOYER";
  }

  bPreview.addEventListener("click", () => busy(async () => {
    const d = await call({ mode: "apercu" });
    out.textContent = t("a.ann.counts", d);
    langs.textContent = t("a.ann.langs", { list: Object.entries(d.langues || {}).map(([l, n]) => languageName(l) + " " + n).join(" · ") || "—" });
  }));
  bTest.addEventListener("click", () => busy(async () => {
    await call({ mode: "essai" });
    out.textContent = t("a.ann.testSent");
  }));
  bSend.addEventListener("click", () => busy(async () => {
    let n = 0;
    for (;;) {
      let d;
      try { d = await call({ mode: "envoi", confirmation: "ENVOYER" }); }
      catch (e) { out.textContent = t("a.ann.stopped", { n, msg: e.message }); return; }
      n += d.envoyes;
      out.textContent = t("a.ann.progress", { n, restants: d.restants });
      if (d.restants === 0 || d.envoyes === 0) break;
    }
    out.textContent = t("a.ann.done", { n });
    confirm.value = "";
  }));

  return h("div", { class: "form-card stack", style: "max-width:560px;gap:16px" },
    h("h2", { style: "font-size:1.15rem;margin:0" }, t("a.ann.title")),
    h("p", { class: "muted" }, t("a.ann.explain")),
    h("div", { class: "toolbar" }, bPreview, bTest),
    out, langs,
    h("div", { class: "field" }, h("label", { for: "ann-confirm" }, t("a.ann.confirmLabel")), confirm),
    bSend, err);
}
