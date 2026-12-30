// =====================================================================
//  Yachad Ezer — langues et thème (clair / sombre)
//
//  Comment ça marche :
//   * Chaque texte a une « clé ». Ici, deux versions : [français, anglais].
//     Le site entier existe en français et en anglais.
//   * Les 8 autres langues (es, pt, sw, ht, de, ru, zh, ko) sont dans
//     js/lang/<code>.js : seulement les pages publiques. Elles ne sont
//     téléchargées que si on choisit cette langue (le site reste léger).
//   * Si un texte manque dans une langue, on prend l'anglais
//     (le français pour le créole haïtien, plus proche pour ses lecteurs).
//   * Dans le HTML, un élément avec data-i18n="cle" reçoit le bon texte.
//     data-i18n-html : le texte contient un peu de HTML (gras, lien).
//     data-i18n-attr="placeholder:cle" : traduit un attribut.
//   * Dans le JavaScript, t("cle") renvoie le texte dans la bonne langue.
//   * Le choix (langue et thème) est gardé dans le navigateur (localStorage).
//
//  Pour ajouter un texte : ajoute une ligne ici, puis utilise sa clé.
// =====================================================================
(function () {
  "use strict";

  var D = {
    // ---------- Commun ----------
    "nav.vision": ["Notre vision", "Our vision"],
    "nav.join": ["Devenir intercesseur", "Become an intercessor"],
    "nav.team": ["Espace équipe", "Team area"],
    "nav.privacy": ["Confidentialité", "Privacy"],
    "prefs.langGroup": ["Langue", "Language"],
    "prefs.darkMode": ["Mode sombre", "Dark mode"],
    "logout": ["Sortir", "Sign out"],
    "logout.long": ["Se déconnecter", "Sign out"],
    "config.missing": ["Le site n’est pas encore relié à Supabase. Remplis js/config.js (voir le README).", "This site isn’t connected to Supabase yet. Fill in js/config.js (see the README)."],
    "date.today": ["aujourd’hui", "today"],
    "date.yesterday": ["hier", "yesterday"],
    "date.on": ["le {date}", "on {date}"],
    "contact.mail": ["Courriel", "Email"],
    "contact.tel": ["Téléphone", "Phone"],
    "contact.wa": ["WhatsApp", "WhatsApp"],
    "f.cat": ["Catégorie de votre demande", "Category of your request"],
    "f.cat.hint": ["Facultatif. Cela aide les intercesseurs à organiser leur prière.", "Optional. It helps intercessors organize their prayer."],
    "f.cat.none": ["Choisir une catégorie (facultatif)", "Choose a category (optional)"],
    "cat.famille": ["Famille", "Family"],
    "cat.sante": ["Santé", "Health"],
    "cat.finances": ["Finances", "Finances"],
    "cat.mariage": ["Mariage et couple", "Marriage and relationship"],
    "cat.vie_spirituelle": ["Vie spirituelle", "Spiritual life"],
    "cat.travail": ["Travail et études", "Work and studies"],
    "cat.autre": ["Autre", "Other"],
    "f.wa.hint": ["Avec le + et l’indicatif du pays, par exemple +1 450 555 0123. Nous vous répondrons sur WhatsApp, un service de Meta.", "With the + and the country code, for example +1 450 555 0123. We will reply on WhatsApp, a Meta service."],
    "contact.err.wa": ["Numéro WhatsApp : commencez par + et l’indicatif du pays, par exemple +1 450 555 0123.", "WhatsApp number: start with + and the country code, for example +1 450 555 0123."],
    "role.admin": ["Administrateur", "Administrator"],
    "role.int": ["Intercesseur", "Intercessor"],
    "need.priere": ["Prière", "Prayer"],
    "need.suivi": ["Suivi", "Follow-up"],
    "need.conseil": ["Conseil", "Advice"],
    "need.orientation": ["Orientation spirituelle", "Spiritual guidance"],
    "st.nouvelle": ["Nouvelle", "New"],
    "st.assignee": ["Attribuée", "Assigned"],
    "st.fermee": ["Fermée", "Closed"],
    "err.login": ["Courriel ou mot de passe incorrect.", "Incorrect email or password."],
    "err.notconfirmed": ["Confirmez d’abord votre courriel avec le lien reçu.", "Please confirm your email first with the link you received."],
    "err.registered": ["Ce courriel a déjà un compte. Connectez-vous.", "This email already has an account. Please sign in."],
    "err.password": ["Le mot de passe doit contenir au moins 8 caractères.", "The password must be at least 8 characters."],
    "err.rate": ["Trop d’essais. Attendez quelques minutes.", "Too many attempts. Please wait a few minutes."],
    "err.network": ["Pas de connexion Internet. Réessayez.", "No Internet connection. Please try again."],
    "err.generic": ["Une erreur est survenue. Réessayez dans un moment.", "Something went wrong. Please try again in a moment."],
    "sending": ["Envoi…", "Sending…"],

    // ---------- Versets ----------
    "v.gal": ["Portez les fardeaux les uns des autres, et vous accomplirez ainsi la loi de Christ.", "Bear ye one another’s burdens, and so fulfil the law of Christ."],
    "v.gal.ref": ["Galates 6.2 · Louis Segond 1910", "Galatians 6:2 · King James Version"],
    "v.mat": ["« Venez à moi, vous tous qui êtes fatigués et chargés, et je vous donnerai du repos. »", "“Come unto me, all ye that labour and are heavy laden, and I will give you rest.”"],
    "v.mat.ref": ["Matthieu 11.28 · Louis Segond 1910", "Matthew 11:28 · King James Version"],
    "v.phil": ["« Ne vous inquiétez de rien ; mais en toute chose faites connaître vos besoins à Dieu par des prières. »", "“Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.”"],
    "v.phil.ref": ["Philippiens 4.6 · Louis Segond 1910", "Philippians 4:6 · King James Version"],
    "v.jac": ["« Priez les uns pour les autres. La prière agissante du juste a une grande efficacité. »", "“Pray one for another… The effectual fervent prayer of a righteous man availeth much.”"],
    "v.jac.ref": ["Jacques 5.16 · Louis Segond 1910", "James 5:16 · King James Version"],
    "v.eze": ["« Je cherche parmi eux un homme qui élève un mur, qui se tienne à la brèche devant moi en faveur du pays… »", "“And I sought for a man among them, that should make up the hedge, and stand in the gap before me for the land…”"],
    "v.eze.ref": ["Ézéchiel 22.30 · Louis Segond 1910", "Ezekiel 22:30 · King James Version"],

    // ---------- Page publique ----------
    "idx.title": ["Yachad Ezer · Requêtes de prière", "Yachad Ezer · Prayer requests"],
    "idx.desc": ["Confiez votre sujet de prière à l’équipe d’intercession Yachad Ezer. Ensemble, nous portons les fardeaux les uns des autres.", "Share your prayer request with the Yachad Ezer intercession team. Together, we bear one another’s burdens."],
    "hero.small": ["ENSEMBLE · SECOURS", "TOGETHER · HELP"],
    "hero.h1": ["Vous n’avez pas à porter cela <em>seul</em>.", "You don’t have to carry this <em>alone</em>."],
    "hero.lead": ["Confiez votre sujet de prière à une équipe d’intercesseurs qui s’engage à prier pour vous. Avec respect, dans la confidentialité.", "Share your prayer request with a team of intercessors committed to praying for you. With respect, in confidence."],
    "hero.cta": ["Confier une demande", "Share a prayer request"],
    "trust.1": ["Anonyme si vous le voulez", "Anonymous if you wish"],
    "trust.2": ["Votre nom n’est jamais montré", "Your name is never shown"],
    "trust.3": ["Vie privée : Loi 25 et RGPD", "Privacy: Quebec Law 25 and GDPR"],
    "praise.alt": ["Des personnes lèvent les mains vers la lumière", "People raising their hands toward the light"],
    "steps.eyebrow": ["Comment ça marche", "How it works"],
    "steps.title": ["Trois étapes, en toute confidence", "Three steps, in confidence"],
    "steps.1.t": ["Vous écrivez", "You write"],
    "steps.1.p": ["Votre sujet de prière, avec ou sans votre prénom. Le contact est facultatif.", "Your prayer request, with or without your first name. Contact details are optional."],
    "steps.2.t": ["Des intercesseurs prient", "Intercessors pray"],
    "steps.2.p": ["Ils reçoivent votre demande avec un code, comme YE-7KQ3. Jamais votre nom.", "They receive your request with a code, like YE-7KQ3. Never your name."],
    "steps.3.t": ["Une réponse, si vous le voulez", "A reply, if you wish"],
    "steps.3.p": ["Ce qu’ils ont reçu en priant vous est transmis, avec un suivi ou un conseil.", "What they received in prayer is passed on to you, with follow-up or advice."],
    "vision.title": ["Tenir les bras levés", "Holding up the arms"],
    "vision.p1": ["Pendant la bataille, les bras de Moïse devenaient lourds. Aaron et Hur se sont placés de chaque côté et les ont soutenus jusqu’au coucher du soleil (Exode 17.12).", "During the battle, Moses’ hands grew heavy. Aaron and Hur stood on each side and held them up until the going down of the sun (Exodus 17:12)."],
    "vision.p2": ["C’est notre appel : soutenir ceux qui n’ont plus la force de prier seuls.", "This is our calling: to support those who no longer have the strength to pray alone."],
    "form.eyebrow": ["Votre demande", "Your request"],
    "form.title": ["Confiez-nous votre sujet de prière", "Share your prayer request with us"],
    "form.intro": ["Écrivez librement. Votre demande sera lue avec respect et portée devant Dieu.", "Write freely. Your request will be read with respect and brought before God."],
    "f.trap": ["Ne pas remplir", "Do not fill in"],
    "f.name": ["Votre prénom <span class=\"hint\">· facultatif</span>", "Your first name <span class=\"hint\">· optional</span>"],
    "f.name.ph": ["Laissez vide pour rester anonyme", "Leave blank to stay anonymous"],
    "f.text": ["Votre sujet de prière", "Your prayer request"],
    "f.text.hint": ["Un prénom suffit pour les autres personnes. Évitez les noms complets et les détails médicaux.", "A first name is enough for other people. Avoid full names and medical details."],
    "f.text.ph": ["Ex. : Priez pour ma mère qui commence un traitement la semaine prochaine, et pour que je garde la paix.", "E.g. Please pray for my mother, who starts treatment next week, and that I keep my peace."],
    "f.text.err": ["Écrivez au moins quelques mots pour que nous sachions comment prier.", "Write at least a few words so we know how to pray."],
    "needs.legend": ["Ce que vous souhaitez", "What you would like"],
    "chip.priere": ["Que l’on prie pour moi", "Prayer for me"],
    "chip.suivi": ["Un suivi", "Follow-up"],
    "chip.conseil": ["Un conseil", "Advice"],
    "chip.orientation": ["Une orientation spirituelle", "Spiritual guidance"],
    "f.want": ["<b>Je souhaite qu’on me recontacte</b><br><span class=\"hint\">Pour recevoir ce que les intercesseurs ont reçu en priant, un suivi ou un conseil.</span>", "<b>I would like to be contacted</b><br><span class=\"hint\">To receive what the intercessors received in prayer, follow-up or advice.</span>"],
    "contact.legend": ["Comment vous joindre ?", "How can we reach you?"],
    "f.tel": ["Numéro de téléphone", "Phone number"],
    "f.email.ph": ["nom@exemple.com", "name@example.com"],
    "contact.err": ["Ce moyen de contact ne semble pas valide. Vérifiez-le.", "This contact detail doesn’t look valid. Please check it."],
    "contact.consent": ["J’accepte que Yachad Ezer utilise ce moyen de contact <b>uniquement</b> pour répondre à ma demande.", "I agree that Yachad Ezer may use this contact detail <b>only</b> to respond to my request."],
    "contact.consent.err": ["Ce consentement est nécessaire pour qu’on puisse vous recontacter.", "We need this consent to be able to contact you."],
    "f.consent": ["J’ai lu « Vos renseignements personnels » plus bas. J’accepte que ma demande, qui peut révéler mes croyances, soit lue par l’équipe et conservée au plus 6 mois.", "I have read “Your personal information” below. I agree that my request, which may reveal my beliefs, may be read by the team and kept for no more than 6 months."],
    "f.consent.err": ["Votre consentement est nécessaire pour envoyer la demande.", "Your consent is needed to send the request."],
    "f.age": ["J’ai 14 ans ou plus, ou l’âge minimum de mon pays s’il est plus élevé. <span class=\"hint\">Moins de 14 ans : demande à un parent de remplir ce formulaire avec toi.</span>", "I am 14 or older, or the minimum age in my country if it is higher. <span class=\"hint\">Under 14: ask a parent to fill in this form with you.</span>"],
    "f.age.err": ["Confirmez votre âge, ou demandez l’aide d’un parent.", "Please confirm your age, or ask a parent for help."],
    "f.submit": ["Confier ma demande", "Send my request"],
    "f.human.err": ["La vérification anti-robots n’est pas terminée. Patientez quelques secondes, cochez la case si elle apparaît, puis réessayez.", "The anti-robot check isn’t finished. Wait a few seconds, tick the box if it appears, then try again."],
    "f.send.err": ["L’envoi n’a pas fonctionné. Vérifiez votre connexion puis réessayez.", "Sending didn’t work. Check your connection and try again."],
    "f.notconfigured": ["Le site n’est pas encore relié à Supabase.", "This site isn’t connected to Supabase yet."],
    "thanks.title": ["Votre demande est entre de bonnes mains.", "Your request is in good hands."],
    "thanks.contact": ["Des intercesseurs vont prier pour vous. Nous vous recontacterons comme vous l’avez demandé.", "Intercessors will pray for you. We will contact you as you requested."],
    "thanks.nocontact": ["Des intercesseurs vont prier pour vous. Personne ne vous contactera.", "Intercessors will pray for you. No one will contact you."],
    "thanks.again": ["Envoyer une autre demande", "Send another request"],
    "hero.card.t": ["Votre demande en 3 étapes", "Your request in 3 steps"],
    "count.week": ["{n} prières offertes cette semaine", "{n} prayers offered this week"],
    "privacy.key.1": ["Les intercesseurs voient votre demande avec un code, jamais votre nom ni vos coordonnées.", "Intercessors see your request with a code, never your name or contact details."],
    "privacy.key.2": ["Tout est supprimé automatiquement au plus tard 6 mois après votre demande.", "Everything is deleted automatically no later than 6 months after your request."],
    "privacy.key.3": ["Aucune publicité, aucune vente : vos coordonnées servent seulement à vous répondre, si vous le demandez.", "No ads, no selling: your contact details are only used to reply to you, if you ask."],
    "privacy.all": ["Lire tous les détails (Loi 25 et RGPD)", "Read all the details (Law 25 and GDPR)"],
    "privacy.eyebrow": ["Loi 25 (Québec) · RGPD (Europe)", "Law 25 (Quebec) · GDPR (Europe)"],
    "privacy.title": ["Vos renseignements personnels", "Your personal information"],
    "privacy.1.s": ["Ce que nous recueillons", "What we collect"],
    "privacy.1.b": ["Votre sujet de prière et la langue choisie, un prénom si vous le donnez, et un courriel ou un numéro seulement si vous demandez à être recontacté. Votre adresse IP n’est pas conservée : une empreinte brouillée sert 24 heures contre le spam, puis elle est effacée.", "Your prayer request and the language you chose, a first name if you give one, and an email or phone number only if you ask to be contacted. Your IP address is not stored: a scrambled fingerprint is used for 24 hours against spam, then erased."],
    "privacy.2.s": ["Pourquoi", "Why"],
    "privacy.2.b": ["Pour prier pour vous et, si vous le demandez, vous transmettre une réponse, un suivi ou un conseil. Pas d’infolettre, pas de publicité, aucune vente ni partage. Base légale : votre consentement explicite, car une demande de prière peut révéler vos convictions religieuses (RGPD, art. 6.1.a et 9.2.a).", "To pray for you and, if you ask, to send you a reply, follow-up or advice. No newsletter, no advertising, no selling or sharing. Legal basis: your explicit consent, because a prayer request may reveal your religious beliefs (GDPR, Art. 6(1)(a) and 9(2)(a))."],
    "privacy.3.s": ["Qui y a accès", "Who has access"],
    "privacy.3.b": ["Les intercesseurs voient le texte de la demande avec un code, jamais votre nom ni vos coordonnées. Ils peuvent vivre dans d’autres pays que le vôtre. Seul l’administrateur peut voir votre prénom et vos coordonnées. Chaque intercesseur a signé un engagement de confidentialité.", "Intercessors see the text of the request with a code, never your name or contact details. They may live in other countries than yours. Only the administrator can see your first name and contact details. Every intercessor has signed a confidentiality pledge."],
    "privacy.4.s": ["Combien de temps", "How long"],
    "privacy.4.b": ["Au plus 6 mois. Ensuite, la demande, vos coordonnées et les notes des intercesseurs sont supprimées automatiquement.", "At most 6 months. After that, the request, your contact details and the intercessors’ notes are deleted automatically."],
    "privacy.5.s": ["Vos droits", "Your rights"],
    "privacy.5.b": ["<ul><li>Consulter, corriger ou supprimer vos renseignements. Avec votre lien de suivi, vous pouvez vous-même télécharger ou supprimer votre demande.</li><li>Recevoir vos données dans un fichier (portabilité).</li><li>Retirer votre consentement en tout temps.</li><li>Porter plainte : au Québec, à la Commission d’accès à l’information ; dans l’Union européenne, à l’autorité de protection des données de votre pays (en France, la CNIL).</li></ul>", "<ul><li>Access, correct or delete your information. With your follow-up link, you can download or delete your request yourself.</li><li>Receive your data in a file (portability).</li><li>Withdraw your consent at any time.</li><li>Complain: in Quebec, to the Commission d’accès à l’information; in the European Union, to the data protection authority of your country.</li></ul>"],
    "privacy.6.s": ["Responsable de la protection des renseignements personnels", "Person in charge of protecting personal information"],
    "privacy.6.b": ["Écrivez-lui en indiquant la date de votre demande. En cas d’incident de confidentialité présentant un risque de préjudice sérieux, nous avisons les personnes concernées et la Commission d’accès à l’information.", "Write to them and include the date of your request. If a confidentiality incident poses a risk of serious harm, we notify the people concerned and the Commission d’accès à l’information."],

    // ---------- Connexion ----------
    "login.title": ["Espace équipe · Yachad Ezer", "Team area · Yachad Ezer"],
    "login.side": ["Espace réservé à l’équipe d’intercession", "Reserved for the intercession team"],
    "login.h1": ["Connexion", "Sign in"],
    "login.notyet": ["Pas encore membre ? <a href=\"devenir-intercesseur.html\">Devenir intercesseur</a>", "Not a member yet? <a href=\"devenir-intercesseur.html\">Become an intercessor</a>"],
    "login.pass": ["Mot de passe", "Password"],
    "login.submit": ["Se connecter", "Sign in"],
    "mfa.title": ["Vérification en deux étapes", "Two-step verification"],
    "mfa.text": ["Ouvrez votre application d’authentification et entrez le code à 6 chiffres affiché pour Yachad Ezer.", "Open your authenticator app and enter the 6-digit code shown for Yachad Ezer."],
    "mfa.label": ["Code à 6 chiffres", "6-digit code"],
    "mfa.submit": ["Vérifier", "Verify"],
    "mfa.cancel": ["Annuler et se déconnecter", "Cancel and sign out"],
    "mfa.err.format": ["Entrez les 6 chiffres du code.", "Enter the 6 digits of the code."],
    "mfa.err.code": ["Code incorrect ou expiré. Attendez le prochain code et réessayez.", "Incorrect or expired code. Wait for the next code and try again."],
    "wait.title": ["Candidature en attente", "Application pending"],
    "wait.text": ["Merci, {name}. L’administrateur examine votre candidature. Vous aurez accès à vos demandes dès qu’elle sera acceptée.", "Thank you, {name}. The administrator is reviewing your application. You will have access to your requests as soon as it is accepted."],
    "wait.refused.title": ["Candidature non retenue", "Application not accepted"],
    "wait.refused.text": ["Votre candidature n’a pas été retenue pour le moment. Merci pour votre cœur de servir.", "Your application was not accepted at this time. Thank you for your heart to serve."],
    "wait.paused.title": ["Compte en pause", "Account paused"],
    "wait.paused.text": ["Votre accès est en pause. Contactez l’administrateur si vous souhaitez reprendre.", "Your access is paused. Contact the administrator if you would like to resume."],

    // ---------- Devenir intercesseur ----------
    "join.title": ["Devenir intercesseur · Yachad Ezer", "Become an intercessor · Yachad Ezer"],
    "join.member": ["Déjà membre ? <a href=\"connexion.html\">Se connecter</a>", "Already a member? <a href=\"connexion.html\">Sign in</a>"],
    "join.eyebrow": ["Rejoindre l’équipe", "Join the team"],
    "join.intro": ["Vous recevrez des demandes de prière avec un code, jamais le nom de la personne. Après avoir prié, vous pourrez écrire ce que vous avez reçu. L’administrateur relit chaque observation avant de la transmettre.", "You will receive prayer requests with a code, never the person’s name. After praying, you can write what you received. The administrator reviews every note before passing it on."],
    "join.name": ["Votre nom", "Your name"],
    "join.name.hint": ["Visible seulement par l’administrateur.", "Visible only to the administrator."],
    "join.pass.hint": ["Au moins 8 caractères.", "At least 8 characters."],
    "join.church": ["Votre église ou communauté <span class=\"hint\">· facultatif</span>", "Your church or community <span class=\"hint\">· optional</span>"],
    "join.motivation": ["Pourquoi souhaitez-vous servir dans la prière ?", "Why would you like to serve in prayer?"],
    "join.pledge": ["Engagement de confidentialité", "Confidentiality pledge"],
    "join.p1": ["Je garde secret tout ce que je lis dans les demandes.", "I keep everything I read in the requests secret."],
    "join.p2": ["Je ne cherche jamais à savoir qui se cache derrière un code.", "I never try to find out who is behind a code."],
    "join.p3": ["Je ne copie, ne photographie ni ne partage aucune demande.", "I never copy, photograph or share any request."],
    "join.p4": ["Je prie fidèlement pour les demandes qui me sont confiées.", "I pray faithfully for the requests entrusted to me."],
    "join.pledge.ok": ["Je m’engage à respecter ces règles.", "I commit to following these rules."],
    "join.consent": ["J’accepte que Yachad Ezer conserve mon nom, mon courriel, mes langues, mon pays, mes disponibilités et ma candidature, hébergés au Canada, pour gérer l’équipe d’intercession tant que je suis membre. Je peux les modifier, les télécharger ou supprimer mon compte en tout temps dans « Mon compte ».", "I agree that Yachad Ezer may keep my name, email, languages, country, availability and application, hosted in Canada, to manage the intercession team while I am a member. I can edit or download them, or delete my account, at any time in “My account”."],
    "join.age": ["J’ai 18 ans ou plus.", "I am 18 or older."],
    "join.submit": ["Envoyer ma candidature", "Send my application"],
    "join.done.h": ["Merci pour votre cœur de servir.", "Thank you for your heart to serve."],
    "join.done.p": ["Ouvrez le courriel que nous venons de vous envoyer et cliquez sur le lien pour confirmer votre adresse. L’administrateur examinera ensuite votre candidature. Vous pourrez vous connecter dès qu’elle sera acceptée.", "Open the email we just sent you and click the link to confirm your address. The administrator will then review your application. You can sign in as soon as it is accepted."],
    "join.home": ["Retour à l’accueil", "Back to home"],
    "join.e.name": ["Indiquez votre nom.", "Please enter your name."],
    "join.e.email": ["Ce courriel ne semble pas valide.", "This email doesn’t look valid."],
    "join.e.motivation": ["Dites-nous en quelques mots pourquoi vous voulez servir.", "Tell us in a few words why you want to serve."],
    "join.e.pledge": ["L’engagement de confidentialité est nécessaire.", "The confidentiality pledge is required."],
    "join.e.consent": ["Votre consentement est nécessaire.", "Your consent is required."],
    "join.e.age": ["Les intercesseurs doivent avoir 18 ans ou plus.", "Intercessors must be 18 or older."],

    // ---------- Portail intercesseur ----------
    "m.title": ["Mes demandes · Yachad Ezer", "My requests · Yachad Ezer"],
    "m.side": ["Intercession", "Intercession"],
    "m.todo": ["À prier", "To pray"],
    "m.done": ["Déjà priées", "Prayed"],
    "m.obs": ["Mes observations", "My notes"],
    "m.admin": ["Admin", "Admin"],
    "m.hello": ["Bonjour {name}", "Hello {name}"],
    "m.loading": ["Chargement de vos demandes…", "Loading your requests…"],
    "m.waiting.one": ["1 demande vous attend. Merci de tenir les bras levés.", "1 request is waiting for you. Thank you for holding up the arms."],
    "m.waiting.many": ["{n} demandes vous attendent. Merci de tenir les bras levés.", "{n} requests are waiting for you. Thank you for holding up the arms."],
    "m.none": ["Aucune demande en attente. Merci pour votre fidélité.", "No requests waiting. Thank you for your faithfulness."],
    "m.loadErr": ["Impossible de charger vos demandes. Réessayez plus tard.", "Couldn’t load your requests. Please try again later."],
    "cat.change": ["Catégorie", "Category"],
    "cat.saved": ["Catégorie changée : {cat}", "Category changed: {cat}"],
    "cat.err": ["Impossible de changer la catégorie. Réessayez.", "Couldn’t change the category. Try again."],
    "cat.all": ["Toutes", "All"],
    "cat.filterLabel": ["Catégories", "Categories"],
    "cat.filter": ["Filtrer par catégorie", "Filter by category"],
    "pc.label": ["Mes catégories", "My categories"],
    "pc.all": ["Toutes", "All"],
    "pc.today": ["Aujourd’hui ({day})", "Today ({day})"],
    "pc.todayH": ["Aujourd’hui, {day} :", "Today, {day}:"],
    "pc.n.one": ["{n} demande", "{n} request"],
    "pc.n.many": ["{n} demandes", "{n} requests"],
    "pc.showToday": ["Voir les demandes du jour", "Show today’s requests"],
    "pc.manage": ["Gérer mes catégories", "Manage my categories"],
    "pc.create": ["Créer une catégorie", "Create a category"],
    "pc.intro": ["Rangez vos demandes dans vos propres catégories et choisissez vos jours de prière.", "Sort your requests into your own categories and choose your prayer days."],
    "pc.title": ["Mes catégories de prière", "My prayer categories"],
    "pc.help": ["Créez vos catégories, choisissez les jours où vous priez pour chacune, puis rangez-y vos demandes depuis chaque carte.", "Create your categories, choose the days you pray for each one, then sort your requests into them from each card."],
    "pc.private": ["Vos catégories sont personnelles : ni les autres intercesseurs ni l’administrateur ne les voient.", "Your categories are personal: neither other intercessors nor the administrator can see them."],
    "pc.name": ["Nom de la catégorie", "Category name"],
    "pc.ph": ["Ex. : Famille", "E.g. Family"],
    "pc.new": ["Nouvelle catégorie", "New category"],
    "pc.days": ["Jours de prière", "Prayer days"],
    "pc.noDays": ["aucun jour", "no day"],
    "pc.mail": ["Rappel par courriel ces jours-là (dès 7 h)", "Email reminder on those days (from 7 a.m.)"],
    "pc.add": ["Créer", "Create"],
    "pc.save": ["Enregistrer", "Save"],
    "pc.saved": ["Catégorie enregistrée.", "Category saved."],
    "pc.delete": ["Supprimer", "Delete"],
    "pc.confirm": ["Confirmer la suppression", "Confirm deletion"],
    "pc.none": ["Vous n’avez pas encore de catégorie.", "You don’t have any category yet."],
    "pc.e.name": ["Donnez un nom à la catégorie.", "Give the category a name."],
    "pc.e.dup": ["Vous avez déjà une catégorie de ce nom.", "You already have a category with that name."],
    "pc.err": ["Impossible de ranger cette demande. Réessayez.", "Couldn’t sort this request. Try again."],
    "pc.added": ["Rangée dans « {cat} ».", "Added to “{cat}”."],
    "pc.removed": ["Retirée de « {cat} ».", "Removed from “{cat}”."],
    "pc.emptyFilter": ["Aucune demande avec ces filtres.", "No requests match these filters."],
    "m.share": ["Partager le site", "Share the site"],
    "m.share.btn": ["Partager", "Share"],
    "m.share.title": ["Partager Yachad Ezer", "Share Yachad Ezer"],
    "m.share.intro": ["Invitez vos proches à déposer leurs demandes de prière. Choisissez un message, modifiez-le si vous voulez, puis partagez-le.", "Invite people around you to share their prayer requests. Pick a message, edit it if you like, then share it."],
    "m.share.lang": ["Langue du message", "Message language"],
    "m.share.pick": ["Choix du message", "Choose a message"],
    "m.share.short": ["Pour un statut", "For a status"],
    "m.share.personal": ["Pour un proche", "For someone close"],
    "m.share.text": ["Votre message", "Your message"],
    "m.share.link": ["Le lien du site sera ajouté à la fin : {url}", "The site link will be added at the end: {url}"],
    "m.share.go": ["Partager…", "Share…"],
    "m.share.copy": ["Copier le message", "Copy the message"],
    "m.share.copied": ["Message copié : collez-le où vous voulez.", "Message copied: paste it anywhere."],
    "m.share.copyErr": ["Copie impossible : sélectionnez le texte et copiez-le à la main.", "Couldn’t copy: select the text and copy it by hand."],
    "m.share.err": ["Le partage n’a pas marché. Essayez « Copier le message ».", "Sharing didn’t work. Try “Copy the message”."],
    "m.share.never": ["Seul le lien du site est partagé. Ne partagez jamais le contenu d’une demande : il est confidentiel.", "Only the site link is shared. Never share the content of a request: it is confidential."],
    "m.share.close": ["Fermer", "Close"],
    "m.tem.title": ["Prière exaucée : témoignage", "Answered prayer: testimony"],
    "m.tem.new": ["Nouveau", "New"],
    "m.tem.badge": ["Nouveaux témoignages sur des demandes que vous avez priées", "New testimonies on requests you prayed for"],
    "m.empty.obs": ["Vous n’avez pas encore écrit d’observation.", "You haven’t written any notes yet."],
    "m.empty.todo": ["Aucune demande en attente pour l’instant.", "No requests waiting for now."],
    "m.empty.done": ["Aucune demande priée pour l’instant.", "No prayed requests yet."],
    "obs.st.sent": ["Envoyée", "Sent"],
    "obs.st.read": ["Prise en charge", "Taken in hand"],
    "obs.new": ["Mise à jour", "Updated"],
    "obs.tr.sent": ["Écrite", "Written"],
    "obs.tr.read": ["Prise en charge par l’équipe", "Taken in hand by the team"],
    "obs.tr.sent2": ["Transmise à la personne", "Passed on to the person"],
    "obs.tr.hint.wait": ["L’équipe va la lire bientôt.", "The team will read it soon."],
    "obs.tr.hint.read": ["L’équipe l’a lue et va la faire parvenir à la personne.", "The team has read it and will pass it on to the person."],
    "obs.tr.hint.sent": ["La personne a reçu votre parole. Merci d’avoir prié.", "The person has received your word. Thank you for praying."],
    "obs.tr.hint.noReply": ["La personne n’a pas demandé de réponse : votre observation reste auprès de l’équipe, qui en tient compte dans la prière.", "The person did not ask for a reply: your note stays with the team, who carry it in prayer."],
    "obs.st.transmitted": ["Transmise", "Passed on"],
    "m.wantsReply": ["Souhaite une réponse", "Would like a reply"],
    "m.entrusted": ["Confiée {when}", "Assigned {when}"],
    "m.obs.ph": ["Ce que vous avez reçu en priant : un encouragement, un verset, une image…", "What you received in prayer: encouragement, a verse, an image…"],
    "m.obs.write": ["Écrire une observation", "Write a note"],
    "m.obs.another": ["Écrire une autre observation", "Write another note"],
    "m.obs.send": ["Envoyer à l’administrateur", "Send to the administrator"],
    "m.obs.emptyToast": ["Écrivez votre observation avant d’envoyer.", "Write your note before sending."],
    "m.obs.sendErr": ["L’envoi n’a pas fonctionné. Réessayez.", "Sending didn’t work. Please try again."],
    "m.obs.sent": ["Observation envoyée à l’administrateur.", "Note sent to the administrator."],
    "m.pray": ["J’ai prié pour cette demande", "I prayed for this request"],
    "m.unpray": ["Remettre dans « À prier »", "Move back to “To pray”"],
    "m.saveErr": ["Impossible d’enregistrer. Réessayez.", "Couldn’t save. Please try again."],
    "m.prayedToast": ["Merci d’avoir porté cette demande.", "Thank you for carrying this request."],
    "m.unprayedToast": ["Demande remise dans « À prier ».", "Request moved back to “To pray”."],
    "m.yourObs": ["Votre observation · {when}", "Your note · {when}"],
    "m.transmittedSuffix": [" · transmise", " · passed on"],
    "m.prayedOn": ["Priée le {date}", "Prayed on {date}"],

    // ---------- Portail admin ----------
    "a.title": ["Portail admin · Yachad Ezer", "Admin portal · Yachad Ezer"],
    "a.side": ["Administration", "Administration"],
    "a.prayer": ["Prière", "Prayer"],
    "a.nav.requests": ["Demandes", "Requests"],
    "a.nav.obs": ["Observations", "Notes"],
    "a.nav.members": ["Intercesseurs", "Intercessors"],
    "a.nav.settings": ["Réglages", "Settings"],
    "a.loading": ["Chargement…", "Loading…"],
    "a.loadErr": ["Impossible de charger les données. Vérifiez votre connexion.", "Couldn’t load the data. Check your connection."],
    "a.actionErr": ["Action impossible : {msg}", "Action failed: {msg}"],
    "a.req.title": ["Demandes de prière", "Prayer requests"],
    "a.req.hello": ["Bonjour {name}.", "Hello {name}."],
    "a.req.waitOne": ["1 demande attend un intercesseur.", "1 request is waiting for an intercessor."],
    "a.req.waitMany": ["{n} demandes attendent un intercesseur.", "{n} requests are waiting for an intercessor."],
    "a.req.allAssigned": ["Toutes les demandes ont un intercesseur.", "Every request has an intercessor."],
    "a.distribute": ["Répartir les demandes", "Distribute requests"],
    "a.distribute.err": ["Répartition impossible : {msg}", "Distribution failed: {msg}"],
    "a.distribute.done": ["{n} attribution(s) faite(s).", "{n} assignment(s) made."],
    "a.distribute.none": ["Aucune attribution : pas de demande en attente ou pas d’intercesseur actif.", "No assignments: no waiting requests or no active intercessors."],
    "a.t.open": ["demandes ouvertes", "open requests"],
    "a.t.unassigned": ["sans intercesseur", "without an intercessor"],
    "a.t.obs": ["observations à lire", "notes to read"],
    "a.t.active": ["intercesseurs actifs", "active intercessors"],
    "a.f.label": ["Filtrer les demandes", "Filter requests"],
    "a.f.open": ["Ouvertes", "Open"],
    "a.f.unassigned": ["Sans intercesseur", "No intercessor"],
    "a.f.closed": ["Fermées", "Closed"],
    "a.f.all": ["Toutes", "All"],
    "a.req.empty": ["Aucune demande ici pour l’instant.", "No requests here yet."],
    "a.add": ["Ajouter un intercesseur…", "Add an intercessor…"],
    "a.add.aria": ["Ajouter un intercesseur à {code}", "Add an intercessor to {code}"],
    "a.assigned": ["Demande attribuée.", "Request assigned."],
    "a.reopen": ["Rouvrir", "Reopen"],
    "a.close": ["Fermer", "Close"],
    "a.reopened": ["Demande rouverte.", "Request reopened."],
    "a.closed": ["Demande fermée.", "Request closed."],
    "a.delete": ["Supprimer", "Delete"],
    "a.delete.q": ["Supprimer la demande, l’identité et les observations ?", "Delete the request, the identity and the notes?"],
    "a.delete.yes": ["Oui, supprimer", "Yes, delete"],
    "a.cancel": ["Annuler", "Cancel"],
    "a.deleted": ["Demande supprimée.", "Request deleted."],
    "a.noone": ["Aucun intercesseur pour l’instant", "No intercessor yet"],
    "a.remove.aria": ["Retirer {name}", "Remove {name}"],
    "a.removed": ["Intercesseur retiré.", "Intercessor removed."],
    "a.hasPrayed": [" · a prié", " · prayed"],
    "a.received": ["Reçue {when} · supprimée le {date}", "Received {when} · deleted on {date}"],
    "a.person": ["Personne", "Person"],
    "a.anon": ["Anonyme", "Anonymous"],
    "a.missingContact": ["Contact demandé, coordonnées manquantes", "Contact requested, details missing"],
    "a.noContact": ["Ne souhaite pas être contactée", "Does not wish to be contacted"],
    "a.obs.title": ["Observations", "Notes"],
    "a.obs.sub": ["Ce que les intercesseurs ont reçu en priant. Relisez avant de transmettre.", "What intercessors received in prayer. Review before passing it on."],
    "a.of.label": ["Filtrer les observations", "Filter notes"],
    "a.of.todo": ["À traiter", "To handle"],
    "a.of.sent": ["Transmises", "Passed on"],
    "a.obs.empty": ["Aucune observation ici.", "No notes here."],
    "a.reply.label": ["Réponse à {name} · {contact}", "Reply to {name} · {contact}"],
    "a.reply.someone": ["la personne", "the person"],
    "a.reply.hintTel": ["Appelez ou textez ce numéro. Le texte ci-dessous peut vous guider.", "Call or text this number. The text below can guide you."],
    "a.reply.hintWa": ["Le bouton « Répondre sur WhatsApp » ouvre WhatsApp avec ce texte : envoyez-le depuis le numéro WhatsApp Business du projet, puis cliquez sur « Marquer comme transmise ».", "The “Reply on WhatsApp” button opens WhatsApp with this text: send it from the project’s WhatsApp Business number, then click “Mark as passed on”."],
    "a.reply.wa": ["Répondre sur WhatsApp", "Reply on WhatsApp"],
    "a.reply.hintMail": ["Relisez et ajustez avant d’envoyer. Le nom de l’intercesseur n’apparaît pas.", "Review and adjust before sending. The intercessor’s name does not appear."],
    "a.reply.lang": ["Langue de la réponse", "Reply language"],
    "a.copy": ["Copier le message", "Copy message"],
    "a.copied": ["Message copié.", "Message copied."],
    "a.copySel": ["Sélectionné : faites Ctrl+C.", "Selected: press Ctrl+C."],
    "a.openMail": ["Ouvrir dans ma messagerie", "Open in my email app"],
    "a.markSent": ["Marquer comme transmise", "Mark as passed on"],
    "a.markedSent": ["Observation marquée comme transmise.", "Note marked as passed on."],
    "a.markRead": ["Prendre en charge", "Take in hand"],
    "a.obs.st.new": ["Nouvelle", "New"],
    "a.obs.st.sentOn": ["Transmise le {date}", "Passed on {date}"],
    "a.obs.st.read": ["Prise en charge", "Taken in hand"],
    "a.obs.by": ["Par {name} · {when}", "By {name} · {when}"],
    "a.seeRequest": ["Voir la demande", "See the request"],
    "a.obs.noDetails": ["Contact demandé, mais aucune coordonnée enregistrée.", "Contact requested, but no details were saved."],
    "a.obs.internal": ["Cette personne n’a pas demandé de réponse : l’observation reste interne.", "This person didn’t ask for a reply: the note stays internal."],
    "reply.greet.name": ["Bonjour {name},", "Hello {name},"],
    "reply.greet": ["Bonjour,", "Hello,"],
    "reply.body": ["Vous nous avez confié un sujet de prière (référence {code}). Nous avons prié pour vous, et voici ce qu’un intercesseur a reçu :", "You shared a prayer request with us (reference {code}). We prayed for you, and here is what an intercessor received:"],
    "reply.end": ["Nous continuons de vous porter dans la prière.\n\nL’équipe Yachad Ezer", "We continue to carry you in prayer.\n\nThe Yachad Ezer team"],
    "reply.subject": ["Votre demande de prière · Yachad Ezer", "Your prayer request · Yachad Ezer"],
    "a.m.sub": ["Acceptez les candidatures et gérez l’équipe.", "Accept applications and manage the team."],
    "a.m.cand": ["Candidatures", "Applications"],
    "a.m.team": ["Équipe", "Team"],
    "a.m.noCand": ["Aucune candidature en attente.", "No pending applications."],
    "a.m.accept": ["Accepter", "Accept"],
    "a.m.refuse": ["Refuser", "Decline"],
    "a.m.accepted": ["Candidature acceptée.", "Application accepted."],
    "a.m.refused": ["Candidature refusée.", "Application declined."],
    "a.m.noName": ["Sans nom", "No name"],
    "a.m.noChurch": ["Église non indiquée", "Church not given"],
    "a.m.signedUp": ["Inscrit {when}", "Signed up {when}"],
    "a.m.noMotivation": ["Pas de motivation indiquée.", "No motivation given."],
    "a.m.pledgeOk": ["Engagement de confidentialité accepté", "Confidentiality pledge accepted"],
    "a.m.pledgeNo": ["Engagement non accepté", "Pledge not accepted"],
    "a.m.you": [" (vous)", " (you)"],
    "a.m.load": ["{n} à prier", "{n} to pray"],
    "a.m.active": ["Actif", "Active"],
    "a.m.paused": ["En pause", "Paused"],
    "a.m.pause": ["Mettre en pause", "Pause"],
    "a.m.resume": ["Réactiver", "Reactivate"],
    "a.m.pausedToast": ["Membre mis en pause.", "Member paused."],
    "a.m.resumedToast": ["Membre réactivé.", "Member reactivated."],
    "a.m.member": ["Membre", "Member"],
    "a.s.sub": ["Comment les demandes sont réparties entre les intercesseurs.", "How requests are distributed among intercessors."],
    "a.s.explain": ["Chaque nouvelle demande est confiée aux intercesseurs actifs qui ont le moins de demandes à prier en ce moment. En cas d’égalité, le choix se fait au hasard. Vous pouvez toujours ajouter ou retirer un intercesseur à la main.", "Each new request is assigned to the active intercessors who currently have the fewest requests to pray for. Ties are broken at random. You can always add or remove an intercessor by hand."],
    "a.s.auto": ["Répartir automatiquement", "Distribute automatically"],
    "a.s.auto.hint": ["Dès qu’une demande arrive. Sinon, utilisez le bouton « Répartir » dans Demandes.", "As soon as a request arrives. Otherwise, use the “Distribute” button in Requests."],
    "a.s.per": ["Nombre d’intercesseurs par demande", "Intercessors per request"],
    "a.s.save": ["Enregistrer", "Save"],
    "a.s.saved": ["Réglages enregistrés.", "Settings saved."],
    "a.nav.stats": ["Statistiques", "Statistics"],
    "a.st.title": ["Statistiques", "Statistics"],
    "a.st.sub": ["Comment va le service de prière, en quelques chiffres.", "How the prayer service is doing, in a few numbers."],
    "a.st.req30": ["demandes ces 30 derniers jours", "requests in the last 30 days"],
    "a.st.prayed7": ["prières cochées ces 7 derniers jours", "prayers checked in the last 7 days"],
    "a.st.delay": ["délai moyen avant la première prière", "average time before the first prayer"],
    "a.st.waiting": ["demandes ouvertes sans prière encore", "open requests not yet prayed for"],
    "a.st.weeks": ["Demandes reçues par semaine", "Requests received per week"],
    "a.st.weekOf": ["Semaine du {date}", "Week of {date}"],
    "a.st.byLang": ["Par langue", "By language"],
    "a.st.byCat": ["Par catégorie", "By category"],
    "a.st.none": ["Pas encore de données.", "No data yet."],
    "a.st.note": ["Les demandes sont effacées 6 mois après leur arrivée : ces chiffres portent sur cette période.", "Requests are deleted 6 months after they arrive: these figures cover that period."],
    "a.st.lessHour": ["moins d’1 h", "under 1 h"],
    "a.st.hours": ["{n} h", "{n} h"],
    "a.st.days": ["{n} jours", "{n} days"],
    "a.vd.title": ["Verset du jour", "Verse of the day"],
    "a.vd.explain": ["Préparez les versets à l’avance. L’accueil montre celui du jour dans la langue du visiteur ; sinon, il garde le verset habituel. Indiquez la version de la Bible dans la référence.", "Prepare verses ahead of time. The home page shows today’s verse in the visitor’s language; otherwise it keeps the usual verse. Include the Bible version in the reference."],
    "a.vd.date": ["Date", "Date"],
    "a.vd.lang": ["Langue", "Language"],
    "a.vd.body": ["Texte du verset", "Verse text"],
    "a.vd.ref": ["Référence et version", "Reference and version"],
    "a.vd.save": ["Enregistrer le verset", "Save the verse"],
    "a.vd.saved": ["Verset enregistré.", "Verse saved."],
    "a.vd.incomplete": ["Remplissez la date, le texte et la référence.", "Fill in the date, the text and the reference."],
    "a.vd.planned": ["programmé", "scheduled"],
    "a.vd.del": ["Supprimer", "Delete"],
    "a.vd.delQ": ["Supprimer ce verset ?", "Delete this verse?"],
    "a.vd.delYes": ["Oui, supprimer", "Yes, delete"],
    "a.vd.deleted": ["Verset supprimé.", "Verse deleted."],
    "a.vd.none": ["Aucun verset pour l’instant.", "No verses yet."],
    "a.vd.missing": ["Exécutez la migration 013 dans Supabase pour activer le verset du jour.", "Run migration 013 in Supabase to turn on the verse of the day."],
    "verse.today": ["Verset du jour", "Verse of the day"],
    "install.btn": ["Installer l’application", "Install the app"],
    "install.ios": ["Sur iPhone : touchez le bouton Partager de Safari, puis « Sur l’écran d’accueil ».", "On iPhone: tap Safari’s Share button, then “Add to Home Screen”."],
    "a.mfa.required": ["Par sécurité, la base de données n’ouvre les demandes à l’administrateur qu’après le code à 6 chiffres. Activez la double authentification dans Réglages, puis reconnectez-vous.", "For security, the database only opens requests to the administrator after the 6-digit code. Enable two-step verification in Settings, then sign in again."],
    "a.mfa.title": ["Double authentification de votre compte", "Two-step verification for your account"],
    "a.mfa.off": ["Pas encore activée : votre compte, qui donne accès à toutes les demandes, n’est protégé que par un mot de passe.", "Not enabled yet: your account, which gives access to every request, is protected by a password only."],
    "a.mfa.on": ["Activée ✓ — {n} application(s) d’authentification. À chaque connexion, un code à 6 chiffres vous sera demandé.", "Enabled ✓ — {n} authenticator app(s). A 6-digit code will be asked at every sign-in."],
    "a.mfa.enable": ["Activer la double authentification", "Enable two-step verification"],
    "a.mfa.addBackup": ["Ajouter une application de secours", "Add a backup app"],
    "a.mfa.step1": ["1. Installez une application d’authentification sur votre téléphone : Google Authenticator, Microsoft Authenticator ou Bitwarden.", "1. Install an authenticator app on your phone: Google Authenticator, Microsoft Authenticator or Bitwarden."],
    "a.mfa.step2": ["2. Dans l’application, ajoutez un compte et scannez ce code QR. Sans appareil photo, entrez plutôt la clé ci-dessous.", "2. In the app, add an account and scan this QR code. Without a camera, type the key below instead."],
    "a.mfa.step3": ["3. Entrez le code à 6 chiffres que l’application affiche maintenant.", "3. Enter the 6-digit code the app now shows."],
    "a.mfa.key": ["Clé à saisir à la main", "Key to type by hand"],
    "a.mfa.confirm": ["Confirmer", "Confirm"],
    "a.mfa.cancel": ["Annuler", "Cancel"],
    "a.mfa.done": ["Double authentification activée.", "Two-step verification enabled."],
    "a.mfa.recovery": ["Si vous perdez votre téléphone : connectez-vous au tableau de bord Supabase, puis Authentication → Users → votre compte → retirez le facteur MFA. Ajoutez une application de secours (par exemple Bitwarden sur l’ordinateur) pour ne pas en arriver là.", "If you lose your phone: sign in to the Supabase dashboard, then Authentication → Users → your account → remove the MFA factor. Add a backup app (for example Bitwarden on your computer) to avoid that."],
    "a.mfa.err": ["Erreur : {msg}", "Error: {msg}"],
    "a.mfa.badCode": ["Code incorrect ou expiré : attendez le prochain code et réessayez.", "Incorrect or expired code: wait for the next code and try again."],
    "a.ann.title": ["Annonce : nouvelle adresse du site", "Announcement: new site address"],
    "a.ann.explain": ["Un courriel par personne, dans sa langue, depuis equipe@yachadezer.com : aux intercesseurs et candidats, et aux demandeurs dont la demande est ouverte et qui ont demandé une réponse par courriel. Avis de service seulement. Personne ne reçoit l’annonce deux fois.", "One email per person, in their language, from equipe@yachadezer.com: to intercessors and applicants, and to requesters whose request is open and who asked for an email reply. Service notice only. Nobody receives it twice."],
    "a.ann.preview": ["1. Aperçu", "1. Preview"],
    "a.ann.test": ["2. Essai à mon adresse", "2. Test to my address"],
    "a.ann.confirmLabel": ["3. Pour envoyer, tapez ENVOYER", "3. To send, type ENVOYER"],
    "a.ann.send": ["Envoyer l’annonce", "Send the announcement"],
    "a.ann.working": ["Un instant…", "One moment…"],
    "a.ann.counts": ["{equipe} membres de l’équipe et {demandeurs} demandeurs. Déjà envoyés : {deja}. Restants : {restants}.", "{equipe} team members and {demandeurs} requesters. Already sent: {deja}. Remaining: {restants}."],
    "a.ann.langs": ["Langues : {list}", "Languages: {list}"],
    "a.ann.testSent": ["Essai envoyé : regardez votre boîte (2 courriels).", "Test sent: check your inbox (2 emails)."],
    "a.ann.progress": ["Envoyés : {n}. Restants : {restants}…", "Sent: {n}. Remaining: {restants}…"],
    "a.ann.done": ["Terminé : {n} courriels envoyés.", "Done: {n} emails sent."],
    "a.ann.stopped": ["Arrêté après {n} envois : {msg}. Vous pourrez reprendre plus tard, sans doublon.", "Stopped after {n} emails: {msg}. You can resume later, without duplicates."],
    "a.ann.err": ["Erreur : {msg}", "Error: {msg}"],

    // ---------- Anti-spam ----------
    "err.spam": ["Trop d’envois en peu de temps. Réessayez dans une heure.", "Too many submissions in a short time. Please try again in an hour."],

    // ---------- Lien de suivi (après l'envoi) ----------
    "follow.title": ["Votre lien de suivi privé", "Your private follow-up link"],
    "follow.explain": ["Gardez ce lien précieusement : c’est la seule façon de voir combien de personnes ont prié pour vous, de partager un témoignage ou de supprimer votre demande. Nous ne pouvons pas le retrouver pour vous.", "Keep this link safe: it is the only way to see how many people prayed for you, share a testimony or delete your request. We cannot recover it for you."],
    "follow.copy": ["Copier le lien", "Copy link"],
    "follow.copied": ["Lien copié.", "Link copied."],
    "follow.copySel": ["Lien sélectionné : faites Ctrl+C (ou Copier).", "Link selected: press Ctrl+C (or Copy)."],
    "follow.open": ["Ouvrir ma page de suivi", "Open my follow-up page"],

    // ---------- Page de suivi ----------
    "s.title": ["Suivi de ma demande · Yachad Ezer", "My request · Yachad Ezer"],
    "s.eyebrow": ["Suivi privé", "Private follow-up"],
    "s.h1": ["Votre demande est portée", "Your request is being carried"],
    "s.loading": ["Recherche de votre demande…", "Looking for your request…"],
    "s.notfound.h": ["Lien introuvable", "Link not found"],
    "s.notfound.p": ["Ce lien ne correspond à aucune demande. Elle a peut-être été supprimée, ou elle a dépassé les 6 mois de conservation.", "This link doesn’t match any request. It may have been deleted, or it is past the 6-month retention period."],
    "s.code": ["Référence", "Reference"],
    "s.received": ["Reçue {when}", "Received {when}"],
    "s.expires": ["Supprimée automatiquement le {date}", "Automatically deleted on {date}"],
    "s.prayed.none": ["Votre demande vient d’être confiée. Des intercesseurs vont prier pour vous.", "Your request has just been assigned. Intercessors will pray for you."],
    "s.prayed.waiting": ["Votre demande attend un intercesseur. Elle sera confiée très bientôt.", "Your request is waiting for an intercessor. It will be assigned very soon."],
    "s.prayed.one": ["1 personne a prié pour vous.", "1 person has prayed for you."],
    "s.prayed.many": ["{n} personnes ont prié pour vous.", "{n} people have prayed for you."],
    "s.assigned": ["{n} intercesseur(s) portent votre demande.", "{n} intercessor(s) are carrying your request."],
    "s.reply": ["Une réponse vous a été transmise.", "A reply has been sent to you."],
    "s.closed": ["Cette demande est maintenant fermée.", "This request is now closed."],
    "s.t.h": ["Dieu a répondu ? Partagez un témoignage", "Has God answered? Share a testimony"],
    "s.t.p": ["Votre témoignage encouragera d’autres personnes. Il sera relu avant d’être publié, sans votre nom si vous le voulez.", "Your testimony will encourage others. It will be reviewed before being published, without your name if you wish."],
    "s.t.body": ["Votre témoignage", "Your testimony"],
    "s.t.name": ["Prénom à afficher <span class=\"hint\">· facultatif, sinon « Anonyme »</span>", "First name to display <span class=\"hint\">· optional, otherwise “Anonymous”</span>"],
    "s.t.consent": ["J’accepte que ce témoignage soit publié sur le site de Yachad Ezer. Je peux demander son retrait en tout temps.", "I agree that this testimony may be published on the Yachad Ezer website. I can ask for it to be removed at any time."],
    "s.t.send": ["Envoyer mon témoignage", "Send my testimony"],
    "s.t.sent": ["Merci ! Votre témoignage sera relu puis publié.", "Thank you! Your testimony will be reviewed and then published."],
    "s.t.errBody": ["Écrivez au moins quelques mots.", "Please write at least a few words."],
    "s.t.social": ["Facultatif : j’accepte aussi qu’il soit partagé sur les réseaux sociaux de Yachad Ezer (Facebook, Instagram, TikTok, YouTube), avec le prénom choisi ci-dessus seulement.", "Optional: I also agree that it may be shared on Yachad Ezer’s social media (Facebook, Instagram, TikTok, YouTube), with only the name given above."],
    "a.tst.social": ["✓ Réseaux sociaux OK", "✓ Social media OK"],
    "a.tst.noSocial": ["Site seulement", "Website only"],
    "a.tst.socialHint": ["Seuls les témoignages marqués « Réseaux sociaux OK » peuvent servir dans une vidéo ou un réseau social.", "Only testimonies marked “Social media OK” may be used in a video or on social media."],
    "s.t.errConsent": ["Votre accord est nécessaire pour publier.", "Your agreement is needed to publish."],
    "s.del.h": ["Supprimer ma demande", "Delete my request"],
    "s.del.p": ["Votre demande, votre prénom, vos coordonnées et les notes des intercesseurs seront effacés définitivement.", "Your request, first name, contact details and the intercessors’ notes will be permanently erased."],
    "s.del.btn": ["Supprimer ma demande", "Delete my request"],
    "s.del.q": ["Effacer définitivement ? Cette action est irréversible.", "Permanently erase? This cannot be undone."],
    "s.del.yes": ["Oui, tout effacer", "Yes, erase everything"],
    "s.del.done": ["Votre demande a été effacée. Que Dieu vous garde.", "Your request has been erased. May God keep you."],
    "s.err": ["Une erreur est survenue. Réessayez dans un moment.", "Something went wrong. Please try again in a moment."],

    // ---------- Témoignages (page publique) ----------
    "tst.eyebrow": ["Prières exaucées", "Answered prayers"],
    "tst.title": ["Ils témoignent", "Their testimonies"],
    "tst.anon": ["Anonyme", "Anonymous"],

    // ---------- Mot de passe oublié ----------
    "pw.title": ["Mot de passe oublié · Yachad Ezer", "Forgot password · Yachad Ezer"],
    "pw.link": ["Mot de passe oublié ?", "Forgot your password?"],
    "pw.h1": ["Mot de passe oublié", "Forgot your password"],
    "pw.p": ["Entrez votre courriel. Si un compte existe, vous recevrez un lien pour choisir un nouveau mot de passe.", "Enter your email. If an account exists, you will receive a link to choose a new password."],
    "pw.send": ["Recevoir le lien", "Send me the link"],
    "pw.sent": ["Si un compte existe pour cette adresse, un courriel vient d’être envoyé. Pensez à regarder dans les indésirables.", "If an account exists for this address, an email has just been sent. Remember to check your spam folder."],
    "pw.new.h1": ["Nouveau mot de passe", "New password"],
    "pw.new.p": ["Choisissez un nouveau mot de passe d’au moins 8 caractères.", "Choose a new password of at least 8 characters."],
    "pw.new.label": ["Nouveau mot de passe", "New password"],
    "pw.new.confirm": ["Confirmez le mot de passe", "Confirm the password"],
    "pw.new.save": ["Enregistrer", "Save"],
    "pw.new.mismatch": ["Les deux mots de passe ne sont pas identiques.", "The two passwords don’t match."],
    "pw.new.done": ["Mot de passe changé. Vous pouvez vous connecter.", "Password changed. You can sign in."],
    "pw.back": ["Retour à la connexion", "Back to sign in"],

    // ---------- Portail intercesseur : mon compte ----------
    "m.account": ["Mon compte", "My account"],
    "m.acc.title": ["Mon compte", "My account"],
    "m.acc.notify": ["Recevoir un courriel quand une demande m’est confiée", "Email me when a request is assigned to me"],
    "m.acc.notify.saved": ["Préférence enregistrée.", "Preference saved."],
    "m.acc.del.h": ["Quitter l’équipe et supprimer mon compte", "Leave the team and delete my account"],
    "m.acc.del.p": ["Votre compte, votre profil, vos attributions et vos observations seront effacés définitivement.", "Your account, profile, assignments and notes will be permanently erased."],
    "m.acc.del.btn": ["Supprimer mon compte", "Delete my account"],
    "m.acc.del.q": ["Supprimer définitivement votre compte ?", "Permanently delete your account?"],
    "m.acc.del.yes": ["Oui, supprimer", "Yes, delete"],
    "m.acc.del.lastAdmin": ["Vous êtes le seul administrateur : nommez d’abord quelqu’un d’autre.", "You are the only administrator: appoint someone else first."],

    // ---------- Portail admin : témoignages, suppression, courriel ----------
    "a.nav.tst": ["Témoignages", "Testimonies"],
    "a.tst.sub": ["Relisez chaque témoignage avant de le publier sur la page d’accueil.", "Review each testimony before publishing it on the home page."],
    "a.tst.f.pending": ["En attente", "Pending"],
    "a.tst.f.published": ["Publiés", "Published"],
    "a.tst.f.refused": ["Refusés", "Declined"],
    "a.tst.empty": ["Aucun témoignage ici.", "No testimonies here."],
    "a.tst.publish": ["Publier", "Publish"],
    "a.tst.unpublish": ["Retirer de la page", "Unpublish"],
    "a.tst.refuse": ["Refuser", "Decline"],
    "a.tst.published": ["Témoignage publié.", "Testimony published."],
    "a.tst.unpublished": ["Témoignage retiré.", "Testimony unpublished."],
    "a.tst.refused": ["Témoignage refusé.", "Testimony declined."],
    "a.tst.deleted": ["Témoignage supprimé.", "Testimony deleted."],
    "a.tst.by": ["Signé : {name} · reçu {when}", "Signed: {name} · received {when}"],
    "a.tst.st.en_attente": ["En attente", "Pending"],
    "a.tst.st.publie": ["Publié", "Published"],
    "a.tst.st.refuse": ["Refusé", "Declined"],
    "a.m.deleteAcc": ["Supprimer le compte", "Delete account"],
    "a.m.delete.q": ["Supprimer définitivement ce compte et tout ce qui lui est lié ?", "Permanently delete this account and everything linked to it?"],
    "a.m.deleted": ["Compte supprimé.", "Account deleted."],
    "a.m.refusedList": ["Candidatures refusées", "Declined applications"],
    "a.m.refusedHint": ["Supprimées automatiquement 30 jours après l’inscription.", "Deleted automatically 30 days after sign-up."],
    "a.sendMail": ["Envoyer le courriel", "Send email"],
    "a.sendMail.sending": ["Envoi…", "Sending…"],
    "a.sendMail.done": ["Courriel envoyé et observation marquée comme transmise.", "Email sent and note marked as passed on."],
    "a.sendMail.err": ["Le courriel n’est pas parti : {msg}", "The email was not sent: {msg}"],
    // ---------- Version 3 : langues, RGPD, crise, export ----------
    "privacy.7.s": ["Où sont vos données", "Where your data is"],
    "privacy.7.b": ["Hébergement : Supabase, au Canada (possiblement hors du Québec). Courriels : Brevo (France), seulement si vous demandez une réponse par courriel. Les pages du site sont servies par GitHub Pages, qui ne reçoit pas votre demande. Si vous écrivez depuis l’Union européenne, vos données sont donc transférées au Canada. Ce transfert ne repose pas sur une garantie européenne particulière : vous y consentez en envoyant le formulaire (RGPD, art. 49.1.a). Vous pouvez retirer ce consentement en supprimant votre demande.", "Hosting: Supabase, in Canada. Emails: Brevo (France), only if you ask for a reply by email. The site’s pages are served by GitHub Pages, which does not receive your request. If you write from the European Union, your data is therefore transferred to Canada. This transfer does not rely on a specific European safeguard: you consent to it by sending the form (GDPR, Art. 49(1)(a)). You can withdraw this consent by deleting your request."],
    "privacy.8.s": ["Âge minimum", "Minimum age"],
    "privacy.8.b": ["14 ans ou plus. Si la loi de votre pays fixe un âge plus élevé pour consentir seul (par exemple 15 ou 16 ans dans plusieurs pays d’Europe), c’est cet âge qui compte : sinon, demandez à un parent de remplir le formulaire avec vous.", "14 or older. If the law of your country sets a higher age to consent on your own (for example 15 or 16 in several European countries), that age applies: otherwise, ask a parent to fill in the form with you."],
    "privacy.9.s": ["Langue de référence", "Reference language"],
    "privacy.9.b": ["Ce texte est traduit pour vous aider à le lire. En cas de différence, la version française fait foi.", "This text is translated to help you read it. If there is any difference, the French version prevails."],
    "f.lang": ["Langue de votre demande", "Language of your request"],
    "f.lang.hint": ["Nous la confions en priorité à des intercesseurs qui parlent cette langue.", "We give it first to intercessors who speak this language."],
    "crisis.t": ["En danger ?", "In danger?"],
    "crisis.p": ["Si votre vie ou celle de quelqu’un est en danger, appelez tout de suite les urgences de votre pays. Pour parler à quelqu’un maintenant, gratuitement : <a href=\"https://findahelpline.com\" target=\"_blank\" rel=\"noopener\">findahelpline.com</a> (lignes d’écoute dans plus de 100 pays). Au Canada : composez ou textez le 9-8-8.", "If your life or someone else’s is in danger, call your country’s emergency number right away. To talk to someone now, for free: <a href=\"https://findahelpline.com\" target=\"_blank\" rel=\"noopener\">findahelpline.com</a> (helplines in more than 100 countries). In Canada: call or text 9-8-8."],
    "s.x.h": ["Télécharger mes données", "Download my data"],
    "s.x.p": ["Un fichier avec tout ce que nous gardons sur cette demande : le texte, la date, votre prénom et vos coordonnées si vous les avez donnés. Les intercesseurs n’y figurent pas.", "A file with everything we keep about this request: the text, the date, your first name and contact details if you gave them. The intercessors are not included."],
    "s.x.btn": ["Télécharger (fichier JSON)", "Download (JSON file)"],
    "s.x.warn": ["Ce lien donne accès au texte de votre demande : ne le partagez pas.", "This link gives access to the text of your request: do not share it."],
    "join.langs": ["Langues dans lesquelles vous pouvez prier", "Languages you can pray in"],
    "join.langs.hint": ["Cochez-en au moins une (8 au plus). Les demandes écrites dans ces langues vous seront confiées en priorité.", "Tick at least one (8 at most). Requests written in these languages will be given to you first."],
    "join.country": ["Pays de résidence <span class=\"hint\">· facultatif</span>", "Country of residence <span class=\"hint\">· optional</span>"],
    "join.e.langs": ["Choisissez entre 1 et 8 langues.", "Choose between 1 and 8 languages."],
    "dispo.title": ["Quand pouvez-vous prier ?", "When can you pray?"],
    "dispo.hint": ["Facultatif. Heures de votre fuseau horaire ({tz}). Vous pourrez les changer dans « Mon compte ».", "Optional. Times in your time zone ({tz}). You can change them in “My account”."],
    "dispo.day": ["Jour", "Day"],
    "dispo.every": ["Tous les jours", "Every day"],
    "dispo.from": ["de", "from"],
    "dispo.to": ["à", "to"],
    "dispo.add": ["Ajouter un créneau", "Add a time slot"],
    "dispo.remove": ["Retirer ce créneau", "Remove this time slot"],
    "dispo.err.order": ["Vérifiez les heures : la fin doit venir après le début.", "Check the times: the end must come after the start."],
    "dispo.err.max": ["Au plus {n} créneaux par semaine.", "At most {n} time slots per week."],
    "err.tz": ["Ce fuseau horaire n’est pas reconnu.", "This time zone is not recognised."],
    "m.acc.profile.h": ["Mon profil", "My profile"],
    "m.acc.church": ["Église ou communauté (facultatif)", "Church or community (optional)"],
    "m.acc.country": ["Pays de résidence (facultatif)", "Country of residence (optional)"],
    "m.acc.tz": ["Fuseau horaire", "Time zone"],
    "m.acc.tz.hint": ["Vos disponibilités sont lues dans ce fuseau.", "Your availability is read in this time zone."],
    "m.acc.save": ["Enregistrer", "Save"],
    "m.acc.saved": ["Enregistré.", "Saved."],
    "m.acc.dispo.hint": ["Heures dans votre fuseau ({tz}). Les demandes peuvent vous être confiées en priorité les jours où vous êtes disponible.", "Times in your time zone ({tz}). Requests may be given to you first on the days you are available."],
    "m.acc.login.h": ["Connexion", "Sign-in"],
    "m.acc.email.hint": ["Pour changer d’adresse, nous envoyons un lien de confirmation. Il peut être demandé depuis l’ancienne et la nouvelle adresse.", "To change your address, we send a confirmation link. It may be requested from both the old and the new address."],
    "m.acc.email.btn": ["Changer de courriel", "Change email"],
    "m.acc.email.same": ["C’est déjà votre adresse.", "This is already your address."],
    "m.acc.email.sent": ["Lien envoyé à {email}. Le changement se fera quand vous l’aurez confirmé.", "Link sent to {email}. The change will happen once you confirm it."],
    "m.acc.pass.old": ["Mot de passe actuel", "Current password"],
    "m.acc.pass.new": ["Nouveau mot de passe", "New password"],
    "m.acc.pass.new2": ["Confirmez le nouveau mot de passe", "Confirm the new password"],
    "m.acc.pass.btn": ["Changer de mot de passe", "Change password"],
    "m.acc.pass.needOld": ["Entrez votre mot de passe actuel.", "Enter your current password."],
    "m.acc.pass.wrongOld": ["Le mot de passe actuel n’est pas le bon.", "The current password is incorrect."],
    "m.acc.pass.same": ["Le nouveau mot de passe doit être différent de l’ancien.", "The new password must be different from the old one."],
    "m.acc.pass.weak": ["Évitez de mettre votre courriel dans le mot de passe.", "Avoid putting your email in the password."],
    "m.acc.pass.done": ["Mot de passe changé. Vos autres appareils ont été déconnectés.", "Password changed. Your other devices have been signed out."],
    "m.acc.data.h": ["Mes données", "My data"],
    "m.acc.data.p": ["Téléchargez tout ce que Yachad Ezer garde sur vous : profil, disponibilités, codes des demandes reçues, vos observations et vos messages « Nous contacter ».", "Download everything Yachad Ezer keeps about you: profile, availability, codes of the requests you received, your notes and your “Contact us” messages."],
    "m.acc.data.btn": ["Télécharger mes données (JSON)", "Download my data (JSON)"],
    "m.acc.migration": ["La base n’est pas à jour : l’administrateur doit exécuter la migration 004.", "The database is out of date: the administrator must run migration 004."],
    "tr.btn": ["Traduire ({from})", "Translate ({from})"],
    "tr.auto": ["autre langue", "other language"],
    "tr.working": ["Traduction sur votre appareil…", "Translating on your device…"],
    "tr.downloading": ["Téléchargement du traducteur : {pct} %", "Downloading the translator: {pct}%"],
    "tr.label": ["Traduction automatique ({to}), faite sur votre appareil :", "Automatic translation ({to}), done on your device:"],
    "tr.unsupported": ["Ce navigateur ne sait pas encore traduire sur l’appareil. Ouvrez le portail dans Chrome sur ordinateur. Ne collez pas la demande dans un site de traduction : son texte sortirait de l’équipe.", "This browser can’t translate on the device yet. Open the portal in Chrome on a computer. Don’t paste the request into a translation website: its text would leave the team."],
    "tr.pair": ["Cette langue n’est pas encore disponible dans le traducteur de votre navigateur.", "This language isn’t available yet in your browser’s translator."],
    "tr.failed": ["La traduction n’a pas fonctionné. Réessayez.", "The translation didn’t work. Please try again."],
    "m.reqLang": ["Écrite en {lang}", "Written in {lang}"],
    "a.m.langs": ["Langues", "Languages"],
    "a.m.country": ["Pays", "Country"],
    "a.m.dispo": ["Disponibilités", "Availability"],
    "a.m.noDispo": ["non indiquées", "not given"],
    "a.cov.h": ["Couverture de prière", "Prayer coverage"],
    "a.cov.p": ["Nombre d’intercesseurs actifs disponibles, heure par heure, dans votre fuseau ({tz}). Les cases vides sont des moments sans personne.", "Number of active intercessors available, hour by hour, in your time zone ({tz}). Empty cells are times with no one."],
    "a.cov.empty": ["Aucune disponibilité indiquée pour l’instant.", "No availability given yet."],
    "a.cov.cell": ["{day}, {hour} h : {n} intercesseur(s)", "{day}, {hour}:00: {n} intercessor(s)"],
    "a.cov.lang": ["Langue", "Language"],
    "a.cov.req": ["Demandes ouvertes", "Open requests"],
    "a.cov.ppl": ["Intercesseurs qui la parlent", "Intercessors who speak it"],
    // ---------- Nous contacter ----------
    "nav.contact": ["Nous contacter", "Contact us"],
    "nav.how": ["Comment ça marche", "How it works"],
    "cm.title": ["Comment ça marche · Yachad Ezer", "How it works · Yachad Ezer"],
    "cm.h1": ["Yachad Ezer en deux vidéos", "Yachad Ezer in two videos"],
    "cm.p": ["Une minute pour comprendre comment confier un sujet de prière ou devenir intercesseur, puis comment nous protégeons votre confiance.", "One minute to see how to share a prayer request or become an intercessor, then how we protect your trust."],
    "cm.v1.h": ["Demander la prière, devenir intercesseur", "Ask for prayer, become an intercessor"],
    "cm.v1.p": ["Comment confier une demande en toute confidence, la suivre avec votre lien privé et rejoindre l’équipe qui prie.", "How to share a request in confidence, follow it with your private link and join the team that prays."],
    "cm.v2.h": ["Témoignages, vie privée et aide", "Testimonies, privacy and help"],
    "cm.v2.p": ["Comment partager un témoignage, ce que nous faisons de vos renseignements, où trouver de l’aide urgente et comment nous écrire.", "How to share a testimony, what we do with your information, where to find urgent help and how to write to us."],
    "cm.see": ["Voir en vidéo →", "Watch the video →"],
    "cm.note": ["Vidéos en français et en anglais pour le moment, avec sous-titres. Les autres langues arrivent bientôt.", "Videos in French and English for now, with subtitles. Other languages are coming soon."],
    "ct.title": ["Nous contacter · Yachad Ezer", "Contact us · Yachad Ezer"],
    "ct.side": ["Nous lisons chaque message", "We read every message"],
    "ct.eyebrow": ["Nous contacter", "Contact us"],
    "ct.h1": ["Une remarque ? Écrivez-nous.", "Something to tell us? Write to us."],
    "ct.p": ["Un problème sur le site, une idée pour l’améliorer, une question : nous lisons chaque message.", "A problem on the site, an idea to improve it, a question: we read every message."],
    "ct.prayer": ["Pour une demande de prière, utilisez plutôt <a href=\"./#demande\">le formulaire de demande</a> : il est confidentiel et confié aux intercesseurs.", "For a prayer request, please use <a href=\"./#demande\">the request form</a> instead: it is confidential and goes to the intercessors."],
    "ct.kind": ["C’est à propos de…", "This is about…"],
    "ct.k.bug": ["Un problème", "A problem"],
    "ct.k.idee": ["Une idée", "An idea"],
    "ct.k.question": ["Une question", "A question"],
    "ct.k.autre": ["Autre chose", "Something else"],
    "ct.msg": ["Votre message", "Your message"],
    "ct.msg.hint": ["Pour un problème : ce que vous faisiez, ce qui s’est passé, ce que vous attendiez. N’écrivez jamais de mot de passe.", "For a problem: what you were doing, what happened, what you expected. Never write a password."],
    "ct.msg.ph": ["Ex. : Sur mon téléphone, le bouton « Envoyer ma demande » ne réagit pas.", "E.g.: On my phone, the “Send my request” button does nothing."],
    "ct.msg.err": ["Écrivez au moins quelques mots (10 caractères).", "Write at least a few words (10 characters)."],
    "ct.page": ["Page concernée <span class=\"hint\">· facultatif</span>", "Page concerned <span class=\"hint\">· optional</span>"],
    "ct.page.ph": ["Ex. : la page d’accueil, Mon compte", "E.g.: the home page, My account"],
    "ct.tech": ["Joindre les informations techniques (navigateur et appareil) :", "Attach technical details (browser and device):"],
    "ct.email": ["Votre courriel <span class=\"hint\">· seulement si vous voulez une réponse</span>", "Your email <span class=\"hint\">· only if you want a reply</span>"],
    "ct.privacy": ["Votre message et votre courriel servent seulement à vous répondre et à améliorer le site. Ils sont effacés automatiquement après 6 mois.", "Your message and email are used only to reply to you and to improve the site. They are deleted automatically after 6 months."],
    "ct.wa.title": ["Vous préférez WhatsApp ?", "Prefer WhatsApp?"],
    "ct.wa.hint": ["Pour une question ou un problème sur le site. Pour une demande de prière, utilisez plutôt le formulaire confidentiel de l’accueil. WhatsApp appartient à Meta : votre numéro sera visible par notre équipe.", "For a question or a problem with the website. For a prayer request, please use the confidential form on the home page instead. WhatsApp belongs to Meta: your number will be visible to our team."],
    "ct.wa.btn": ["Écrire sur WhatsApp", "Message us on WhatsApp"],
    "ct.wa.text": ["Bonjour Yachad Ezer, j’ai une question : ", "Hello Yachad Ezer, I have a question: "],
    "ct.send": ["Envoyer le message", "Send the message"],
    "ct.done.h": ["Merci, votre message est bien arrivé.", "Thank you, your message has arrived."],
    "ct.done.p": ["Nous le lisons. Comme vous avez laissé votre courriel, nous vous répondrons.", "We are reading it. Since you left your email, we will reply to you."],
    "ct.done.noreply": ["Nous le lisons. Sans courriel, nous ne pourrons pas vous répondre, mais votre message compte.", "We are reading it. Without an email we can’t reply, but your message matters."],
    "ct.again": ["Écrire un autre message", "Write another message"],
    "m.contact": ["Signaler un problème", "Report a problem"],
    "a.nav.contact": ["Messages", "Messages"],
    "a.ct.title": ["Messages reçus", "Messages received"],
    "a.ct.sub": ["Problèmes, idées et questions envoyés depuis « Nous contacter ». Effacés automatiquement après 6 mois.", "Problems, ideas and questions sent from “Contact us”. Deleted automatically after 6 months."],
    "a.ct.open": ["À traiter", "To handle"],
    "a.ct.all": ["Tous", "All"],
    "a.ct.empty": ["Aucun message à traiter.", "No messages to handle."],
    "a.ct.st.nouveau": ["Nouveau", "New"],
    "a.ct.st.en_cours": ["En cours", "In progress"],
    "a.ct.st.traite": ["Traité", "Handled"],
    "a.ct.progress": ["Je m’en occupe", "I’m on it"],
    "a.ct.done": ["Marquer traité", "Mark as handled"],
    "a.ct.reopen": ["Rouvrir", "Reopen"],
    "a.ct.del": ["Supprimer", "Delete"],
    "a.ct.del.q": ["Supprimer ce message ?", "Delete this message?"],
    "a.ct.del.yes": ["Oui, supprimer", "Yes, delete"],
    "a.ct.page": ["Page", "Page"],
    "a.ct.tech": ["Appareil", "Device"],
    "a.ct.reply": ["Répondre à", "Reply to"],
    "a.ct.noemail": ["Pas de courriel : réponse impossible", "No email: no reply possible"],
    "a.ct.member": ["Écrit par l’intercesseur {name}", "Written by intercessor {name}"],
    "a.ct.source": ["Provenance", "Source"],
    "a.ct.src.form": ["Formulaire du site", "Site form"],
    "a.ct.src.mail": ["Courriels reçus", "Received emails"],
    "a.mail.sub": ["Les courriels écrits à contact@ et equipe@yachadezer.com. Une copie reste aussi dans Gmail. Votre réponse part de la même adresse. Effacés automatiquement après 12 mois.", "Emails written to contact@ and equipe@yachadezer.com. A copy also stays in Gmail. Your reply is sent from the same address. Deleted automatically after 12 months."],
    "a.mail.migration": ["Les courriels reçus ne sont pas encore activés : exécutez supabase/migrations/014_courriels_entrants.sql, puis suivez docs/courriels.md.", "Received emails are not enabled yet: run supabase/migrations/014_courriels_entrants.sql, then follow docs/courriels.md."],
    "a.mail.empty": ["Aucun courriel ici.", "No emails here."],
    "a.mail.f.spam": ["Pourriels", "Spam"],
    "a.mail.st.nouveau": ["Nouveau", "New"],
    "a.mail.st.lu": ["Lu", "Read"],
    "a.mail.st.repondu": ["Répondu", "Replied"],
    "a.mail.st.archive": ["Archivé", "Archived"],
    "a.mail.st.pourriel": ["Pourriel", "Spam"],
    "a.mail.attach": ["Pièce jointe : voir Gmail", "Attachment: see Gmail"],
    "a.mail.nosubject": ["(sans sujet)", "(no subject)"],
    "a.mail.nobody": ["(courriel sans texte : voir Gmail)", "(no text: see Gmail)"],
    "a.mail.reply": ["Votre réponse à {to}", "Your reply to {to}"],
    "a.mail.ph": ["Bonjour…", "Hello…"],
    "a.mail.send": ["Envoyer depuis {from}", "Send from {from}"],
    "a.mail.sent": ["Réponse envoyée depuis {from}.", "Reply sent from {from}."],
    "a.mail.err": ["Envoi impossible : {msg}", "Couldn’t send: {msg}"],
    "a.mail.empty.msg": ["Écrivez une réponse.", "Write a reply."],
    "a.mail.replied": ["Réponse envoyée depuis {from} · {when}", "Reply sent from {from} · {when}"],
    "a.mail.new": ["Nouveau courriel", "New email"],
    "a.mail.new.cancel": ["Fermer", "Close"],
    "a.mail.new.title": ["Écrire un nouveau courriel", "Write a new email"],
    "a.mail.new.hint": ["Pour joindre une personne dont le message n’est pas ici (par exemple arrivé seulement dans Gmail, avant le 24 décembre 2026). Sa réponse arrivera dans « Courriels reçus ».", "To reach someone whose message isn’t here (for example one that only reached Gmail, before December 24, 2026). Their reply will appear in “Received emails”."],
    "a.mail.from": ["Envoyer depuis", "Send from"],
    "a.mail.to": ["Adresse du destinataire", "Recipient’s address"],
    "a.mail.to.short": ["À :", "To:"],
    "a.mail.subject": ["Sujet", "Subject"],
    "a.mail.msg": ["Message", "Message"],
    "a.mail.new.err.to": ["Adresse du destinataire invalide (une seule adresse).", "Invalid recipient address (one address only)."],
    "a.mail.new.err.subject": ["Écrivez un sujet.", "Write a subject."],
    "a.mail.new.sent": ["Courriel envoyé à {to} depuis {from}.", "Email sent to {to} from {from}."],
    "a.mail.f.sent": ["Envoyés", "Sent"],
    "a.mail.sentList.empty": ["Aucun courriel envoyé pour l’instant.", "No emails sent yet."],
    "a.mail.sent.migration": ["La liste des envois n’est pas encore activée : exécutez supabase/migrations/018_courriels_envoyes.sql dans Supabase.", "The sent list isn’t enabled yet: run supabase/migrations/018_courriels_envoyes.sql in Supabase."],
    "a.obs.write": ["Écrire un nouveau courriel", "Write a new email"],
    "a.pj.add": ["📎 Joindre un fichier", "📎 Attach a file"],
    "a.pj.hint": ["3 fichiers au plus, 4 Mo chacun, 5 Mo en tout : PDF, images, Word, Excel, PowerPoint ou texte. Les fichiers ne sont pas gardés sur le site.", "Up to 3 files, 4 MB each, 5 MB in total: PDF, images, Word, Excel, PowerPoint or text. Files are not kept on the site."],
    "a.pj.remove": ["Retirer {name}", "Remove {name}"],
    "a.pj.err.count": ["3 pièces jointes au plus.", "3 attachments at most."],
    "a.pj.err.type": ["Type de fichier refusé : {name}", "File type not allowed: {name}"],
    "a.pj.err.size": ["Fichier trop lourd (4 Mo au plus) : {name}", "File too large (4 MB max): {name}"],
    "a.pj.err.total": ["Pièces jointes trop lourdes (5 Mo au plus en tout).", "Attachments too large (5 MB max in total)."],
    "a.pj.err.read": ["Impossible de lire le fichier : {name}", "Could not read the file: {name}"],
    "a.mail.read": ["Marquer comme lu", "Mark as read"],
    "a.mail.archive": ["Archiver", "Archive"],
    "a.mail.spam": ["Pourriel", "Spam"],
    "a.ct.copy": ["Copier le courriel", "Copy the email"],
    "a.ct.copied": ["Courriel copié.", "Email copied."],
    "a.ct.saved": ["Statut mis à jour.", "Status updated."],
    "a.ct.deleted": ["Message supprimé.", "Message deleted."],
    "a.ct.migration": ["Exécutez la migration 005 dans Supabase pour recevoir les messages.", "Run migration 005 in Supabase to receive messages."],
    "nav.terms": ["Conditions d’utilisation", "Terms of use"],
    "terms.title": ["Conditions d’utilisation · Yachad Ezer", "Terms of use · Yachad Ezer"],
    "terms.h1": ["Les règles simples de Yachad Ezer", "Yachad Ezer’s simple rules"],
    "terms.updated": ["Dernière mise à jour : 26 décembre 2026", "Last updated: December 26, 2026"],
    "terms.intro": ["En utilisant Yachad Ezer, vous acceptez ces conditions. Elles complètent notre politique de confidentialité (Loi 25 et RGPD), sur la page d’accueil.", "By using Yachad Ezer, you accept these terms. They complete our privacy policy (Quebec Law 25 and GDPR), on the home page."],
    "terms.1.s": ["Le service", "The service"],
    "terms.1.b": ["Yachad Ezer est un service de prière gratuit et bénévole : vous confiez un sujet de prière, et une équipe d’intercesseurs prie pour vous. Il n’y a rien à payer, et personne ne doit vous demander d’argent.", "Yachad Ezer is a free, volunteer prayer service: you share a prayer request, and a team of intercessors prays for you. There is nothing to pay, and no one should ask you for money."],
    "terms.2.s": ["Ce que nous ne sommes pas", "What we are not"],
    "terms.2.b": ["Yachad Ezer n’est pas un service médical, psychologique, juridique ou financier, ni un service d’urgence. La prière ne remplace pas l’avis d’un professionnel. En cas de danger, appelez tout de suite les services d’urgence de votre pays (911 au Canada et aux États-Unis, 112 en Europe).", "Yachad Ezer is not a medical, psychological, legal or financial service, nor an emergency service. Prayer does not replace professional advice. If you are in danger, call your country’s emergency services right away (911 in Canada and the United States, 112 in Europe)."],
    "terms.3.s": ["Âge", "Age"],
    "terms.3.b": ["Le service est ouvert aux personnes de 14 ans ou plus, ou de l’âge plus élevé prévu par la loi de votre pays. Une personne plus jeune peut demander à un parent de remplir le formulaire avec elle. Pour devenir intercesseur, il faut avoir 18 ans ou plus.", "The service is open to people aged 14 or older, or the higher age set by the law of your country. A younger person can ask a parent to fill in the form with them. To become an intercessor, you must be 18 or older."],
    "terms.4.s": ["Ce qui est interdit", "What is not allowed"],
    "terms.4.b": ["<ul><li>Envoyer un contenu haineux, violent, illégal ou à caractère sexuel.</li><li>Demander ou proposer de l’argent, des dons personnels ou des services payants.</li><li>Faire de la publicité ou des envois automatisés (robots).</li><li>Vous faire passer pour quelqu’un d’autre, ou révéler des renseignements sur une personne sans son accord.</li></ul>", "<ul><li>Sending hateful, violent, illegal or sexual content.</li><li>Asking for or offering money, personal donations or paid services.</li><li>Advertising or sending automated messages (bots).</li><li>Pretending to be someone else, or revealing information about a person without their consent.</li></ul>"],
    "terms.5.s": ["Vos demandes et vos témoignages", "Your requests and testimonies"],
    "terms.5.b": ["Vos demandes restent confidentielles : elles ne sont jamais publiées. Un témoignage n’est publié sur le site que si vous l’acceptez, et sur nos réseaux sociaux seulement si vous cochez la case prévue. Vous pouvez demander son retrait en tout temps. Nous pouvons refuser ou retirer un contenu qui ne respecte pas ces règles.", "Your requests stay confidential: they are never published. A testimony is published on the website only if you agree, and on our social media only if you tick the box for it. You can ask for it to be removed at any time. We may refuse or remove content that does not follow these rules."],
    "terms.6.s": ["Les intercesseurs", "Intercessors"],
    "terms.6.b": ["Les intercesseurs sont des bénévoles approuvés par l’administrateur. Chacun signe un engagement de confidentialité. Un compte peut être suspendu ou retiré si ces conditions ou cet engagement ne sont pas respectés.", "Intercessors are volunteers approved by the administrator. Each one signs a confidentiality agreement. An account may be suspended or removed if these terms or that agreement are not respected."],
    "terms.7.s": ["Responsabilité", "Liability"],
    "terms.7.b": ["Nous faisons de notre mieux pour que le service fonctionne et protège vos renseignements, mais il est offert tel quel, sans garantie de disponibilité ni de résultat. Dans les limites permises par la loi, Yachad Ezer n’est pas responsable des décisions que vous prenez à la suite d’un échange sur la plateforme.", "We do our best to keep the service running and to protect your information, but it is provided as is, with no guarantee of availability or results. To the extent permitted by law, Yachad Ezer is not responsible for decisions you make following an exchange on the platform."],
    "terms.8.s": ["Changements", "Changes"],
    "terms.8.b": ["Ces conditions peuvent évoluer. La date de mise à jour est indiquée en haut de la page. Si un changement important vous concerne, nous l’annoncerons sur le site.", "These terms may change. The date of the last update is shown at the top of the page. If an important change affects you, we will announce it on the website."],
    "terms.9.s": ["Droit applicable", "Governing law"],
    "terms.9.b": ["Ces conditions sont régies par les lois du Québec et du Canada. Elles sont traduites pour vous aider à les lire ; en cas de différence, la version française fait foi.", "These terms are governed by the laws of Quebec and Canada. They are translated to help you read them; if there is any difference, the French version prevails."],
    "terms.10.s": ["Nous joindre", "Contact us"],
    "terms.10.b": ["Pour toute question sur ces conditions ou sur vos renseignements personnels, écrivez à l’administrateur de la plateforme, responsable de la protection des renseignements personnels :", "For any question about these terms or your personal information, write to the platform administrator, who is responsible for protecting personal information:"],
    "privacy.officer.title": ["Administrateur de la plateforme Yachad Ezer", "Yachad Ezer platform administrator"],
    "privacy.officer.missing": ["À compléter par l’administrateur", "To be completed by the administrator"]
  };

  // ---------- Langues ----------
  // name : le nom dans la langue elle-même · locale : pour les dates · fb : langue de secours
  var LANGS = {
    fr: { name: "Français",        locale: "fr-CA",   html: "fr-CA",   fb: "fr" },
    en: { name: "English",         locale: "en-CA",   html: "en-CA",   fb: "en" },
    es: { name: "Español",         locale: "es",      html: "es",      fb: "en" },
    pt: { name: "Português",       locale: "pt-BR",   html: "pt-BR",   fb: "en" },
    sw: { name: "Kiswahili",       locale: "sw",      html: "sw",      fb: "en" },
    ht: { name: "Kreyòl ayisyen",  locale: "fr-HT",   html: "ht",      fb: "fr" },
    de: { name: "Deutsch",         locale: "de",      html: "de",      fb: "en" },
    ru: { name: "Русский",         locale: "ru",      html: "ru",      fb: "en" },
    zh: { name: "中文（简体）",      locale: "zh-CN",   html: "zh-Hans", fb: "en" },
    ko: { name: "한국어",            locale: "ko",      html: "ko",      fb: "en" }
  };
  var CODES = Object.keys(LANGS);
  var PACKS = window.YE_PACKS = window.YE_PACKS || {};   // remplies par js/lang/<code>.js
  var VERSION = "28";

  function pick(code) {
    if (code && LANGS[code]) return code;
    var wanted = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "fr"]);
    for (var i = 0; i < wanted.length; i++) {
      var c = String(wanted[i] || "").toLowerCase().split("-")[0];
      if (LANGS[c]) return c;
    }
    return "en";   // aucune de nos langues : l'anglais est le plus partagé
  }

  var lang = null;
  try { lang = localStorage.getItem("ye-lang"); } catch (e) {}
  lang = pick(lang);
  document.documentElement.lang = LANGS[lang].html;

  // Charge le fichier d'une langue (une seule fois). boot.js l'a souvent déjà lancé.
  function loadPack(code, done) {
    if (code === "fr" || code === "en" || PACKS[code]) { done(); return; }
    var id = "ye-pack-" + code;
    var s = document.getElementById(id);
    if (!s) {
      s = document.createElement("script");
      s.id = id;
      s.src = "js/lang/" + code + ".js?v=" + VERSION;
      document.head.appendChild(s);
    }
    s.addEventListener("load", done, { once: true });
    s.addEventListener("error", done, { once: true });   // hors ligne : on garde la langue de secours
  }

  function t(key, vars, forLang) {
    var code = LANGS[forLang] ? forLang : lang;
    var entry = D[key];
    var s;
    if (code === "fr" || code === "en") {
      s = entry ? entry[code === "en" ? 1 : 0] : undefined;
    } else {
      s = PACKS[code] && PACKS[code][key];
      if (s == null && entry) s = entry[LANGS[code].fb === "fr" ? 0 : 1];
    }
    if (s == null) {
      if (window.console) console.warn("Traduction manquante :", key);
      s = key;
    }
    if (vars) s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; });
    return s;
  }

  function apply(root) {
    root = root || document;
    root.querySelectorAll("[data-i18n]").forEach(function (el) { el.textContent = t(el.getAttribute("data-i18n")); });
    root.querySelectorAll("[data-i18n-html]").forEach(function (el) { el.innerHTML = t(el.getAttribute("data-i18n-html")); });
    root.querySelectorAll("[data-i18n-attr]").forEach(function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var p = pair.split(":");
        if (p.length === 2) el.setAttribute(p[0].trim(), t(p[1].trim()));
      });
    });
  }

  function refresh() {
    document.documentElement.lang = LANGS[lang].html;
    apply();
    renderPrefs();
    window.dispatchEvent(new Event("ye:lang"));   // les pages redessinent leurs textes
  }

  function setLang(next) {
    if (!LANGS[next]) return;
    lang = next;
    try { localStorage.setItem("ye-lang", lang); } catch (e) {}
    loadPack(lang, refresh);
  }

  // ---------- Thème ----------
  function currentTheme() {
    var forced = document.documentElement.getAttribute("data-theme");
    if (forced === "dark" || forced === "light") return forced;
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function setTheme(next) {
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("ye-theme", next); } catch (e) {}
    renderPrefs();
  }

  // ---------- Contrôles : choix de la langue + interrupteur soleil/lune ----------
  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>';

  function renderPrefs() {
    var dark = currentTheme() === "dark";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#0D1430" : "#FFFFFF");

    document.querySelectorAll("[data-prefs]").forEach(function (box) {
      box.classList.add("prefs");
      box.textContent = "";

      // Langue : une pastille « globe + FR ». Une vraie liste <select> transparente
      // est posée dessus : le téléphone ouvre son propre sélecteur (accessible, simple).
      var group = document.createElement("label");
      group.className = "pref-lang";
      group.title = t("prefs.langGroup");
      group.innerHTML = GLOBE;
      var code = document.createElement("span");
      code.className = "pref-code";
      code.textContent = lang.toUpperCase();
      var sel = document.createElement("select");
      sel.setAttribute("aria-label", t("prefs.langGroup"));
      CODES.forEach(function (c) {
        var o = document.createElement("option");
        o.value = c;
        o.lang = LANGS[c].html;
        o.textContent = LANGS[c].name;
        if (c === lang) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener("change", function () { setLang(sel.value); });
      group.append(code, sel);

      var sep = document.createElement("span");
      sep.className = "pref-sep";
      sep.setAttribute("aria-hidden", "true");

      // Thème : un interrupteur (switch) avec soleil à gauche, lune à droite
      var sw = document.createElement("button");
      sw.type = "button";
      sw.className = "pref-theme";
      sw.setAttribute("role", "switch");
      sw.setAttribute("aria-checked", String(dark));
      sw.setAttribute("aria-label", t("prefs.darkMode"));
      sw.title = t("prefs.darkMode");
      sw.innerHTML = '<span class="track">' + SUN + MOON + '<span class="knob">' + (dark ? MOON : SUN) + "</span></span>";
      sw.addEventListener("click", function () { setTheme(currentTheme() === "dark" ? "light" : "dark"); });

      box.append(group, sep, sw);
    });
  }

  // Si l'appareil change de thème et qu'aucun choix n'a été fait, on met à jour l'icône
  if (window.matchMedia) {
    var mq = matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", renderPrefs);
  }

  window.YE = {
    t: t,
    lang: function () { return lang; },
    locale: function () { return LANGS[lang].locale; },
    langs: function () { return CODES.slice(); },
    langName: function (c) { return LANGS[c] ? LANGS[c].name : c; },
    setLang: setLang,
    apply: apply,
    keys: function () { return Object.keys(D); },
    // Une langue est-elle prête (fr/en toujours, les autres une fois leur fichier chargé) ?
    hasLang: function (c) { return c === "fr" || c === "en" || !!PACKS[c]; },
    // Charge le fichier d'une langue sans changer la langue du site (ex. réponse de l'admin en créole)
    loadLang: function (c) { return new Promise(function (ok) { if (!LANGS[c]) { ok(); return; } loadPack(c, ok); }); }
  };

  apply();
  renderPrefs();
  if (lang !== "fr" && lang !== "en" && !PACKS[lang]) loadPack(lang, refresh);
})();
