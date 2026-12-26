---
title: Markdown, styles et modèles de CV
description: Comment rédiger un CV ou une lettre de motivation en markdown, changer son style et ses polices, le réutiliser comme modèle et partager ce modèle.
---

# Markdown, styles et modèles de CV {#resume-markdown-styles-and-templates}

Dans two weeks, un CV ou une lettre de motivation est un fichier texte que vous écrivez en markdown, plus un
style qui en fait un PDF. Cette page explique comment en rédiger un de haut en bas, changer son apparence et le
réutiliser comme modèle pour la candidature suivante. L’éditeur et l’aperçu sont présentés dans [CV et lettres
de motivation](/fr/guide/resumes).

Sur le disque, un document est un dossier dans votre dossier de CV, et le nom de ce dossier est le nom du
document. Il contient `document.md`, votre texte, et un fichier pour le style, en général `style.typ`. Les
images que vous ajoutez se trouvent à côté.

## Remplir le bloc de paramètres {#fill-in-the-settings-block}

<!-- covers RES-15, RES-17, RES-18, RES-203 -->

`document.md` commence par un bloc de paramètres (front matter) entre deux lignes `---`. Il contient une paire
`key: value` par ligne. C’est là que vont votre nom et vos coordonnées : commencez donc par lui. Dans l’éditeur,
« Remplir depuis le journal », dans le menu « Insérer », les remplit à partir de votre profil dans le [Journal
de carrière](/fr/guide/journal).

```markdown
---
kind: resume
name: Jane Doe
email: jane@example.com
phone: 555-0100
location: Denver, CO
links:
  - github.com/jane
---
```

`name` est le grand nom en haut de la page. `email`, `phone`, `location` et `links` forment la ligne de
coordonnées en dessous, dans cet ordre. Toutes les clés sont facultatives : omettez ce que vous ne voulez pas
afficher.

`links` est une liste. L’élément le plus simple est un site seul comme `github.com/jane`, qui s’affiche sans
`https://` ni `www.` et qui est un lien dans le PDF. Pour afficher un autre texte, écrivez une paire `text:` et
`url:`, ou un lien markdown entre guillemets, `"[label](site)"`.

Une lettre de motivation a quelques clés de plus pour le haut de la lettre : `date`, `recipient`,
`recipient-title`, `company` et `address`. Une lettre de motivation que vous créez pour une candidature contient
déjà l’entreprise et la date du jour.

[Toutes les clés de paramètres](#every-settings-key) sont listées à la fin de cette page.

## Rédiger le corps du texte {#write-the-body}

<!-- covers RES-16, RES-19, RES-38, RES-40, RES-42, RES-96, RES-204 -->

Sous le bloc de paramètres vient du markdown ordinaire. Un CV y ajoute deux conventions, autour desquelles les
styles sont construits.

Une section est un titre de deuxième niveau, comme `## Experience`. Le style Classic l’affiche en majuscules
avec un filet en dessous.

Une entrée, comme un poste ou une formation, est un titre de troisième niveau dont les parties sont séparées par
`|`, le tout sur une seule ligne :

```markdown
### Intitulé | Entreprise | Lieu | Dates
```

La première partie est en gras, les parties du milieu la suivent après « · », et la dernière se place au bord
droit, là où vont en général les dates. Avec deux parties, vous obtenez un intitulé et un côté droit. Terminez
la ligne par `|` pour ne rien mettre à droite : `### Intitulé | Entreprise |` affiche « Intitulé · Entreprise »
à gauche.

Sous une entrée, écrivez des puces avec `- `. Une ligne de compétences est un libellé en gras suivi de texte
simple, comme `**Langages :** TypeScript, Go`. Pour commencer une nouvelle page dans le PDF, mettez `\newpage`
(ou `\pagebreak`) seul sur une ligne.

Vous n’avez pas à écrire tout cela de mémoire. Le menu « Insérer » de l’éditeur ajoute une section, une entrée
ou une ligne de compétences avec des emplacements à remplir.

Pour la mise en forme à l’intérieur d’une ligne :

| Pour obtenir | Écrivez |
| --- | --- |
| Gras, italique | `**texte**`, `*texte*` |
| Souligné | `[texte]{.underline}` |
| Barré | `~~texte~~` |
| Indice, exposant | `~texte~`, `^texte^` |
| Petites capitales | `[texte]{.smallcaps}` |
| Lien | `[text](https://example.com)` |

Pour utiliser une image, placez son fichier dans le dossier du document. Un fichier situé en dehors du dossier
fait échouer la génération.

## Un exemple complet {#a-complete-example}

<!-- covers RES-15, RES-16, RES-42 -->

```markdown
---
kind: resume
name: Jane Doe
email: jane@example.com
phone: 555-0100
location: Denver, CO
links:
  - github.com/jane
  - text: Portfolio
    url: https://jane.dev
accent: "#336699"
---

## Experience

### Senior Engineer | Acme | Denver, CO | Jan 2022 – Present

- Pilotage de la migration vers un nouveau système de facturation.
- Temps de chargement des pages réduit de **30 %**.

## Skills

**Langages :** TypeScript, Go, SQL

## Education

### B.S. Computer Science | State University | 2019
```

## Changer le style {#change-the-style}

<!-- covers RES-15, RES-114, RES-118, RES-125, RES-127, RES-128 -->

Chaque document est généré avec le fichier de style de son propre dossier. Une copie garde son style, et changer
un document n’en change jamais un autre : vous pouvez donc expérimenter librement. Il y a trois façons de
changer un style. Essayez-les dans cet ordre, car chacune demande plus de travail que la précédente.

### Remplir le formulaire Style {#fill-in-the-style-form}

Le formulaire couvre le format du papier, les marges, la police, la couleur et l’apparence des titres, ce qui
suffit pour la plupart des CV.

1. Ouvrez le formulaire avec le bouton palette (« Style ») dans l’onglet markdown du document, ou avec
   « Modifier le style » dans son menu du clic droit.
2. Changez un paramètre et regardez le PDF se régénérer.
3. Enregistrez le document.

Le formulaire fonctionne en écrivant pour vous des clés de style, comme `accent: "#336699"` dans l’exemple
ci-dessus, dans le bloc de paramètres. Il ne change jamais le fichier de style. Une modification du formulaire
est donc une modification du markdown : elle peut être annulée, et elle doit être enregistrée. [Les clés de
style et leurs valeurs par défaut](#style-keys-and-their-defaults) liste les clés si vous préférez les écrire
vous-même.

### Reprendre le style d’un autre modèle {#take-another-template-s-style}

Quand un autre modèle a déjà l’apparence que vous voulez, cliquez sur « Copier le style de… » dans l’onglet
Style et choisissez-le. L’application copie le fichier de style de ce modèle dans le document. Le modèle doit
être du même type. Votre texte et vos paramètres restent tels quels, et l’ancien style reste dans l’[historique
des versions](/fr/guide/resume-history).

### Modifier le fichier de style {#edit-the-style-file}

Pour une mise en page que le formulaire ne permet pas, faites passer l’onglet Style de « Formulaire » à
« Fichier » pour modifier `style.typ`, écrit en typst. Un style peut aussi ajouter ses propres paramètres au
formulaire Style. [Styles de CV personnalisés](/fr/guide/resume-styling) explique ce qu’un style peut changer,
comment en écrire un, et présente les styles avancés.

## Polices {#fonts}

<!-- covers RES-126, RES-160, RES-161, RES-162 -->

Pour changer la police d’un document, choisissez-en une dans le champ « Police » du formulaire Style. Le champ
liste trois groupes :

- Les polices que toute génération peut utiliser : Libertinus Serif, New Computer Modern, DejaVu Sans Mono,
  Source Sans 3, Carlito, Liberation Sans et EB Garamond.
- Les polices du dossier `.fonts` de votre dossier de CV. Tous les documents peuvent les utiliser.
- Les polices installées sur cet ordinateur, chacune signalée par « Depuis cet ordinateur ».

Pour utiliser votre propre fichier de police, cliquez sur « Ajouter une police… » et choisissez un fichier
`.ttf` ou `.otf`.

Quand un document cite une police qui n’est pas disponible, le PDF est quand même créé, avec la police de
remplacement du style, et un message au-dessus de l’aperçu cite la police manquante. [Comment une police
parvient à une génération](#how-a-font-reaches-a-render) explique pourquoi une police peut manquer sur un autre
ordinateur et comment l’application l’évite.

## Modèles {#templates}

<!-- covers RES-45, RES-57, RES-70, RES-71, RES-74, RES-110..113 -->

Quand un CV se lit bien et a la bonne apparence, faites-en le point de départ du suivant. Un modèle est un
document à partir duquel les nouveaux documents sont copiés. Chaque type (CV, lettre de motivation) peut avoir
autant de modèles que vous voulez, et l’un d’eux est le modèle par défaut : celui dont part un nouveau document
si vous n’en choisissez pas un autre.

Les modèles sont listés dans l’onglet « Modèles » du panneau et se modifient comme n’importe quel autre
document. Faites un clic droit sur un document pour changer ce qu’il est :

- « Convertir en modèle » fait du document un modèle.
- « Définir comme modèle par défaut » fait d’un modèle celui par défaut. L’ancien reste un modèle.
- « Retirer des modèles » refait d’un modèle un document ordinaire.

Pour créer un modèle à partir de zéro, cliquez sur le + du titre « CV » ou « Lettres de motivation » dans
l’onglet « Modèles », ce qui écrit un nouveau modèle de base Classic.

Une organisation courante est d’avoir un modèle par défaut qui contient votre CV complet et général, dont chaque
CV adapté est une copie.

### Reporter les changements d’un modèle dans une copie {#bring-a-template-s-changes-into-a-copy}

Un document créé à partir d’un modèle retient de quel modèle il vient et de quelle version. Imaginons que vous
ajoutiez un nouveau poste au modèle après en avoir fait trois copies adaptées. La prochaine fois que vous ouvrez
l’une de ces copies, une barre propose deux choix :

- « Vérifier les modifications » liste chaque changement avec « Copier dans ce CV » (ou « Copier dans cette
  lettre de motivation »). Là où les anciennes lignes sont encore dans votre document, elles sont remplacées. Là
  où elles n’y sont plus, le nouveau texte est ajouté à peu près à la même ligne, et vous le déplacez au bon
  endroit.
- « Marquer comme à jour » ne copie rien et masque la barre jusqu’au prochain changement du modèle.

## Partager un modèle {#share-a-template}

<!-- covers RES-85, RES-86, RES-140, RES-164, RES-165 -->

Vous pouvez donner un modèle à quelqu’un, ou en déplacer un vers un autre ordinateur, sous la forme d’un seul
fichier.

Pour en envoyer un :

1. Faites un clic droit sur le document et choisissez « Exporter… ».
2. Enregistrez le paquet `.zip`. Il contient le document, son fichier de style, ses images et les polices de
   `.fonts` qu’il cite. Votre propre document ne change pas.
3. Relisez le `document.md` du paquet avant de le partager. Vos `name`, `email`, `phone`, `location` et `links`
   sont remplacés par des textes d’exemple, mais le corps du texte est gardé tel quel : un paquet créé à partir
   de votre propre CV contient donc toujours votre parcours professionnel.

Pour en installer un :

1. Cliquez sur « Importer un modèle… » dans l’onglet « Modèles » et choisissez le `.zip`.
2. Vérifiez la fenêtre, qui montre le nom, le type et les polices du modèle, avec un aperçu généré dans son
   propre style.
3. Cliquez sur « Installer ». Le modèle est ajouté au premier niveau de votre dossier de CV principal, et ses
   polices vont dans `.fonts`.

Si l’export affiche une fenêtre « Polices sous licence », consultez [Ce que contient un paquet
partagé](#what-a-shared-package-holds).

## Comment ça marche {#how-it-works}

### Toutes les clés de paramètres {#every-settings-key}

<!-- covers RES-15, RES-17, RES-18, RES-153, RES-203 -->

| Clé | Ce que c’est |
| --- | --- |
| `kind` | `resume` ou `cover-letter`. Définie à la création du document. |
| `name` | Le grand nom en haut de la page. |
| `email`, `phone`, `location`, `links` | La ligne de coordonnées sous le nom, dans cet ordre. |
| `date`, `recipient`, `recipient-title`, `company`, `address` | Le haut d’une lettre de motivation, dans cet ordre. `address` est une liste de lignes. Sans `date`, c’est la date du jour qui s’affiche. |
| `id`, `template`, `template-name`, `forkedFrom` | Écrites par l’application. Laissez `id` telle quelle. Les autres sont expliquées sous [Comment un modèle est marqué](#how-a-template-is-marked). |

Chaque style est écrit pour un seul type : laissez donc `kind` tel quel. Si vous le changez, la génération
échoue sur la ligne `kind`. Pour changer de type, créez un nouveau document à partir d’un modèle de l’autre
type.

### Les clés de style et leurs valeurs par défaut {#style-keys-and-their-defaults}

<!-- covers RES-15, RES-131 -->

Ces clés changent le style dans les styles intégrés Classic et Sans. Le formulaire Style les écrit pour vous, et
un document qui n’en a pas est généré avec les valeurs par défaut.

| Clé | Valeurs | Par défaut |
| --- | --- | --- |
| `paper` | `letter`, `a4` | `letter` |
| `margin` | Une longueur en in, cm, mm ou pt, jusqu’à 2in | `0.6in`, lettres de motivation `1in` |
| `font` | Un nom de famille de polices | Celle du style |
| `font-size` | De 7 à 16pt | `10.5pt`, lettres de motivation `11pt` |
| `line-spacing` | `tight`, `normal`, `relaxed` | Celle du style |
| `accent` | Une couleur hexadécimale, comme `"#336699"` | `"#1f4e79"` |
| `heading-case` | `upper`, `as-written` | Celle du style |
| `heading-rule` | `true`, `false` | Celle du style |
| `name-align` | `center`, `left` | Celle du style |
| `contact-separator` | `"\|"`, `"·"`, `"•"` | Celle du style |

Mettez des guillemets droits autour d’une couleur et autour de `|`, car YAML les lit autrement. Une valeur que
la génération ne peut pas utiliser la fait échouer, et l’erreur cite la ligne, par exemple
`Render failed (line 4): paper must be letter or a4, not "legal"`.

### Comment une police parvient à une génération {#how-a-font-reaches-a-render}

<!-- covers RES-126, RES-160, RES-161 -->

Les générations ne lisent jamais directement les polices installées sur votre ordinateur. Quand vous choisissez
une police « Depuis cet ordinateur », l’application copie ses fichiers dans `.fonts`, puis écrit la clé
`font` : le document garde ainsi sa police sur un autre ordinateur. « Ajouter une police… » fait la même chose
avec votre propre fichier.

### Comment un modèle est marqué {#how-a-template-is-marked}

<!-- covers RES-57, RES-70, RES-71, RES-74, RES-110 -->

Dans le fichier, un modèle est marqué dans son bloc de paramètres : `template: true` pour un modèle,
`template: default` pour celui par défaut, et `template-name` pour un nom d’affichage. Un document créé à partir
d’un modèle note le modèle et sa version dans la clé `forkedFrom`.

Si vous retirez ou supprimez le modèle par défaut alors que son type a d’autres modèles, l’application vous
demande de choisir le nouveau modèle par défaut.

### Ce que contient un paquet partagé {#what-a-shared-package-holds}

<!-- covers RES-84, RES-85, RES-86, RES-94, RES-140, RES-164, RES-165 -->

Un document trop volumineux pour être partagé, par exemple avec une image de plus de 5 Mo, n’est pas exporté, et
l’application dit pourquoi.

Les polices fournies avec votre ordinateur ou avec Office, comme Calibri ou Arial, ne sont en général concédées
sous licence que pour cet ordinateur. Une police dont le texte de licence ne cite pas une licence libre est
laissée hors du paquet, et une fenêtre « Polices sous licence » cite celles qui sont concernées. Cocher
« Inclure les polices sous licence » les ajoute quand même, ce qui peut enfreindre leur contrat de licence.

Quand un paquet installé cite une police qu’il ne contient pas et que vous l’avez sur votre ordinateur,
l’application la copie depuis celui-ci.

Les modèles peuvent venir d’autres personnes : un paquet ne peut donc contenir qu’un `document.md`, un fichier
de style, des fichiers texte de licence, des images et des polices. Un paquet qui contient autre chose, comme un
filtre Lua, est refusé et rien n’est installé.
