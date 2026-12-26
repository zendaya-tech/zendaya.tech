// Tous les textes de la page Kora. Chaque phrase s'écrit t("français", "anglais").
// Pour annoncer une nouveauté : passer son `ready` à true dans `extras`, tout en
// bas, ou y ajouter une ligne. Une ligne à false n'est pas publiée.

type Translate = (fr: string, en: string) => string;

interface Extra { ready: boolean; title: string; text: string }

export const koraContent = (t: Translate) => ({
  meta: {
    title: t("Kora Browser | Le seul logiciel dont vous avez besoin", "Kora Browser | The only software you need"),
    description: t(
      "Kora est un navigateur pour Windows avec un assistant IA qui agit dans vos pages, des Espaces, des outils et des addons qui changent le navigateur lui-même.",
      "Kora is a Windows browser with an AI assistant that works inside your pages, Spaces, built-in tools and addons that change the browser itself.",
    ),
  },

  hero: {
    slogan: t("Le seul logiciel dont vous avez besoin.", "The only software you need."),
    download: t("Télécharger pour Windows", "Download for Windows"),
    systems: t("Windows 11 et Windows 10 (version 1809 ou plus récente), en 64 bits.", "Windows 11 and Windows 10 (version 1809 or later), 64-bit."),
    scene: t(
      "La fenêtre de Kora : une barre latérale avec des onglets épinglés, un groupe et des Espaces, et une page de Wikipédia dans un cadre arrondi. Puis deux pages côte à côte, et l’application Dépenses.",
      "The Kora window: a sidebar with pinned tabs, a group and Spaces, and a Wikipedia page inside a rounded frame. Then two pages side by side, and the Expenses app.",
    ),
  },

  film: {
    title: t("Kora en une minute.", "Kora in one minute."),
    play: t("Regarder le film", "Watch the film"),
    label: t("Le film de présentation de Kora, une minute, avec le son.", "The Kora film, one minute, with sound, in French with English subtitles."),
  },

  manifesto: t(
    "On ouvre un navigateur pour lire une page. Puis un logiciel pour la résumer, un autre pour la filmer, un autre pour noter ses dépenses. Kora fait tout cela dans la même fenêtre.",
    "You open a browser to read a page. Then one app to summarise it, another to record it, another to track what you spend. Kora does all of it in the same window.",
  ),

  assistant: {
    title: t("Demandez. Regardez-le faire.", "Ask. Then watch it work."),
    text: t(
      "L’assistant de Kora se sert du navigateur comme vous, avec un curseur violet que vous suivez des yeux.",
      "Kora’s assistant uses the browser the way you do, with a violet cursor you can follow.",
    ),
    scene: t(
      "L’assistant remplit un formulaire d’inscription dans la page, puis attend un accord avant de l’envoyer.",
      "The assistant fills in a sign-up form on the page, then waits for approval before sending it.",
    ),
    steps: [
      {
        title: t("Il ouvre la bonne page", "It opens the right page"),
        text: t("Vous écrivez ce que vous voulez. Il cherche, lit vos onglets et ouvre ce qu’il faut.", "Write what you want. It searches, reads your tabs and opens what it needs."),
      },
      {
        title: t("Il clique et il remplit", "It clicks and fills in"),
        text: t("Son curseur se déplace dans la page, champ après champ. Il ne touche jamais aux mots de passe.", "Its cursor moves through the page, field by field. It never touches passwords."),
      },
      {
        title: t("Il attend votre accord", "It waits for your approval"),
        text: t("Avant d’agir dans une page, il demande. Vous autorisez ou vous refusez.", "Before acting on a page, it asks. You allow it or you refuse."),
      },
    ],
    note: t(
      "Il fonctionne avec Claude ou DeepSeek, avec votre propre clé.",
      "It runs on Claude or DeepSeek, with your own key.",
    ),
  },

  pilot: {
    title: t("Votre autre IA peut prendre le volant.", "Your other AI can take the wheel."),
    text: t(
      "Un agent comme Claude Code se branche à Kora par MCP et travaille dans vos onglets. Un liseré orange entoure celui qu’il utilise.",
      "An agent such as Claude Code connects to Kora through MCP and works in your tabs. An orange outline marks the one it is using.",
    ),
    note: t(
      "Coupé par défaut, à activer dans les paramètres. C’est alors le logiciel de cette IA qui demande votre accord.",
      "Off by default, enabled in settings. That AI’s own software is then the one asking for your approval.",
    ),
    scene: t(
      "À gauche, un agent dans un terminal. À droite, l’onglet de Kora qu’il consulte, entouré d’orange.",
      "On the left, an agent in a terminal. On the right, the Kora tab it is using, outlined in orange.",
    ),
  },

  spaces: {
    title: t("Une couleur pour chaque vie.", "A colour for each side of life."),
    text: t("Un Espace a ses onglets, ses groupes et sa couleur. Changez-en, tout change avec lui.", "A Space has its own tabs, groups and colour. Switch, and everything switches with it."),
    names: [t("Travail", "Work"), t("Maison", "Home"), t("Études", "Studies"), t("Voyage", "Travel")],
    choose: t("Choisir un Espace", "Choose a Space"),
    scene: t("La fenêtre de Kora dans l’Espace choisi, avec ses onglets et sa couleur.", "The Kora window in the chosen Space, with its own tabs and colour."),
    credit: t("Captures de Kora. Les pages affichées viennent de Wikipédia, sous licence CC BY-SA.", "Screenshots of Kora. The pages shown come from Wikipedia, under the CC BY-SA licence."),
    details: [
      { title: t("Épinglés", "Pinned"), text: t("Les onglets épinglés restent en haut, dans tous les Espaces.", "Pinned tabs stay at the top, in every Space.") },
      { title: t("Groupes", "Groups"), text: t("Glissez un onglet sur un autre pour les réunir.", "Drag one tab onto another to bring them together.") },
      { title: t("En veille", "Asleep"), text: t("Un onglet inactif libère sa mémoire et revient au clic.", "An idle tab frees its memory and comes back when you click it.") },
    ],
  },

  palette: {
    title: t("Tapez ce que vous voulez faire.", "Type what you want to do."),
    text: t("Ctrl + T ouvre la barre de commande : une adresse, une recherche, une action de Kora ou une question à l’IA.", "Ctrl + T opens the command bar: an address, a search, a Kora action or a question for the AI."),
    scene: t("La barre de commande de Kora propose des actions pendant la frappe.", "Kora’s command bar suggests actions as you type."),
  },

  tools: {
    title: t("Ce que vous installiez à côté est déjà dedans.", "The extras you used to install are already inside."),
    little: {
      title: "Little Kora",
      text: t("Ctrl + Alt + N ouvre une petite fenêtre pour une seule page. Ctrl + O la passe dans Kora sans la recharger.", "Ctrl + Alt + N opens a small window for a single page. Ctrl + O moves it into Kora without reloading."),
    },
    player: {
      title: t("La vidéo vous suit", "Your video follows you"),
      text: t("Quittez son onglet, elle continue dans une petite fenêtre.", "Leave its tab and it keeps playing in a small window."),
    },
    capture: {
      title: t("Capturer, filmer", "Capture, record"),
      text: t("La partie visible, la page entière, un PDF ou un film de la page avec son audio.", "The visible part, the whole page, a PDF or a recording of the page with its audio."),
    },
    downloads: {
      title: t("Un téléchargement coupé reprend", "Interrupted downloads resume"),
      text: t("La connexion tombe, ou vous fermez Kora : si le site le permet, le fichier repart d’où il en était.", "The connection drops, or you close Kora: if the site allows it, the file picks up where it stopped."),
    },
    data: {
      title: t("Sachez où partent vos données mobiles", "See where your data allowance goes"),
      text: t("Kora compte ce que vous utilisez, mois par mois et site par site. Indiquez votre forfait pour le suivre.", "Kora counts what you use, month by month and site by site. Enter your plan to keep track of it."),
      sample: t("Données d’exemple", "Sample data"),
    },
  },

  addons: {
    title: t("Changez Kora lui-même.", "Change Kora itself."),
    text: t(
      "Un addon est un peu de JavaScript qui modifie le navigateur ou lui ajoute une application. Appuyez sur une ligne pour l’essayer.",
      "An addon is a little JavaScript that modifies the browser or gives it a new app. Press a line to try it.",
    ),
    scene: t("La fenêtre de Kora, modifiée par chaque ligne de code.", "The Kora window, changed by each line of code."),
    note: t(
      "Vous voyez les droits demandés avant de lancer un addon. Vous pouvez aussi demander à l’assistant de l’écrire.",
      "You see what an addon asks for before it runs. You can also ask the assistant to write one.",
    ),
    lines: [t("Colorer la barre latérale", "Colour the sidebar"), t("Arrondir et border le cadre", "Round and outline the frame"), t("Ajouter une application de dépenses", "Add an expenses app")],
  },

  arrive: {
    title: t("Venez avec vos habitudes.", "Bring your habits with you."),
    browsers: ["Firefox", "Chrome", "Edge", "Brave", "Vivaldi", "Opera"],
    text: t(
      "Kora reprend vos favoris et votre historique à la première ouverture. Depuis Firefox, vos connexions aux sites suivent aussi.",
      "Kora brings in your bookmarks and history the first time you open it. From Firefox, your site sign-ins come along too.",
    ),
    extensions: t("Vos extensions Chrome s’installent depuis le Chrome Web Store.", "Your Chrome extensions install from the Chrome Web Store."),
  },

  privacy: {
    title: t("Ce qui est à vous reste sur votre PC.", "What is yours stays on your PC."),
    pc: t("Votre PC", "Your PC"),
    stays: [
      t("Historique et favoris", "History and bookmarks"),
      t("Conversations avec l’assistant", "Assistant conversations"),
      t("Onglets, groupes et Espaces", "Tabs, groups and Spaces"),
      t("Clé d’IA, gardée par Windows", "AI key, stored by Windows"),
      t("Consommation par site", "Data use per site"),
      t("Captures et films", "Captures and recordings"),
    ],
    leaves: t("Ce qui sort", "What goes out"),
    out: [
      t("Ce que vous envoyez aux sites que vous visitez", "What you send to the sites you visit"),
      t("Ce que vous confiez à l’IA que vous avez choisie", "What you share with the AI you chose"),
    ],
    under: t(
      "Kora est écrit en Rust et son interface est dessinée par la carte graphique. Chromium affiche les pages, dans son bac à sable.",
      "Kora is written in Rust and its interface is drawn by the graphics card. Chromium renders the pages, inside its sandbox.",
    ),
  },

  motion: {
    pause: t("Mettre les animations en pause", "Pause animations"),
    play: t("Reprendre les animations", "Resume animations"),
  },

  extrasTitle: t("Et aussi", "Also in Kora"),
  extras: ([
    { ready: true, title: t("Retrouver ses onglets", "Your tabs come back"), text: t("Onglets, groupes et Espaces reviennent à l’ouverture.", "Tabs, groups and Spaces return when you open Kora.") },
    { ready: true, title: t("Aperçu au survol", "Preview on hover"), text: t("Passez sur un onglet pour voir sa page.", "Hover over a tab to see its page.") },
    { ready: true, title: t("Projets pour l’assistant", "Assistant projects"), text: t("Des consignes, des dossiers et des outils propres à chaque projet.", "Instructions, folders and tools for each project.") },
    { ready: true, title: t("Favoris et historique", "Bookmarks and history"), text: t("Réunis au même endroit, avec Ctrl + H.", "In one place, with Ctrl + H.") },

    { ready: true, title: t("Bloqueur de publicités", "Ad blocker"), text: t("Intégré, sans extension à installer.", "Built in, with no extension to install.") },
    { ready: true, title: t("Navigation privée", "Private browsing"), text: t("Rien n’est retenu une fois l’onglet fermé.", "Nothing is kept once the tab is closed.") },
    { ready: true, title: t("Mode lecture", "Reader mode"), text: t("Le texte de la page, sans le reste.", "The text of the page, without the rest.") },
    { ready: true, title: t("Traduction de page", "Page translation"), text: t("Lisez une page dans votre langue.", "Read a page in your language.") },
    { ready: true, title: t("Vue partagée", "Split view"), text: t("Glissez un onglet sur la page : à côté, au-dessus ou en dessous. Jusqu’à six pages.", "Drag a tab onto the page: beside, above or below. Up to six pages.") },
    { ready: true, title: t("Mots de passe", "Passwords"), text: t("Enregistrés et remplis par Kora.", "Saved and filled in by Kora.") },
    { ready: true, title: t("Tâches planifiées", "Scheduled tasks"), text: t("L’assistant travaille à l’heure choisie.", "The assistant works at the time you choose.") },
    { ready: true, title: t("Mises à jour automatiques", "Automatic updates"), text: t("Kora se met à jour sans réinstallation.", "Kora updates without reinstalling.") },
  ] satisfies Extra[] as Extra[]).filter((extra) => extra.ready),
});
