---
title: Importer depuis une feuille de calcul
description: Transférez dans une recherche d’emploi, étape par étape, les candidatures que vous suiviez dans une feuille de calcul.
---

# Importer depuis une feuille de calcul {#import-from-a-spreadsheet}

Si vous suiviez vos candidatures dans une feuille de calcul, vous n’avez pas à les ressaisir. « Importer des
candidatures » transforme les lignes de la feuille en candidatures, et vous montre chaque ligne avant
d’enregistrer quoi que ce soit. Rien n’est enregistré tant que vous n’appuyez pas sur le bouton d’import de la
dernière étape. Ensuite, un import ne peut pas être annulé : c’est donc à l’étape de vérification qu’il faut
être attentif.

## Choisir le fichier {#choose-the-file}

<!-- covers APPS-IMP-1..3, APPS-IMP-19, APPS-IMP-32 -->

1. Ouvrez l’import avec « Importer des candidatures… » dans la section Données des
   [Paramètres](/fr/guide/settings), ou avec « Importer depuis une feuille de calcul » dans « Ajouter une
   candidature ».
2. Choisissez ou déposez votre fichier. Il peut s’agir d’un fichier .csv, .xlsx, .xls ou .ods.
3. Vérifiez « Importer dans ». C’est la recherche d’emploi qui reçoit les candidatures.

Si le classeur a plusieurs feuilles, ou si vos noms de colonnes ne sont pas sur la première ligne, réglez
« Feuille », « Ligne d’en-tête » et « Les données commencent à la ligne » pour que l’aperçu montre vos
colonnes comme vous les attendez.

## Faire correspondre les colonnes aux champs {#match-columns-to-fields}

<!-- covers APPS-IMP-6, APPS-IMP-8, APPS-IMP-18 -->

L’étape Colonnes liste chaque colonne de votre feuille. Pour chacune, choisissez le champ dans lequel
l’importer, ou « Ne pas importer ». Une colonne dont l’en-tête cite un champ, ou un de ses équivalents
courants, est déjà associée au départ : souvent, vous n’avez donc qu’à confirmer. L’intitulé du poste est le
seul champ que vous devez associer.

![L’étape Colonnes : cinq colonnes avec des exemples, chacune associée à un champ ou à « Ne pas importer », et un aperçu de trois lignes.](shot:import-columns)

Vos cellules n’ont pas besoin d’un format précis. L’import lit les dates, la rémunération et le reste tels qu’on
les écrit d’habitude. [Comment les cellules sont lues](#how-cells-are-read) donne les règles.

Associez la colonne des statuts si vous en avez une. C’est elle qui place chaque candidature au bon point de sa
chronologie, et l’étape suivante vous demande ce que signifie chacune de ses valeurs.

### Utiliser l’IA sur une feuille désordonnée {#use-ai-on-a-messy-sheet}

<!-- covers APPS-IMP-20..23 -->

Si les fonctionnalités d’IA sont activées, l’étape Colonnes propose deux aides.

« Suggérer les correspondances » remplit le champ de chaque colonne et les choix de statuts. Vérifiez ses
suggestions avant de continuer.

« Réécrire les lignes avec l’IA » s’adresse aux feuilles dont les lignes ne se prêtent pas à une correspondance
de colonnes. Les lignes réécrites passent par la même vérification que les autres.

Les deux envoient le contenu de la feuille au modèle par votre fournisseur d’IA. Consultez [Ce qu’envoient les
aides de l’IA](#what-the-ai-helpers-send).

## Combler les manques à partir des liens d’annonces {#fill-gaps-from-the-listing-links}

<!-- covers APPS-IMP-24, APPS-IMP-25 -->

Une feuille de calcul contient en général un lien et peu d’autres choses sur le poste. Si une colonne URL de
l’annonce est associée, vous pouvez cocher « Lire l’URL de chaque annonce pour compléter la description, la
rémunération, le mode de travail et la date de publication s’ils sont vides ». L’import lit alors les liens pour
vous, comme l’application [lit une annonce depuis un lien](/fr/guide/applications#what-a-link-read-fills) quand
vous ajoutez une candidature.

Une annonce ne remplit que ce que la feuille a laissé vide. Les valeurs de la feuille l’emportent toujours. Une
longue feuille prend du temps, et vous pouvez arrêter la lecture à tout moment.

## Dire ce que signifient vos statuts {#say-what-your-statuses-mean}

<!-- covers APPS-IMP-9, APPS-IMP-10 -->

Si vous avez associé une colonne de statuts, l’étape Statuts liste chacune de ses valeurs, comme « Entretien
téléphonique » ou « Pas de réponse ». Pour chacune, choisissez l’un de vos statuts, « Créer le statut » pour
ajouter la valeur à votre liste dans [Paramètres](/fr/guide/settings), ou « Ignorer ».

## Vérifier et importer {#review-and-import}

<!-- covers APPS-IMP-11, APPS-IMP-12, APPS-IMP-14, APPS-IMP-16 -->

L’étape Vérification liste chaque ligne telle qu’elle sera importée. Parcourez-la avant d’importer.

- Décochez les lignes dont vous ne voulez pas.
- Une ligne avec un avertissement contient une valeur qui n’a pas pu être lue, comme une date de candidature qui
  n’est pas une date. Elle est importée sans cette valeur.
- Un doublon est décoché au départ : importer deux fois la même feuille ne double donc pas votre liste.
- Une ligne sans intitulé de poste ne peut pas être importée.

Appuyez ensuite sur le bouton d’import. Chaque ligne est enregistrée séparément : un échec n’arrête donc pas les
autres. Un résumé liste les lignes en échec, avec la raison.

Les candidatures importées se trouvent dans la page [Candidatures](/fr/guide/applications), chacune avec une
chronologie construite à partir de sa date de candidature et de son statut.

## Comment ça marche {#how-it-works}

Les règles derrière l’import, pour quand une ligne n’a pas donné ce que vous attendiez.

### Limites de fichier et champs {#file-limits-and-fields}

<!-- covers APPS-IMP-4, APPS-IMP-5, APPS-IMP-6 -->

Un fichier peut faire jusqu’à 20 Mo et 5 000 lignes par feuille.

Les champs sont Intitulé du poste, Entreprise, URL de l’annonce, Date de candidature, Statut actuel, Lieu,
Rémunération, Description, Notes, Temps de travail, Mode de travail, Date de publication, Déplacements, Niveau
d’expérience et Origine.

### Comment les cellules sont lues {#how-cells-are-read}

<!-- covers APPS-IMP-8, APPS-IMP-11, APPS-IMP-31 -->

| Champ | Comment la cellule est lue |
| --- | --- |
| Dates | Une date sans année (« May 6 », « 5/3 », soit le 3 mai : le format est américain, mois d’abord) est la plus récente de ces dates qui ne soit pas postérieure à aujourd’hui |
| Rémunération | Les fourchettes, « k », les symboles et codes de devise, et les nombres seuls. Un nombre seul est considéré comme horaire ou annuel selon sa taille. Il devient le salaire de base de l’annonce |
| Temps de travail, Mode de travail | Le texte est rapproché des valeurs de l’application |
| Déplacements | « 25% », « up to 25% » et « 10-20% » (la valeur haute, 20). « none » et « no travel » donnent 0 |
| Niveau d’expérience | Les libellés comme « Senior », « Sr. » et « Entry level » deviennent les niveaux de l’application. Une valeur que l’application ne connaît pas (« Band 4 ») est gardée telle quelle |
| Origine | Une valeur qui nomme une suggestion du champ Origine, comme « Recommandation », est enregistrée comme cette suggestion. Tout autre texte est gardé tel quel |

Une valeur qui ne peut pas être lue est laissée vide, et la ligne porte un avertissement à l’étape de
vérification.

### Comment les liens d’annonces sont lus {#how-listing-links-are-read}

<!-- covers APPS-IMP-24..26, APPS-IMP-28 -->

L’import lit le lien de chaque ligne à laquelle manque une description, une rémunération, un mode de travail ou
une date de publication. Les demandes à un même site sont espacées de 2 secondes. Quand vous arrêtez la lecture,
les lignes non encore lues gardent les valeurs de la feuille. Un lien qui ne peut pas être lu n’empêche pas
l’import de sa ligne.

Les liens LinkedIn ne sont jamais lus, car les conditions d’utilisation de LinkedIn ne l’autorisent pas. Ces
lignes sont importées avec les valeurs de la feuille.

### Ce qu’envoient les aides de l’IA {#what-the-ai-helpers-send}

<!-- covers APPS-IMP-20..23 -->

Les deux aides utilisent le dernier modèle choisi pour l’interview par l’IA du journal. « Suggérer les
correspondances » envoie l’en-tête et les 20 premières lignes de données. « Réécrire les lignes avec l’IA »
envoie les lignes de la feuille. Une ligne qui, d’après l’IA, n’est pas une candidature ne peut pas être
importée. Consultez [Configuration de l’IA](/fr/guide/ai).

### Doublons et entreprises {#duplicates-and-companies}

<!-- covers APPS-IMP-14, APPS-IMP-15, APPS-IMP-17 -->

Une ligne est un doublon quand son lien, ou son entreprise et son intitulé pris ensemble, correspondent à une
candidature déjà présente dans la recherche d’emploi ou à une ligne précédente.

Un nom d’entreprise qui correspond à l’une de vos entreprises est rattaché à celle-ci. La comparaison ignore les
majuscules, la ponctuation et les suffixes juridiques comme « Inc ». Tout autre nom crée une seule nouvelle
entreprise, partagée par toutes les lignes qui le citent.

### La chronologie d’une candidature importée {#the-timeline-an-imported-application-gets}

<!-- covers APPS-IMP-16 -->

Chaque candidature importée commence par un événement « Enregistrée » daté du jour de la candidature, ou du
moment de l’import quand la ligne n’a pas de date. Une ligne qui a une date de candidature reçoit aussi un
événement « Envoyée » à cette date. Le statut actuel de la ligne suit sous la forme d’un événement ayant eu
lieu, sans date, sauf si l’événement « Enregistrée » ou « Envoyée » le représente déjà.
