---
title: Historique des versions et copies envoyées
description: Revenez à une version antérieure d’un CV ou d’une lettre de motivation, récupérez un document supprimé et gardez la trace de la version exacte envoyée avec une candidature.
---

# Historique des versions et copies envoyées {#version-history-and-sent-copies}

Chaque changement dans votre dossier de CV est conservé dans un historique des versions, sans que vous ayez rien
à faire. Venez ici quand une modification a mal tourné, quand vous avez supprimé quelque chose dont vous aviez
besoin, ou quand vous voulez voir exactement ce qu’un employeur a reçu.

## Voir et restaurer une version antérieure {#see-and-restore-an-earlier-version}

<!-- covers RES-106, RES-107, RES-108 -->

Imaginons que vous ayez supprimé une section la semaine dernière et que vous vouliez la récupérer.

1. Ouvrez l’historique du document avec « Historique des versions » dans son menu du clic droit, ou avec le
   bouton horloge dans l’en-tête de son onglet markdown.
2. Choisissez une version. « Modifications » la compare au document actuel, et « PDF » la montre générée avec
   le style qu’elle avait à l’époque. Les versions antérieures à un changement de nom sont listées aussi.
3. Cliquez sur « Restaurer cette version » et confirmez.

Le texte et le style du document reviennent à cette version. Vous pouvez restaurer sans risque : la version
remplacée reste dans l’historique, et la restauration est ajoutée comme une nouvelle version, ce qui vous permet
de revenir en arrière. Les modifications non enregistrées sont remplacées : enregistrez donc d’abord si vous
voulez les retrouver dans l’historique.

## Restaurer un document supprimé {#restore-a-deleted-document}

<!-- covers RES-109, RES-156 -->

L’historique permet aussi de récupérer un document supprimé.

1. Cliquez sur le bouton « Restaurer un document supprimé… » (une icône d’horloge) en haut du panneau
   Documents. Il liste les documents supprimés de tous les dossiers de CV, du plus récent au plus ancien.
2. Cliquez sur « Restaurer » pour celui que vous voulez.
3. Associez de nouveau le document à sa candidature, car les liens vers les candidatures ne sont pas restaurés.

Le dossier entier revient à son ancien emplacement, tel qu’il était au moment de la suppression. [Ce qu’écrit
une restauration](#what-a-restore-writes) en donne les limites.

## Marquer un document comme envoyé {#mark-a-document-as-sent}

<!-- covers RES-123, RES-124 -->

Quand vous avez envoyé un CV ou une lettre de motivation, marquez-le comme envoyé. L’application note quelle
version est partie et à quelle date : vous pouvez ainsi voir plus tard exactement ce que cet employeur a reçu.
C’est utile avant un entretien, quand le CV a évolué depuis. Vous pouvez continuer à modifier le document, et la
copie envoyée ne change pas.

Pour en marquer un, ouvrez la candidature dans le panneau Documents de la page Documents, faites un clic droit
sur le document ou le fichier joint qui se trouve dessous et choisissez « Marquer comme envoyé ». L’application
vous demande d’abord d’enregistrer s’il y a des modifications non enregistrées. Vous pouvez faire la même chose
depuis la candidature elle-même. Consultez [Détails d’une candidature](/fr/guide/application-details).

Une fois un document marqué, le même menu propose :

- « Ouvrir la version envoyée », qui ouvre un PDF en lecture seule de la version envoyée.
- « Marquer à nouveau comme envoyé », qui remplace cette trace par la version et la date d’aujourd’hui.
  Utilisez-le quand vous envoyez une copie mise à jour.
- « Retirer la mention “Envoyé” », qui supprime cette trace.

## Comment ça marche {#how-it-works}

Les règles derrière cette page, pour quand vous voulez savoir pourquoi l’application a fait ce qu’elle a fait.

### Quand une version est enregistrée {#when-a-version-is-recorded}

<!-- covers BG-6, RES-92 -->

L’application enregistre une nouvelle version toute seule : environ 2 minutes après votre dernier
enregistrement, quand les onglets d’un document se ferment, et quand vous quittez. Les changements qu’un autre
programme fait à vos fichiers sont pris en compte dans les 5 minutes, ou au prochain lancement si l’application
était fermée. Tous les fichiers du dossier d’un document sont suivis, style et images compris. Les PDF générés
ne le sont pas, ni les modifications que vous n’avez jamais enregistrées.

### Où est conservé l’historique {#where-the-history-is-kept}

<!-- covers BG-6, RES-92 -->

Rien n’est écrit dans votre dossier de CV. L’historique se trouve dans le dossier de données de l’application,
un par dossier de CV : un outil de synchronisation ne le voit donc jamais. Cela veut aussi dire qu’une
sauvegarde du dossier de CV contient vos documents, mais pas leur historique.

Si un historique est endommagé et illisible, l’application en démarre un nouveau et le signale dans la page
Documents. Vos fichiers sont intacts. Seules les anciennes versions sont perdues.

### Ce qu’écrit une restauration {#what-a-restore-writes}

<!-- covers RES-108, RES-109, RES-156 -->

Restaurer une version écrit son texte et son style à la place de ceux du document et conserve les autres
fichiers de son dossier.

La liste des documents supprimés remonte à 500 entrées d’historique : un document supprimé il y a longtemps peut
donc ne pas y figurer. Si autre chose porte désormais le nom du document supprimé, la restauration est refusée.

### Ce qu’est une copie envoyée {#what-a-sent-copy-is}

<!-- covers RES-123, RES-124 -->

La copie envoyée est le fichier enregistré tel qu’il était quand vous l’avez marqué. Un fichier joint n’a pas
« Ouvrir la version envoyée », puisqu’il ne change jamais.
