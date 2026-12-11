// Textes de l'annonce « nouvelle adresse » (décembre 2026), dans les 10 langues du site.
// Deux versions :
//   · « equipe »    : intercesseurs et candidats (ils ont un compte)
//   · « demandeur » : personnes qui ont une demande en cours et ont laissé un courriel
// Règles : avis de service seulement (aucune demande de don, aucune publicité),
// aucun contenu de demande, et toujours les mêmes adresses officielles.

export const ANNONCE_ID = "nouveau-domaine-2026-12";
export const LANGUES = ["fr", "en", "es", "pt", "sw", "ht", "de", "ru", "zh", "ko"] as const;
export type Langue = typeof LANGUES[number];
export type Audience = "equipe" | "demandeur";

type Texte = { sujet: string; equipe: string; demandeur: string };

const SITE = "https://yachadezer.com";

const TEXTES: Record<Langue, Texte> = {
  fr: {
    sujet: "Yachad Ezer a une nouvelle adresse : yachadezer.com",
    equipe: `Bonjour,

Yachad Ezer a maintenant son propre nom de domaine : ${SITE}

Ce qui change pour vous :
- Connectez-vous désormais sur ${SITE}/connexion (même adresse courriel, même mot de passe).
- Si vous avez installé l'application sur votre téléphone, supprimez l'ancienne icône et installez-la de nouveau depuis yachadezer.com.
- L'ancienne adresse (ezernx.github.io/yachad-ezer) vous redirige automatiquement.

Nos courriels viennent uniquement de equipe@yachadezer.com. Pour nous écrire : contact@yachadezer.com.
Nous ne vous demanderons jamais votre mot de passe ni d'argent par courriel. En cas de doute sur un message, ne cliquez sur rien et écrivez-nous.

Merci de porter les autres dans la prière.
L'équipe Yachad Ezer`,
    demandeur: `Bonjour,

Vous nous avez confié une demande de prière et laissé cette adresse pour recevoir une réponse. Nous voulons vous prévenir d'un changement : Yachad Ezer a maintenant sa propre adresse, ${SITE}

- Votre lien de suivi privé continue de fonctionner : il vous mène automatiquement à la nouvelle adresse.
- Nos réponses vous arriveront de equipe@yachadezer.com. Pour nous écrire : contact@yachadezer.com.
- Nous ne vous demanderons jamais votre mot de passe ni d'argent par courriel.

C'est un simple avis : vous n'avez rien à faire.

Avec toute notre amitié dans la prière,
L'équipe Yachad Ezer`,
  },
  en: {
    sujet: "Yachad Ezer has a new address: yachadezer.com",
    equipe: `Hello,

Yachad Ezer now has its own domain name: ${SITE}

What changes for you:
- From now on, sign in at ${SITE}/connexion (same email address, same password).
- If you installed the app on your phone, remove the old icon and install it again from yachadezer.com.
- The old address (ezernx.github.io/yachad-ezer) redirects you automatically.

Our emails come only from equipe@yachadezer.com. To write to us: contact@yachadezer.com.
We will never ask for your password or for money by email. If a message looks suspicious, do not click anything and write to us.

Thank you for carrying others in prayer.
The Yachad Ezer team`,
    demandeur: `Hello,

You shared a prayer request with us and left this address to receive a reply. We want to let you know about a change: Yachad Ezer now has its own address, ${SITE}

- Your private follow-up link still works: it takes you to the new address automatically.
- Our replies will come from equipe@yachadezer.com. To write to us: contact@yachadezer.com.
- We will never ask for your password or for money by email.

This is just a notice: you do not need to do anything.

With warm regards in prayer,
The Yachad Ezer team`,
  },
  es: {
    sujet: "Yachad Ezer tiene una nueva dirección: yachadezer.com",
    equipe: `Hola:

Yachad Ezer ahora tiene su propio nombre de dominio: ${SITE}

Lo que cambia para ti:
- A partir de ahora, inicia sesión en ${SITE}/connexion (mismo correo, misma contraseña).
- Si instalaste la aplicación en tu teléfono, borra el icono antiguo e instálala de nuevo desde yachadezer.com.
- La dirección antigua (ezernx.github.io/yachad-ezer) te redirige automáticamente.

Nuestros correos llegan solo desde equipe@yachadezer.com. Para escribirnos: contact@yachadezer.com.
Nunca te pediremos tu contraseña ni dinero por correo. Si un mensaje te parece sospechoso, no hagas clic en nada y escríbenos.

Gracias por llevar a otros en oración.
El equipo de Yachad Ezer`,
    demandeur: `Hola:

Nos confiaste una petición de oración y dejaste esta dirección para recibir una respuesta. Queremos avisarte de un cambio: Yachad Ezer ahora tiene su propia dirección, ${SITE}

- Tu enlace de seguimiento privado sigue funcionando: te lleva automáticamente a la nueva dirección.
- Nuestras respuestas te llegarán desde equipe@yachadezer.com. Para escribirnos: contact@yachadezer.com.
- Nunca te pediremos tu contraseña ni dinero por correo.

Es solo un aviso: no tienes que hacer nada.

Con cariño en oración,
El equipo de Yachad Ezer`,
  },
  pt: {
    sujet: "O Yachad Ezer tem um novo endereço: yachadezer.com",
    equipe: `Olá,

O Yachad Ezer agora tem seu próprio domínio: ${SITE}

O que muda para você:
- A partir de agora, entre em ${SITE}/connexion (mesmo e-mail, mesma senha).
- Se você instalou o aplicativo no celular, apague o ícone antigo e instale de novo a partir de yachadezer.com.
- O endereço antigo (ezernx.github.io/yachad-ezer) leva você automaticamente ao novo.

Nossos e-mails vêm apenas de equipe@yachadezer.com. Para nos escrever: contact@yachadezer.com.
Nunca pediremos sua senha nem dinheiro por e-mail. Se uma mensagem parecer suspeita, não clique em nada e escreva para nós.

Obrigado por carregar os outros em oração.
A equipe Yachad Ezer`,
    demandeur: `Olá,

Você nos confiou um pedido de oração e deixou este endereço para receber uma resposta. Queremos avisar sobre uma mudança: o Yachad Ezer agora tem seu próprio endereço, ${SITE}

- Seu link de acompanhamento privado continua funcionando: ele leva você automaticamente ao novo endereço.
- Nossas respostas chegarão de equipe@yachadezer.com. Para nos escrever: contact@yachadezer.com.
- Nunca pediremos sua senha nem dinheiro por e-mail.

É apenas um aviso: você não precisa fazer nada.

Com carinho em oração,
A equipe Yachad Ezer`,
  },
  sw: {
    sujet: "Yachad Ezer ina anwani mpya: yachadezer.com",
    equipe: `Habari,

Yachad Ezer sasa ina jina lake la tovuti: ${SITE}

Kinachobadilika kwako:
- Kuanzia sasa, ingia kupitia ${SITE}/connexion (barua pepe ile ile, nenosiri lile lile).
- Ikiwa ulisakinisha programu kwenye simu yako, futa ikoni ya zamani na uisakinishe tena kutoka yachadezer.com.
- Anwani ya zamani (ezernx.github.io/yachad-ezer) inakupeleka kwenye mpya moja kwa moja.

Barua pepe zetu zinatoka tu kwa equipe@yachadezer.com. Kutuandikia: contact@yachadezer.com.
Hatutawahi kukuomba nenosiri lako wala pesa kwa barua pepe. Ukitilia shaka ujumbe, usibofye chochote na utuandikie.

Asante kwa kuwabeba wengine katika maombi.
Timu ya Yachad Ezer`,
    demandeur: `Habari,

Ulituletea ombi la maombi na ukaacha anwani hii ili kupokea jibu. Tunataka kukujulisha mabadiliko: Yachad Ezer sasa ina anwani yake, ${SITE}

- Kiungo chako binafsi cha kufuatilia bado kinafanya kazi: kinakupeleka kwenye anwani mpya moja kwa moja.
- Majibu yetu yatakufikia kutoka equipe@yachadezer.com. Kutuandikia: contact@yachadezer.com.
- Hatutawahi kukuomba nenosiri lako wala pesa kwa barua pepe.

Hii ni taarifa tu: huhitaji kufanya chochote.

Kwa upendo katika maombi,
Timu ya Yachad Ezer`,
  },
  ht: {
    sujet: "Yachad Ezer gen yon nouvo adrès: yachadezer.com",
    equipe: `Bonjou,

Yachad Ezer gen pwòp non domèn li kounye a: ${SITE}

Sa ki chanje pou ou:
- Depi kounye a, konekte sou ${SITE}/connexion (menm adrès imel, menm modpas).
- Si ou te enstale aplikasyon an sou telefòn ou, efase ansyen ikòn nan epi enstale l ankò depi yachadezer.com.
- Ansyen adrès la (ezernx.github.io/yachad-ezer) ap mennen w otomatikman sou nouvo a.

Imel nou yo soti sèlman nan equipe@yachadezer.com. Pou ekri nou: contact@yachadezer.com.
Nou p ap janm mande w modpas ou ni lajan pa imel. Si yon mesaj sanble sispèk, pa klike sou anyen epi ekri nou.

Mèsi paske w ap pote lòt moun nan lapriyè.
Ekip Yachad Ezer`,
    demandeur: `Bonjou,

Ou te konfye nou yon demann lapriyè epi ou te kite adrès sa a pou resevwa yon repons. Nou vle avèti w gen yon chanjman: Yachad Ezer gen pwòp adrès li kounye a, ${SITE}

- Lyen swivi prive ou a toujou mache: li mennen w otomatikman sou nouvo adrès la.
- Repons nou yo ap rive soti nan equipe@yachadezer.com. Pou ekri nou: contact@yachadezer.com.
- Nou p ap janm mande w modpas ou ni lajan pa imel.

Se yon senp avi: ou pa bezwen fè anyen.

Avèk tout amitye nou nan lapriyè,
Ekip Yachad Ezer`,
  },
  de: {
    sujet: "Yachad Ezer hat eine neue Adresse: yachadezer.com",
    equipe: `Hallo,

Yachad Ezer hat jetzt einen eigenen Domainnamen: ${SITE}

Was sich für Sie ändert:
- Melden Sie sich ab sofort unter ${SITE}/connexion an (gleiche E-Mail-Adresse, gleiches Passwort).
- Wenn Sie die App auf Ihrem Handy installiert haben, löschen Sie das alte Symbol und installieren Sie sie neu über yachadezer.com.
- Die alte Adresse (ezernx.github.io/yachad-ezer) leitet Sie automatisch weiter.

Unsere E-Mails kommen nur von equipe@yachadezer.com. So erreichen Sie uns: contact@yachadezer.com.
Wir werden Sie niemals per E-Mail nach Ihrem Passwort oder nach Geld fragen. Wenn Ihnen eine Nachricht verdächtig vorkommt, klicken Sie auf nichts und schreiben Sie uns.

Danke, dass Sie andere im Gebet tragen.
Das Team von Yachad Ezer`,
    demandeur: `Hallo,

Sie haben uns ein Gebetsanliegen anvertraut und diese Adresse für eine Antwort hinterlassen. Wir möchten Sie über eine Änderung informieren: Yachad Ezer hat jetzt eine eigene Adresse, ${SITE}

- Ihr privater Link zur Verfolgung funktioniert weiterhin: Er führt Sie automatisch zur neuen Adresse.
- Unsere Antworten kommen von equipe@yachadezer.com. So erreichen Sie uns: contact@yachadezer.com.
- Wir werden Sie niemals per E-Mail nach Ihrem Passwort oder nach Geld fragen.

Dies ist nur ein Hinweis: Sie müssen nichts tun.

Herzlich im Gebet verbunden,
Das Team von Yachad Ezer`,
  },
  ru: {
    sujet: "У Yachad Ezer новый адрес: yachadezer.com",
    equipe: `Здравствуйте!

Теперь у Yachad Ezer есть собственное доменное имя: ${SITE}

Что меняется для вас:
- Теперь входите на сайт по адресу ${SITE}/connexion (тот же адрес электронной почты, тот же пароль).
- Если вы установили приложение на телефон, удалите старый значок и установите его заново с yachadezer.com.
- Старый адрес (ezernx.github.io/yachad-ezer) автоматически перенаправляет на новый.

Наши письма приходят только с адреса equipe@yachadezer.com. Написать нам: contact@yachadezer.com.
Мы никогда не попросим по почте ваш пароль или деньги. Если письмо кажется подозрительным, ничего не нажимайте и напишите нам.

Спасибо, что несёте других в молитве.
Команда Yachad Ezer`,
    demandeur: `Здравствуйте!

Вы доверили нам молитвенную просьбу и оставили этот адрес, чтобы получить ответ. Сообщаем об изменении: теперь у Yachad Ezer есть собственный адрес — ${SITE}

- Ваша личная ссылка для отслеживания по-прежнему работает: она автоматически ведёт на новый адрес.
- Наши ответы будут приходить с адреса equipe@yachadezer.com. Написать нам: contact@yachadezer.com.
- Мы никогда не попросим по почте ваш пароль или деньги.

Это просто уведомление: вам ничего не нужно делать.

С любовью в молитве,
Команда Yachad Ezer`,
  },
  zh: {
    sujet: "Yachad Ezer 启用新网址：yachadezer.com",
    equipe: `您好，

Yachad Ezer 现在有了自己的域名：${SITE}

对您的影响：
- 今后请在 ${SITE}/connexion 登录（电子邮箱和密码不变）。
- 如果您在手机上安装了应用，请删除旧图标，并从 yachadezer.com 重新安装。
- 旧网址（ezernx.github.io/yachad-ezer）会自动跳转到新网址。

我们的邮件只会来自 equipe@yachadezer.com。联系我们：contact@yachadezer.com。
我们绝不会通过邮件索要您的密码或金钱。如果某封邮件看起来可疑，请不要点击任何内容，并写信告诉我们。

感谢您在祷告中托住他人。
Yachad Ezer 团队`,
    demandeur: `您好，

您曾向我们提交代祷请求，并留下这个邮箱以便接收回复。我们想告诉您一个变化：Yachad Ezer 现在有了自己的网址 ${SITE}

- 您的私人跟进链接仍然有效：它会自动带您到新网址。
- 我们的回复将来自 equipe@yachadezer.com。联系我们：contact@yachadezer.com。
- 我们绝不会通过邮件索要您的密码或金钱。

这只是一则通知：您无需做任何事。

在祷告中与您同在，
Yachad Ezer 团队`,
  },
  ko: {
    sujet: "Yachad Ezer의 새 주소: yachadezer.com",
    equipe: `안녕하세요,

이제 Yachad Ezer는 자체 도메인을 갖게 되었습니다: ${SITE}

달라지는 점:
- 앞으로는 ${SITE}/connexion 에서 로그인해 주세요 (이메일 주소와 비밀번호는 그대로입니다).
- 휴대폰에 앱을 설치하셨다면 기존 아이콘을 삭제하고 yachadezer.com 에서 다시 설치해 주세요.
- 이전 주소(ezernx.github.io/yachad-ezer)는 새 주소로 자동 연결됩니다.

저희 이메일은 equipe@yachadezer.com 에서만 발송됩니다. 문의: contact@yachadezer.com
저희는 이메일로 비밀번호나 돈을 절대 요구하지 않습니다. 의심스러운 메시지를 받으시면 아무것도 누르지 마시고 저희에게 알려 주세요.

다른 이들을 기도로 품어 주셔서 감사합니다.
Yachad Ezer 팀`,
    demandeur: `안녕하세요,

기도 제목을 맡겨 주시고 답장을 받으실 이메일 주소를 남겨 주셨지요. 한 가지 변경 사항을 알려 드립니다: 이제 Yachad Ezer는 자체 주소를 갖게 되었습니다. ${SITE}

- 개인 확인 링크는 그대로 작동하며, 새 주소로 자동 연결됩니다.
- 저희 답장은 equipe@yachadezer.com 에서 발송됩니다. 문의: contact@yachadezer.com
- 저희는 이메일로 비밀번호나 돈을 절대 요구하지 않습니다.

단순한 안내이니 따로 하실 일은 없습니다.

기도로 함께하며,
Yachad Ezer 팀`,
  },
};

/** Première langue du site trouvée dans la liste (sinon le français). */
export function langueSite(langs: readonly (string | null | undefined)[] | null | undefined): Langue {
  for (const l of langs ?? []) {
    if (l && (LANGUES as readonly string[]).includes(l)) return l as Langue;
  }
  return "fr";
}

export function texte(lang: Langue, audience: Audience): { sujet: string; corps: string } {
  const x = TEXTES[lang] ?? TEXTES.fr;
  return { sujet: x.sujet, corps: audience === "equipe" ? x.equipe : x.demandeur };
}
