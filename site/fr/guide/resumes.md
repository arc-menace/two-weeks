---
title: CV et lettres de motivation
description: Créez un CV ou une lettre de motivation pour une candidature, rédigez-le en markdown, prévisualisez et vérifiez le PDF, exportez-le et gardez vos documents bien rangés.
---

# CV et lettres de motivation {#resumes-and-cover-letters}

La page Documents est l’endroit où vous rédigez vos CV et lettres de motivation, les voyez en PDF et en gardez
un ensemble pour chaque candidature. Vous écrivez en markdown, et l’application en fait un PDF à mesure que vous
écrivez. Cette page suit un document de sa création à son envoi.

Quatre autres pages vont plus loin :

- [Markdown, styles et modèles de CV](/fr/guide/resume-markdown) : comment un document est écrit, comment changer
  son style et comment fonctionnent les modèles.
- [Styles de CV personnalisés](/fr/guide/resume-styling) : modifier le fichier de style ou écrire le vôtre, pour
  les mises en page que le formulaire Style ne permet pas.
- [Historique des versions et copies envoyées](/fr/guide/resume-history) : les anciennes versions, les documents
  supprimés et ce que vous avez envoyé.
- [Chat IA de la page Documents](/fr/guide/resume-ai) : demander à une IA de modifier un document ou de rédiger une
  réponse.

## Créer un CV ou une lettre de motivation {#create-a-resume-or-cover-letter}

<!-- covers RES-28, RES-29, RES-30, RES-48, RES-49, RES-66 -->

Un document part en général d’une candidature, pour que le CV envoyé pour un poste soit conservé avec ce poste.

1. Dans l’onglet « Documents », trouvez la candidature sous « Candidatures ».
2. Cliquez sur son bouton « Ajouter » (+), ou faites un clic droit dessus, et choisissez « Nouveau CV » ou
   « Nouvelle lettre de motivation ».
3. Choisissez le modèle de départ. Pour partir plutôt d’un document créé pour une autre candidature,
   choisissez-le sous « Ou copier le CV d’une autre candidature » (ou « la lettre de motivation »).
4. Cliquez sur « Créer ».

Le nouveau document s’ouvre dans un onglet, déjà associé à la candidature. C’est une copie : le modifier ne
change donc jamais le modèle ni aucun autre document. Une nouvelle lettre de motivation contient déjà
l’entreprise et l’intitulé du poste de la candidature, ainsi que la date du jour.

La première fois que vous ouvrez la page avec un dossier de CV vide, l’application écrit des modèles de base
pour un CV et une lettre de motivation, avec votre nom et vos coordonnées tirés de votre profil dans le [Journal
de carrière](/fr/guide/journal).

Pour créer un document qui n’est rattaché à aucune candidature, cliquez sur le + d’« Autres documents » et
choisissez « Nouveau à partir d’un modèle… ». Si vous avez déjà un fichier, comme un PDF créé ailleurs, vous
pouvez plutôt le joindre à la candidature. Consultez [Où va un nouveau document](#where-a-new-document-goes).

## Rédiger et enregistrer {#write-and-save}

<!-- covers RES-9, RES-10, RES-12, RES-13, RES-36, RES-38, RES-40, RES-42, RES-44 -->

Un document s’ouvre sous forme de texte markdown. [Markdown, styles et modèles de CV](/fr/guide/resume-markdown)
explique quoi écrire. L’en-tête de l’onglet propose trois choses qui évitent de la saisie :

- Les boutons de mise en forme mettent le texte sélectionné en gras, en italique, en lien, etc.
- Le menu « Insérer » ajoute des éléments tout prêts avec des emplacements à remplir : une section, une entrée
  de poste ou de projet, une ligne de compétences et un saut de page pour un CV, une formule d’appel et une
  formule de politesse pour une lettre de motivation.
- « Remplir depuis le journal », en dernier dans le menu « Insérer », remplit votre nom, e-mail, téléphone,
  localisation et liens à partir de votre profil dans le journal.

Si le document est associé à une candidature, cliquez sur le bouton mallette (« Description du poste ») pour
ouvrir la description de ce poste à côté, et rédiger en fonction de l’annonce.

Les mots mal orthographiés sont soulignés en rouge. Placez le curseur sur l’un d’eux et ouvrez sa correction
rapide (l’ampoule, ou Ctrl+. et Cmd+. sur macOS) pour choisir un remplacement ou ajouter le mot au dictionnaire.

Appuyez sur Ctrl+S (Cmd+S sur macOS) pour enregistrer. Les modifications ne sont pas enregistrées tant que vous
ne le faites pas, et un point sur l’onglet signale les modifications non enregistrées. Fermer la fenêtre ne peut
pas enregistrer pour vous : enregistrez donc d’abord.

## Prévisualiser le PDF {#preview-the-pdf}

<!-- covers RES-14, RES-21, RES-24, RES-32 -->

Cliquez sur le bouton flèche dans l’en-tête d’un onglet markdown (« Ouvrir le PDF dans un nouvel onglet ») pour
ouvrir le PDF du document à côté. Le PDF se met à jour après chaque modification, même non enregistrée : vous
voyez ainsi une ligne passer à la suivante ou une page se remplir à mesure que vous écrivez.

![Clip : une puce est saisie dans le markdown d’un CV, et le PDF à côté se met à jour.](clip:edit-resume)

Gardez un œil sur le bouton des vérifications dans l’en-tête de l’aperçu. Il prend la couleur d’avertissement
quand le document dépasse votre limite de pages, qui est de 1 page sauf si vous la changez, ou quand une autre
vérification émet un avertissement.

Si la génération en cours de frappe vous gêne, cliquez sur le bouton « Options de génération » (les trois
points) dans l’en-tête de l’aperçu et désactivez « Génération auto ». L’aperçu indique alors « Pas à jour »
jusqu’à ce que vous cliquiez sur le bouton « Régénérer » à côté ou que vous enregistriez. [Comment le PDF est
créé](#how-the-pdf-is-made) traite des échecs de génération et des polices manquantes.

## Vérifier un CV avant de l’envoyer {#check-a-resume-before-you-send-it}

<!-- covers RES-141, RES-142 -->

Beaucoup d’employeurs font passer les CV dans un analyseur avant qu’une personne ne les lise. Les vérifications
lisent votre PDF comme le ferait un analyseur et vous disent ce qu’il manquerait.

Une fois un document généré, un bouton dans l’en-tête de l’aperçu indique combien de vérifications sont
réussies, par exemple « 6/6 », ou « 5/6 » avec une icône d’avertissement quand l’une d’elles mérite un coup
d’œil. Cliquez dessus pour ouvrir la liste par-dessus le PDF, corrigez ce qu’elle signale, et les vérifications
s’exécutent de nouveau à la prochaine génération. Pour un CV associé à une candidature, une vérification liste
les compétences de l’annonce que votre CV ne mentionne pas.

![La liste des vérifications du CV ouverte sur le PDF, les 11 réussies.](shot:resume-checks)

[Ce que contrôlent les vérifications](#what-the-checks-look-for) donne la liste complète.

## Exporter le PDF {#export-the-pdf}

<!-- covers RES-121, RES-122 -->

Quand le document est prêt, enregistrez-le d’abord. Obtenez ensuite un fichier à envoyer de l’une de ces deux
façons :

- Cliquez sur le bouton « Enregistrer le PDF sous… » (la flèche de téléchargement) dans l’en-tête de l’onglet
  PDF du document. Le nom de fichier suggéré est composé de votre nom, de l’entreprise et du type, comme « Jane
  Doe - Acme - Resume.pdf ».
- Faites glisser la poignée à côté directement dans le champ d’envoi d’un navigateur ou dans un dossier, ce qui
  évite la fenêtre d’enregistrement.

Après avoir envoyé un document, [marquez-le comme envoyé](/fr/guide/resume-history#mark-a-document-as-sent) pour
garder une trace de cette version précise.

## Répondre aux questions de candidature {#answer-application-questions}

<!-- covers RES-47, RES-48, RES-182, RES-183 -->

Les formulaires de candidature posent souvent leurs propres questions. Les questions d’une candidature sont
listées sous ses documents, pour que vous puissiez rédiger les réponses à côté du CV. Ce sont les mêmes que sur
la page de la candidature, et les deux endroits restent synchronisés.

Pour en ajouter une, choisissez « Ajouter une question » avec le bouton + de la candidature. Cliquez sur une
question pour l’ouvrir dans un onglet avec son texte, une limite de caractères facultative et votre réponse.
Contrairement à un document, une réponse s’enregistre toute seule peu après que vous avez cessé d’écrire. Si les
fonctionnalités d’IA sont activées, l’IA peut [rédiger la
réponse](/fr/guide/resume-ai#draft-answers-to-application-questions).

## Retrouver et ranger les documents {#find-and-organize-documents}

<!-- covers RES-45, RES-46, RES-47, RES-50, RES-51, RES-53, RES-191, RES-193, RES-197..200 -->

Le panneau de gauche a deux onglets. « Documents » liste les candidatures de la recherche d’emploi actuelle,
chacune avec les documents qui lui sont associés, puis « Autres documents » : tout ce qui, dans votre dossier
de CV, n’est associé à aucune candidature. « Modèles » liste les documents à partir desquels les nouveaux sont
copiés.

Pour réduire une longue liste, utilisez le champ de recherche, ou « Filtrer » pour masquer les candidatures
sans documents ou terminées. « Trier » change l’ordre. Son tri « À travailler » place en premier les
candidatures enregistrées qui n’ont pas encore de documents, ce qui vous montre quoi rédiger ensuite.

Vous pouvez regrouper les candidatures et les autres documents dans vos propres dossiers avec « Nouveau dossier », puis y faire glisser des éléments. Ranger un élément dans le panneau ne déplace jamais le fichier sur le
disque.

Faites un clic droit sur un document pour le renommer, le dissocier ou le supprimer. [Ce que font renommer,
dissocier et supprimer](#what-rename-unlink-and-delete-do) précise ce que touche chaque action.

Les onglets de documents peuvent être placés côte à côte en les faisant glisser, comme dans la page
[Candidatures](/fr/guide/applications#compare-applications-side-by-side), et vos onglets ouverts reviennent la
prochaine fois que vous ouvrez la page.

## Comment ça marche {#how-it-works}

Les règles derrière cette page, pour quand vous voulez savoir pourquoi l’application a fait ce qu’elle a fait.

### Où se trouvent vos documents {#where-your-documents-live}

<!-- covers RES-27, RES-155 -->

Chaque CV ou lettre de motivation est un dossier de fichiers ordinaires dans votre dossier de CV, qui est
`Documents/two weeks` sauf si vous le changez dans [Paramètres](/fr/guide/settings). Vous pouvez ouvrir,
synchroniser ou sauvegarder ces fichiers avec n’importe quel autre outil.

La première fois que vous ouvrez la page avec un dossier de CV vide, l’application écrit des modèles de base
pour un CV et une lettre de motivation, dans deux styles.

Paramètres peut lister plusieurs dossiers de CV. Les documents de tous les dossiers apparaissent dans la page,
et tout ce que crée l’application va dans celui qui est marqué comme principal.

### Où va un nouveau document {#where-a-new-document-goes}

<!-- covers RES-66, RES-67, RES-68, RES-120 -->

« Créer » copie tout le dossier de la source, style et images compris, dans
`jobs/<Company> - <Job title>/<Name>/` à l’intérieur de votre dossier de CV, associe la copie à la candidature
et l’ouvre. La même fenêtre s’ouvre depuis la page d’une candidature. Consultez [Détails d’une
candidature](/fr/guide/application-details).

Pour joindre un fichier que vous avez déjà, faites un clic droit sur la candidature et choisissez « Joindre un
CV… » ou « Joindre une lettre de motivation… ». L’application garde sa propre copie du fichier avec la
candidature. Un PDF joint s’ouvre dans un onglet en lecture seule, et les autres fichiers s’ouvrent dans
l’application par défaut de votre ordinateur.

### Ce qu’écrit l’enregistrement {#what-saving-writes}

<!-- covers RES-33, RES-34, RES-64, RES-65, RES-88 -->

Le premier enregistrement ajoute une ligne `id` au bloc de paramètres en haut du fichier. L’application s’en
sert pour conserver les liens du document avec les candidatures quand le dossier est renommé ou déplacé :
laissez-la donc telle quelle.

### Comment le PDF est créé {#how-the-pdf-is-made}

<!-- covers RES-14, RES-25, RES-162 -->

Les PDF sont créés sur votre ordinateur par pandoc et typst, deux programmes fournis avec l’application. Rien
n’est envoyé en ligne pour générer un document. « Génération auto » est activé par défaut.

Si une génération échoue, l’aperçu affiche « Échec de la génération » avec la raison et garde le dernier PDF
valide. Quand l’erreur cite une ligne, « Aller à la ligne » vous y amène dans le markdown. Une police citée par
le document mais non disponible n’est pas un échec : le PDF est créé avec la police de remplacement du style, et
un message au-dessus de l’aperçu cite la police manquante. Consultez [Polices](/fr/guide/resume-markdown#fonts).

### Ce que contrôlent les vérifications {#what-the-checks-look-for}

<!-- covers RES-141..151, RES-218 -->

| Vérification | Avertit quand |
| --- | --- |
| Nombre de pages | Le PDF a plus de pages que votre limite. |
| Taille du fichier | Le PDF dépasse votre taille limite. |
| Texte lisible | Le PDF n’a aucun texte qu’un analyseur puisse lire, ou contient des caractères qui ne peuvent pas être lus comme du texte, comme des icônes. |
| Texte d’exemple | Du texte du modèle de base est encore dans le PDF, comme « Your Name » ou « Company Name ». |
| Coordonnées | Un analyseur ne trouve pas votre nom, votre e-mail ou votre téléphone. |
| Sections | Un analyseur ne trouve pas de section d’expérience ou de formation. |
| Dates des entrées | Un poste ou une formation n’a pas de date qu’un analyseur puisse trouver. |
| Ordre des dates | Une entrée se trouve au-dessus d’une plus récente. Les postes et les formations sont comparés séparément, « Present » étant le plus récent. |
| Compétences de l’annonce | Des compétences de l’annonce de la candidature associée ne figurent pas dans le CV. Celles qui manquent sont listées. |
| Images et tableaux | Le document contient une image ou un tableau. Les analyseurs ne peuvent pas lire le texte d’une image et lisent souvent un tableau dans le désordre. |

Une lettre de motivation n’a que Nombre de pages, Taille du fichier, Texte lisible, Texte d’exemple, et Images
et tableaux. Pour désactiver une vérification ou changer les limites de pages et de taille, allez à
« Vérifications du CV » dans [Paramètres](/fr/guide/settings).

### Ce que contient un export {#what-an-export-holds}

<!-- covers RES-121, RES-122 -->

Le PDF de l’aperçu est conservé dans le dossier de données de l’application, pas dans votre dossier de CV.
« Enregistrer le PDF sous… » et la poignée utilisent tous deux le fichier enregistré, pas vos modifications non
enregistrées. « Enregistrer le PDF sous… » vous demande d’abord d’enregistrer. Un glisser-déposer ne peut pas
s’interrompre pour poser la question : sa poignée indique donc « Faites glisser le PDF enregistré » quand elle
laisse des modifications de côté.

### Ce que font renommer, dissocier et supprimer {#what-rename-unlink-and-delete-do}

<!-- covers RES-53, RES-55, RES-56, RES-199, RES-200 -->

- « Renommer » renomme le dossier du document sur le disque. Ses liens avec les candidatures sont conservés.
- « Dissocier » retire le document de cette candidature et ne touche pas au fichier.
- « Supprimer » envoie tout le dossier du document à la corbeille de votre ordinateur et retire son lien de
  toutes les candidatures. Vous pouvez le récupérer depuis l’[historique des
  versions](/fr/guide/resume-history#restore-a-deleted-document), mais pas ses liens.

Les dossiers que vous créez avec « Nouveau dossier » n’existent que dans le panneau. Ranger un élément ne
déplace ni ne change jamais le fichier sur le disque, et supprimer un dossier ne supprime rien de ce qu’il
contenait. Les dossiers sous « Candidatures » appartiennent à la recherche d’emploi actuelle.

### Quand un autre programme change vos fichiers {#when-another-program-changes-your-files}

<!-- covers RES-58, RES-60, RES-61, RES-62, RES-63, RES-93, RES-213 -->

Vos documents sont des fichiers ordinaires : un éditeur de texte, un outil de synchronisation ou votre
gestionnaire de fichiers peut donc les changer pendant que l’application est ouverte. L’application le remarque
en une seconde environ. Ce qui arrive à un document ouvert dépend de ce qui a changé :

| Ce qui est arrivé au fichier | Ce que fait l’application |
| --- | --- |
| Modifié, et vous n’avez pas de modifications non enregistrées | L’onglet prend le nouveau texte et le PDF est régénéré. |
| Modifié, et vous avez des modifications non enregistrées | Vos modifications restent, et une barre indique que le fichier a été modifié en dehors de l’application. « Comparer » montre les deux côte à côte. « Prendre l’autre version » remplace votre texte par celui du fichier. « Garder la mienne » garde le vôtre, et votre prochain enregistrement écrase le fichier. |
| Renommé ou déplacé à l’intérieur du dossier | Le document continue sous son nouveau nom, avec ses modifications non enregistrées et ses liens avec les candidatures. |
| Supprimé ou sorti du dossier | Le texte reste dans l’onglet et est considéré comme non enregistré. « Enregistrer » le réécrit là où il était. |

Si vous dupliquez le dossier d’un document dans votre gestionnaire de fichiers, l’application donne à la copie
son propre `id`, et les liens avec les candidatures restent attachés à l’original.

Un fichier `.md` que vous placez vous-même dans le dossier de CV est listé sous « Autres documents », mais ne
s’ouvre pas et n’est pas encore généré. Cliquez dessus et choisissez « Convertir en document ». L’application
le déplace dans son propre dossier et lui donne le style Classic.
