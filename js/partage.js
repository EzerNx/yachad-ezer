// Bouton « Partager le site » de l'espace intercesseur.
// On partage UNIQUEMENT le lien du site, jamais une demande : les demandes sont confidentielles.
// Les messages sont prêts dans les 10 langues du site ; l'intercesseur peut les modifier avant d'envoyer.
import { h, t, lang, toast } from "./app.js?v=18";

// Deux messages par langue : un court (statut), un plus personnel (à un proche).
const MESSAGES = {
  fr: [
    "Tu traverses une épreuve ? Tu n'as pas à la porter seul. Dépose ta demande de prière sur Yachad Ezer : une équipe d'intercesseurs prie pour toi, en toute confidentialité. 🙏",
    "Je fais partie d'une équipe d'intercesseurs. Si tu as un sujet de prière, même sans donner ton nom, tu peux le confier ici. Nous prierons pour toi.",
  ],
  en: [
    "Going through something hard? You don't have to carry it alone. Share your prayer request on Yachad Ezer: a team of intercessors will pray for you, in confidence. 🙏",
    "I'm part of a team of intercessors. If you have something you'd like prayer for, even without giving your name, you can share it here. We will pray for you.",
  ],
  es: [
    "¿Estás pasando por una prueba? No tienes que cargarla solo. Deja tu petición de oración en Yachad Ezer: un equipo de intercesores orará por ti, con total confidencialidad. 🙏",
    "Formo parte de un equipo de intercesores. Si tienes un motivo de oración, incluso sin dar tu nombre, puedes confiarlo aquí. Oraremos por ti.",
  ],
  pt: [
    "Está passando por uma provação? Você não precisa carregá-la sozinho. Deixe seu pedido de oração no Yachad Ezer: uma equipe de intercessores vai orar por você, com total confidencialidade. 🙏",
    "Faço parte de uma equipe de intercessores. Se você tem um motivo de oração, mesmo sem dar seu nome, pode confiá-lo aqui. Vamos orar por você.",
  ],
  sw: [
    "Unapitia jaribu? Huna haja ya kulibeba peke yako. Weka ombi lako la maombi kwenye Yachad Ezer: timu ya waombezi itakuombea, kwa siri kabisa. 🙏",
    "Mimi ni sehemu ya timu ya waombezi. Ukiwa na hitaji la maombi, hata bila kutaja jina lako, unaweza kulikabidhi hapa. Tutakuombea.",
  ],
  ht: [
    "W ap pase yon eprèv? Ou pa bezwen pote l pou kont ou. Mete demann priyè w sou Yachad Ezer: yon ekip entèsesè ap priye pou ou, an konfidans. 🙏",
    "Mwen fè pati yon ekip entèsesè. Si w gen yon sijè priyè, menm san w pa bay non w, ou ka konfye l la a. N ap priye pou ou.",
  ],
  de: [
    "Gehst du durch eine schwere Zeit? Du musst sie nicht allein tragen. Teile dein Gebetsanliegen auf Yachad Ezer: Ein Team von Fürbittern betet für dich, vertraulich. 🙏",
    "Ich gehöre zu einem Team von Fürbittern. Wenn du ein Gebetsanliegen hast, auch ohne deinen Namen zu nennen, kannst du es hier anvertrauen. Wir beten für dich.",
  ],
  ru: [
    "Проходишь через испытание? Тебе не нужно нести его одному. Оставь свою молитвенную просьбу на Yachad Ezer: команда ходатаев помолится за тебя, конфиденциально. 🙏",
    "Я вхожу в команду ходатаев. Если у тебя есть молитвенная нужда, даже без указания имени, ты можешь доверить её здесь. Мы помолимся за тебя.",
  ],
  zh: [
    "正在经历难处吗？你不必独自承担。在 Yachad Ezer 留下你的代祷请求：一群代祷者会为你祷告，严格保密。🙏",
    "我是一个代祷团队的成员。如果你有需要代祷的事，即使不留名字，也可以在这里交托。我们会为你祷告。",
  ],
  ko: [
    "힘든 시간을 보내고 있나요? 혼자 짊어지지 않아도 됩니다. Yachad Ezer에 기도 제목을 남겨 주세요. 중보기도 팀이 비밀을 지키며 당신을 위해 기도합니다. 🙏",
    "저는 중보기도 팀의 일원입니다. 기도 제목이 있다면 이름을 밝히지 않아도 여기에 맡길 수 있어요. 당신을 위해 기도하겠습니다.",
  ],
};

export const SHARE_LANGS = Object.keys(MESSAGES);

export function shareUrl() {
  return location.origin + "/";
}

// Le texte complet qui part : le message + le lien du site.
export function shareText(code, i) {
  const list = MESSAGES[code] || MESSAGES.en;
  return list[i] || list[0];
}

// Ouvre la fenêtre de partage.
export function openShare() {
  const url = shareUrl();
  let code = SHARE_LANGS.includes(lang()) ? lang() : "fr";
  let choice = 0;

  const ta = h("textarea", { id: "share-text", rows: "5", maxlength: "600" });
  const fill = () => { ta.value = shareText(code, choice); };

  const langSel = h("select", { id: "share-lang" },
    SHARE_LANGS.map((c) => h("option", { value: c, selected: c === code }, window.YE.langName(c))));
  langSel.addEventListener("change", () => { code = langSel.value; fill(); });

  const choices = h("div", { class: "segmented", role: "group", "aria-label": t("m.share.pick") },
    [0, 1].map((i) => {
      const b = h("button", { type: "button", "aria-pressed": String(i === choice) },
        t(i === 0 ? "m.share.short" : "m.share.personal"));
      b.addEventListener("click", () => {
        choice = i;
        choices.querySelectorAll("button").forEach((x, j) => x.setAttribute("aria-pressed", String(j === i)));
        fill();
      });
      return b;
    }));
  fill();

  const full = () => ta.value.trim() + "\n" + url;

  const dlg = h("dialog", { class: "share-dialog", "aria-labelledby": "share-h" });
  const close = () => { dlg.close(); dlg.remove(); };

  const native = h("button", { class: "btn btn-primary", type: "button" }, t("m.share.go"));
  native.addEventListener("click", async () => {
    try { await navigator.share({ text: ta.value.trim(), url }); close(); }
    catch (e) { if (e && e.name !== "AbortError") toast(t("m.share.err")); }
  });

  const wa = h("a", { class: "btn btn-secondary", target: "_blank", rel: "noopener noreferrer" }, "WhatsApp");
  const fb = h("a", { class: "btn btn-secondary", target: "_blank", rel: "noopener noreferrer",
    href: "https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url) }, "Facebook");
  const syncWa = () => { wa.href = "https://wa.me/?text=" + encodeURIComponent(full()); };
  ta.addEventListener("input", syncWa);
  langSel.addEventListener("change", syncWa);
  choices.addEventListener("click", syncWa);
  syncWa();

  const copy = h("button", { class: "btn btn-secondary", type: "button" }, t("m.share.copy"));
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(full()); toast(t("m.share.copied")); }
    catch (e) { ta.select(); toast(t("m.share.copyErr")); }
  });

  const shut = h("button", { class: "btn btn-ghost btn-sm", type: "button" }, t("m.share.close"));
  shut.addEventListener("click", close);
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); close(); });

  dlg.append(
    h("h2", { id: "share-h" }, t("m.share.title")),
    h("p", { class: "muted" }, t("m.share.intro")),
    h("div", { class: "field" }, h("label", { for: "share-lang" }, t("m.share.lang")), langSel),
    choices,
    h("div", { class: "field" }, h("label", { for: "share-text" }, t("m.share.text")), ta,
      h("span", { class: "hint" }, t("m.share.link", { url }))),
    h("div", { class: "share-actions" },
      typeof navigator.share === "function" ? native : null, wa, fb, copy),
    h("p", { class: "hint" }, t("m.share.never")),
    h("div", { class: "share-foot" }, shut));
  document.body.append(dlg);
  dlg.showModal();
  ta.focus();
}
