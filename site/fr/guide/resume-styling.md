---
title: Styles de CV personnalisés
description: Allez plus loin que le formulaire Style. Modifiez le fichier de style d’un CV, écrivez votre propre style, ajoutez des paramètres au formulaire Style, et découvrez ce que la génération permet ou non.
---

# Styles de CV personnalisés {#custom-resume-styles}

Le formulaire Style couvre les choix courants : papier, marges, police, couleur et quelques options de mise en
page. Quand vous voulez quelque chose qu’il ne propose pas, le style lui-même est un fichier que vous pouvez
réécrire. Cette page explique comment modifier un style intégré, écrire le vôtre et lui donner des paramètres.
Elle s’adresse aux personnes à l’aise avec la modification d’un petit fichier de code.

La même référence se trouve dans l’application. Cliquez sur le bouton point d’interrogation (« Guide du CV »)
dans l’en-tête d’un onglet Style.

## Décider jusqu’où aller {#decide-how-far-to-go}

<!-- covers RES-15, RES-114, RES-125, RES-137, RES-138 -->

Un CV ou une lettre de motivation est un dossier qui contient `document.md`, votre texte, et `style.typ`, son
style. Le style est écrit en [typst](https://typst.app/docs/), un langage de composition de documents.

Il y a trois niveaux de contrôle, et chaque document peut se trouver à n’importe lequel. Commencez par le
premier et ne descendez que lorsqu’un niveau ne permet pas ce que vous voulez :

| Niveau | Ce que vous modifiez | Utile pour |
| :- | :- | :- |
| Le formulaire Style | Les paramètres en haut de `document.md` | Le papier, les marges, la police, la couleur, l’apparence des titres |
| Le fichier de style | `style.typ` | Une autre mise en page, vos propres paramètres |
| Un style avancé | `pandoc-template.typ` | Décider où va chaque champ sur la page |

Chaque document a sa propre copie de son style : vous ne pouvez donc pas casser un autre document en
expérimentant. L’ancien style reste dans l’[historique des versions](/fr/guide/resume-history). Quand un style vous
convient, faites du document un [modèle](/fr/guide/resume-markdown#templates) pour que les nouveaux documents en
partent.

## Voir ce qu’un style peut changer {#see-what-a-style-can-change}

<!-- covers RES-15, RES-96 -->

L’application définit le titre et l’auteur du PDF. Le style décide de tout le reste de l’apparence du texte :

- la page : le format du papier, les marges, les colonnes, un pied de page ou des numéros de page
- l’en-tête : où vont votre nom et vos coordonnées, par exemple centrés, sur une ligne, en deux colonnes ou dans
  une colonne latérale
- les titres de section : la taille, la couleur, la casse, un filet en dessous, une barre à côté, un bandeau
  coloré
- les entrées : la disposition des parties d’une ligne `### Intitulé | Entreprise | Lieu | Dates`, par exemple
  les dates dans une colonne à gauche
- le texte : les polices, les tailles, les graisses, les couleurs, et l’espacement des paragraphes et des puces
- les images : un logo ou une photo qui se trouve dans le dossier du document

![Le formulaire de style avec ses réglages de page, de texte, de titres et d’en-tête, à côté du PDF qu’ils modifient.](shot:style-form)

Pensez à qui lit un CV en premier. Beaucoup d’employeurs font passer les CV dans un analyseur, et les analyseurs
lisent le mieux une seule colonne de vrai texte. Les colonnes, les colonnes latérales et le texte contenu dans
des images peuvent ressortir dans le désordre, ou pas du tout. Les [vérifications du
CV](/fr/guide/resumes#check-a-resume-before-you-send-it) lisent votre PDF comme le ferait un analyseur : lancez-les
donc après un changement de mise en page.

## Modifier le fichier de style {#edit-the-style-file}

<!-- covers RES-103, RES-118, RES-125, RES-137 -->

Modifier le fichier permet d’obtenir une mise en page que le formulaire ne propose pas. Le style n’appartient
qu’à ce document : une erreur n’a donc aucune conséquence ailleurs.

1. Ouvrez l’onglet Style du document avec « Modifier le style » dans son menu du clic droit.
2. Faites passer l’onglet de « Formulaire » à « Fichier ». Il affiche `style.typ`.
3. Modifiez et enregistrez. Le PDF est régénéré à chaque enregistrement.

Une erreur dans le style s’affiche dans l’aperçu sous la forme « style.typ, ligne 3 : » suivie du message de
typst, et « Aller à la ligne » vous y amène. Le dernier PDF valide reste affiché jusqu’à ce que le style
fonctionne de nouveau.

Il est plus facile de modifier l’un des styles intégrés que de partir d’un fichier vide. Voici quelques
changements pour montrer à quoi cela ressemble. Chacun remplace la partie correspondante du style Classic.

Des numéros de page dans le pied de page :

```typst
set page(
  paper: paper,
  margin: margin,
  footer: context align(center, text(size: 0.8em, counter(page).display("1 of 1", both: true))),
)
```

Des titres de section sur un bandeau coloré :

```typst
show heading.where(level: 2): it => block(
  above: 1.1em,
  below: 0.6em,
  width: 100%,
  inset: (x: 0.5em, y: 0.3em),
  fill: accent.lighten(85%),
  text(fill: accent, weight: "bold", upper(it.body)),
)
```

Votre nom à gauche et vos coordonnées empilées à droite :

```typst
if name != none {
  grid(
    columns: (1fr, auto),
    align: (left + bottom, right + bottom),
    text(size: 2.2em, weight: "bold", fill: accent, name),
    text(size: 0.9em, contact.join(linebreak())),
  )
}
```

Les dates dans une colonne à gauche de chaque entrée :

```typst
#let entry(title, details, right) = heading(level: 3)[
  #grid(
    columns: (7em, 1fr),
    text(weight: "regular", right),
    [#title#for d in details [#text(weight: "regular")[ · #d]]],
  )
]
```

Pour reprendre plutôt tout le style d’un autre modèle, utilisez « Copier le style de… » dans l’onglet Style. Le
style de ce modèle remplace celui du document, et votre texte n’est pas touché.

## Écrire un style à partir de zéro {#write-a-style-from-scratch}

<!-- covers RES-103, RES-136 -->

Quand aucun style intégré ne se rapproche de ce que vous voulez, écrivez le fichier vous-même. Un `style.typ`
doit définir deux choses, que l’application appelle pour vous :

- Une fonction nommée `resume`, ou `cover-letter` pour une lettre de motivation. Elle reçoit les paramètres du
  document comme arguments nommés et le document lui-même comme dernier argument, et renvoie la page.
- Une fonction nommée `entry`, qui dessine une ligne `### a | b | c`.

`resume` et `cover-letter` reçoivent :

| Argument | Ce que c’est |
| :- | :- |
| `name` | Votre nom sous forme de contenu, ou `none` quand le document n’a pas de `name` |
| `contact` | Une liste de contenus : l’e-mail (sous forme de lien), le téléphone, la localisation, puis chaque lien |
| `paper` | `"us-letter"` ou `"a4"` |
| `margin`, `font-size` | Des longueurs |
| `accent` | Une couleur |
| `font`, `line-spacing`, `heading-case`, `heading-rule`, `name-align`, `contact-separator` | Transmis seulement quand le document les définit : donnez donc à chacun une valeur par défaut |
| `date`, `recipient`, `recipient-title`, `company`, `address` | Lettres de motivation uniquement. `address` est une liste de lignes |

`entry(title, details, right)` reçoit la première partie de la ligne dans `title`, la dernière dans `right`, et
les parties intermédiaires dans la liste `details`. Renvoyez un `heading(level: 3)` pour que les règles de titre
s’y appliquent toujours.

Terminez la liste d’arguments par `..rest`. Un paramètre que l’application ajoutera plus tard ne cassera alors
pas votre style.

Un style de CV complet et minimal :

```typst
#let entry(title, details, right) = heading(level: 3)[
  #title#for d in details [ · #d]#h(1fr)#text(weight: "regular", right)
]

#let resume(
  name: none,
  contact: (),
  accent: rgb("#1f4e79"),
  paper: "us-letter",
  margin: 0.6in,
  font-size: 10.5pt,
  font: "Libertinus Serif",
  ..rest,
  body,
) = {
  set page(paper: paper, margin: margin)
  set text(font: font, size: font-size, hyphenate: false)
  show heading.where(level: 2): it => block(above: 1em, text(fill: accent, it.body))
  if name != none {
    text(size: 2em, weight: "bold", fill: accent, name)
    linebreak()
    contact.join[ | ]
  }
  body
}
```

Si un style ne définit pas l’une des fonctions, la génération échoue avec « style.typ ne définit pas entry ».
Si sa fonction n’accepte pas un argument que transmet l’application, elle échoue avec « style.typ : unexpected
argument: » suivi du nom, ce que `..rest` évite.

## Ajouter vos propres paramètres au formulaire Style {#add-your-own-settings-to-the-style-form}

<!-- covers RES-130, RES-132, RES-133, RES-134, RES-136 -->

Un style peut déclarer des paramètres, et le formulaire Style affiche alors une commande pour chacun. Vous-même,
ou toute personne avec qui vous partagez le modèle, pouvez ainsi ajuster le style sans ouvrir le fichier.

Définissez `settings` dans `style.typ`. Chaque entrée est une clé et sa description :

```typst
#let settings = (
  accent: (type: "color", default: rgb("#1f4e79")),
  page-numbers: (type: "boolean", label: "Numéros de page", group: "Page", default: false),
  gap: (
    type: "length",
    label: "Espace au-dessus des sections",
    group: "Espacement",
    unit: "in",
    default: 0.2in,
    min: 0in,
    max: 0.5in,
  ),
  columns: (type: "number", default: 1, min: 1, max: 3),
  title-case: (type: "choice", options: ("upper", "as written"), default: "upper"),
  body-font: (type: "font", default: "Libertinus Serif"),
)
```

| Champ | Signification |
| :- | :- |
| `type` | `"color"`, `"length"`, `"number"`, `"boolean"`, `"choice"` ou `"font"` |
| `label` | Le nom de la commande dans le formulaire. Sans lui, c’est la clé qui est utilisée |
| `group` | La section du formulaire où va la commande |
| `default` | Ce qu’affiche le formulaire quand le document n’a pas défini la clé |
| `options` | Pour `"choice"` : la liste dans laquelle choisir |
| `unit`, `min`, `max` | Pour `"length"` : l’unité d’un nombre seul, et ses limites. `"number"` accepte aussi `min` et `max` |

Le formulaire écrit chaque paramètre dans le bloc de paramètres de `document.md` sous sa clé, comme
`gap: 0.3in`. Une clé définie parvient à votre fonction comme un argument nommé de son type : ajoutez donc un
argument du même nom avec la même valeur par défaut, `gap: 0.2in`. Une clé non définie n’est pas transmise, et
la valeur par défaut de votre fonction s’applique.

Dès qu’un style déclare `settings`, le formulaire n’affiche que ces paramètres. Pour garder une commande
intégrée comme `margin` ou `font`, déclarez-la aussi. [Les règles des paramètres
déclarés](#rules-for-declared-settings) donnent le reste.

## Ajouter ponctuellement du typst à un document {#add-one-off-typst-to-a-document}

<!-- covers RES-96 -->

Pour un seul endroit que le markdown ne sait pas décrire, vous n’avez pas besoin de toucher au style. Mettez du
code typst dans un bloc délimité marqué `{=typst}` dans `document.md`, et il va dans le PDF tel quel. Ceci
ajoute de l’espace :

````markdown
```{=typst}
#v(1em)
```
````

Et ceci met une liste sur deux colonnes :

````markdown
```{=typst}
#columns(2, gutter: 1em)[
  - TypeScript
  - Go
  #colbreak()
  - SQL
  - Python
]
```
````

À l’intérieur du bloc, vous écrivez du typst, et le markdown n’y est pas interprété.

## Écrire un style avancé {#write-an-advanced-style}

<!-- covers RES-102, RES-222 -->

Un style reçoit vos informations déjà réparties entre `name`, `contact` et le reste. Un style avancé descend
d’un niveau : c’est le modèle pandoc lui-même, qui décide donc où va chaque champ du bloc de paramètres et peut
mettre en page n’importe quoi. Peu de CV en ont besoin.

Un document en a un quand son modèle est venu avec un `pandoc-template.typ` à la place de `style.typ`.

Dans un style avancé :

- `$body$` est le document, et `$name$` ainsi que les autres clés du bloc de paramètres sont des variables
  pandoc. Un `$` littéral s’écrit `$$`.
- Les paramètres intégrés arrivent vérifiés, sous la forme `$twPaper$`, `$twMargin$`, `$twFontSize$` et
  `$twAccent$`. Les paramètres facultatifs, comme `$twFont$`, n’existent que lorsque le document les définit :
  testez-les donc avec `$if(twFont)$…$endif$`.
- `$for(twContact)$[$twContact$]$endfor$` donne les éléments de contact.
- Vous définissez toujours `entry`, car les lignes `###` l’appellent.
- Les paramètres que vous avez déclarés continuent de fonctionner. La conversion les enregistre dans un fichier
  `template-settings.json` à côté de `pandoc-template.typ`, et c’est là que le formulaire Style les lit.
  Modifiez ce fichier si vous changez les paramètres qu’accepte le style.

Le dossier d’un document doit contenir exactement l’un des deux : `style.typ` ou `pandoc-template.typ`.

## Comment ça marche {#how-it-works}

### Du markdown au PDF {#from-markdown-to-pdf}

<!-- covers RES-15, RES-125 -->

Pour créer le PDF, l’application convertit votre markdown en typst avec pandoc, le transmet au style, et typst
met les pages en forme. Les deux programmes sont fournis avec l’application et tournent sur votre ordinateur.

### Les règles des paramètres déclarés {#rules-for-declared-settings}

<!-- covers RES-130, RES-132, RES-133, RES-134 -->

- Dès qu’un style déclare `settings`, le formulaire n’affiche que ces paramètres.
- Une valeur en dehors de ce que vous avez déclaré fait échouer la génération, avec un message qui cite la clé.
- Les clés que l’application utilise pour le contenu, comme `name`, `email` et `company`, ne peuvent pas être
  déclarées.
- Les valeurs sont transmises comme des données. Un texte saisi dans les paramètres d’un document ne peut jamais
  s’exécuter comme du code.

### Ce que la génération ne permet pas {#what-the-renderer-doesn-t-allow}

<!-- covers RES-84, RES-95, RES-96, RES-102, RES-160 -->

Les styles et les modèles peuvent venir d’autres personnes : la génération est donc verrouillée. Un style ne
peut rien atteindre en dehors de son propre document :

| Limite | Ce que cela signifie |
| :- | :- |
| Pas de paquets typst | `#import "@preview/…"` échoue, et rien n’est téléchargé. Tout ce dont un style a besoin doit y être écrit. |
| Pas de fichiers venus d’ailleurs | typst ne lit que dans le dossier du document : une image doit donc se trouver dans ce dossier ou dans l’un de ses sous-dossiers. |
| Pas de polices système | Une génération utilise les polices fournies avec l’application et celles du dossier `.fonts` de votre dossier de CV. Consultez [Polices](/fr/guide/resume-markdown#fonts) pour en ajouter une. |
| Pas de fichiers inclus ni de filtres | Un style avancé ne peut pas inclure un autre fichier, et un paquet de modèle partagé qui contient un filtre Lua est refusé. |
| Taille et durée | `document.md` peut faire jusqu’à 5 Mo et un style jusqu’à 256 Ko. pandoc et typst ont chacun 60 secondes pour terminer. |

Les polices intégrées couvrent les alphabets latin, grec et cyrillique. Le texte en chinois, japonais ou coréen
et les emojis demandent une police à vous qui les contient.
