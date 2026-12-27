// Script de la page conditions.html : affiche le responsable Loi 25 venant de config.js.
import { t, onLangChange, PRIVACY_OFFICER } from "../app.js?v=23";

function renderOfficer() {
  const who = document.getElementById("t-officer");
  const mail = document.getElementById("t-mail");
  who.textContent = PRIVACY_OFFICER.name || t("privacy.officer.title");
  if (PRIVACY_OFFICER.email) {
    mail.textContent = PRIVACY_OFFICER.email;
    mail.href = "mailto:" + PRIVACY_OFFICER.email;
  }
}
renderOfficer();
onLangChange(renderOfficer);
