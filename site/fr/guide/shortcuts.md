---
title: Raccourcis clavier et annulation
description: Les raccourcis clavier par défaut, comment les changer, et ce que peuvent annuler et rétablir les commandes Annuler et Rétablir.
---

# Raccourcis clavier et annulation {#keyboard-shortcuts-and-undo}

Utilisez cette page pour chercher une touche, en changer une qui contrarie vos habitudes, ou savoir si une
erreur peut être annulée. Chaque raccourci a une valeur par défaut que vous pouvez changer dans Paramètres.

Sur cette page, Mod désigne Ctrl sous Windows et Linux, et Cmd sur macOS.

## Chercher un raccourci {#look-up-a-shortcut}

<!-- covers KEY-1, KEY-3, KEY-6 -->

Un raccourci ne fonctionne que sur sa propre page, et jamais quand une fenêtre de dialogue est ouverte.

**Partout**

| Action | Windows et Linux | macOS |
| --- | --- | --- |
| Page précédente | Alt+← | Cmd+[ |
| Page suivante | Alt+→ | Cmd+] |
| Annuler | Ctrl+Z | Cmd+Z |
| Rétablir | Ctrl+Maj+Z | Cmd+Maj+Z |

**Candidatures**

| Action | Windows et Linux | macOS |
| --- | --- | --- |
| Ajouter une candidature | Ctrl+N | Cmd+N |
| Rechercher des candidatures | Ctrl+F | Cmd+F |
| Enregistrer la candidature | Ctrl+S | Cmd+S |
| Placer l’événement plus tôt dans la chronologie (avec un événement sélectionné au clavier) | Ctrl+Maj+← | Cmd+Maj+← |
| Placer l’événement plus tard dans la chronologie (avec un événement sélectionné au clavier) | Ctrl+Maj+→ | Cmd+Maj+→ |

**Documents**

| Action | Windows et Linux | macOS |
| --- | --- | --- |
| Enregistrer le document | Ctrl+S | Cmd+S |
| Gras | Ctrl+B | Cmd+B |
| Italique | Ctrl+I | Cmd+I |
| Insérer un lien | Ctrl+K | Cmd+K |

**Onglets, à la fois dans la page Candidatures et dans la page Documents**

| Action | Windows et Linux | macOS |
| --- | --- | --- |
| Fermer l’onglet | Ctrl+W | Cmd+W |
| Onglet suivant | Ctrl+Page suiv. | Ctrl+Page suiv. |
| Onglet précédent | Ctrl+Page préc. | Ctrl+Page préc. |
| Dernier onglet utilisé du groupe | Ctrl+Tab | Ctrl+Tab |
| Onglet du groupe utilisé le moins récemment | Ctrl+Maj+Tab | Ctrl+Maj+Tab |
| Déplacer l’onglet vers la gauche | Ctrl+Maj+Page préc. | Ctrl+Maj+Page préc. |
| Déplacer l’onglet vers la droite | Ctrl+Maj+Page suiv. | Ctrl+Maj+Page suiv. |
| Aller à l’onglet 1 à 9 | Alt+1 à Alt+9 | Ctrl+1 à Ctrl+9 |
| Aller au dernier onglet | Alt+0 | Ctrl+0 |
| Aller au volet 1 à 3 | Ctrl+1 à Ctrl+3 | Cmd+1 à Cmd+3 |

## Passer d’un onglet à l’autre au clavier {#move-between-tabs-from-the-keyboard}

<!-- covers KEY-1, KEY-3 -->

Quand plusieurs candidatures ou documents sont ouverts, les touches d’onglets évitent d’aller chercher la
souris.

Pour revenir à l’onglet que vous venez de quitter, maintenez Ctrl enfoncé et appuyez sur Tab. Gardez Ctrl
enfoncé et appuyez de nouveau sur Tab pour reculer d’un onglet à chaque fois, en commençant par le plus
récemment utilisé. Relâcher les touches de modification met fin au parcours. Ctrl+Maj+Tab va dans l’autre sens.

Pour parcourir les onglets dans l’ordre où ils apparaissent à l’écran, utilisez « Onglet suivant » et « Onglet
précédent ». Ils traversent les groupes et les volets et reprennent à l’autre bout une fois arrivés à la fin.
« Aller à l’onglet » et « Aller au dernier onglet » agissent sur le groupe actif.

## Changer un raccourci {#change-a-shortcut}

<!-- covers SET-15..18, KEY-5 -->

Si une touche par défaut entre en conflit avec un autre programme, ou si vous avez l’habitude d’une autre,
attribuez la vôtre.

1. Ouvrez le groupe « Raccourcis clavier » dans [Paramètres](/fr/guide/settings).
2. Cliquez sur « Attribuer » pour l’action.
3. Appuyez sur la nouvelle combinaison, puis cliquez sur « Enregistrer ».

« Réinitialiser » ramène une action à sa valeur par défaut, et « Tout réinitialiser » ramène toutes les
actions.

Si la touche choisie est déjà utilisée par une action avec laquelle elle entre en conflit, la fenêtre vous
avertit. Enregistrer quand même laisse cette autre action « Non attribué » : donnez-lui donc aussi une nouvelle
touche. [Quelles touches peuvent être attribuées](#which-keys-can-be-mapped) liste ce qui est refusé.

## Annuler et rétablir {#undo-and-redo}

<!-- covers UNDO-1, UNDO-6, UNDO-7 -->

Vous avez supprimé la mauvaise candidature, ou fermé un onglet dont vous aviez besoin ? Appuyez sur Mod+Z pour
annuler le dernier changement de la page actuelle, et sur Mod+Maj+Z pour le rétablir. Annuler une suppression
fait revenir tout ce qu’elle avait emporté.

Chaque appui affiche brièvement une petite icône. Si l’icône est grise et tremble, le changement ne peut plus
être annulé, parce que l’élément n’existe plus ou a changé depuis. Ce changement est retiré de l’historique.

Dans un champ de texte, Mod+Z est l’annulation propre au champ et revient sur votre saisie.

L’annulation porte sur la création et la suppression d’éléments. Elle ne porte pas sur les modifications
enregistrées avec le bouton « Enregistrer » d’un formulaire. [Ce que vous pouvez annuler](#what-you-can-undo)
et [Ce que vous ne pouvez pas annuler](#what-you-can-t-undo) donnent les listes complètes.

## Comment ça marche {#how-it-works}

### Quand un raccourci fonctionne {#when-a-shortcut-runs}

<!-- covers KEY-1, KEY-3, KEY-6 -->

Page précédente, Page suivante, Annuler, Rétablir et Ajouter une candidature attendent tant que vous écrivez
dans un champ de texte. Les autres fonctionnent quand même.

Les lettres, les chiffres et la ponctuation sont lus d’après leur touche physique : Maj et la touche Option de
macOS ne changent donc pas le raccourci que déclenche une touche.

### Quelles touches peuvent être attribuées {#which-keys-can-be-mapped}

<!-- covers SET-15..18, KEY-5, KEY-6 -->

Certaines touches sont refusées :

- Une combinaison doit comprendre Ctrl, Cmd ou Alt, sauf si la touche est une touche de fonction (F1, F2, etc.).
  Maj seule ne suffit pas.
- Les combinaisons pour copier, coller, couper, annuler, rétablir et tout sélectionner sont réservées à
  l’édition.

Deux actions de pages différentes peuvent partager une touche : c’est pourquoi « Enregistrer la candidature »
et « Enregistrer le document » utilisent tous deux Mod+S. Une action sous « Partout » ou sous « Onglets
(candidatures et CV) » ne peut partager sa touche avec aucune autre action.

Quand une nouvelle version de two weeks change une touche par défaut, vous recevez la nouvelle, sauf si vous
aviez vous-même changé celle de cette action.

### Comment est conservé l’historique d’annulation {#how-the-undo-history-is-kept}

<!-- covers UNDO-1, UNDO-6 -->

Chaque page a son propre historique, et la page Candidatures en a un par recherche d’emploi. L’historique dure
jusqu’à ce que vous quittiez l’application.

Un changement que l’application fait en plusieurs parties compte pour une seule annulation. Ajouter une
candidature avec une nouvelle entreprise est une seule annulation, tout comme fermer plusieurs onglets d’un
coup.

### Ce que vous pouvez annuler {#what-you-can-undo}

<!-- covers UNDO-2, UNDO-4, UNDO-5, UNDO-8, UNDO-9, SET-28 -->

- La création ou la suppression d’une candidature, d’un événement de chronologie, d’un pour ou d’un contre,
  d’une entreprise, d’une expérience professionnelle, d’un fait marquant, d’un contact ou d’une référence.
- La suppression d’une recherche d’emploi, d’un statut ou d’une règle de pour et contre automatique dans
  Paramètres, et « Réinitialiser les valeurs par défaut » sur la liste des statuts.
- La fermeture, l’épinglage et le désépinglage d’onglets.
- La création, le déplacement ou la suppression d’un dossier dans le panneau Documents de la page Documents, et
  le glissement d’un élément dans l’un d’eux.
- Le retrait de la rémunération d’une annonce ou d’un événement.

Une recherche d’emploi supprimée revient avec ses candidatures, et un statut ou une règle supprimés reprennent
leur ancienne place dans la liste.

### Ce que vous ne pouvez pas annuler {#what-you-can-t-undo}

<!-- covers UNDO-3, BG-7 -->

- Les modifications enregistrées avec le bouton « Enregistrer » d’un formulaire. Font exception
  l’enregistrement d’un nouveau contact et le retrait d’une rémunération, qui peuvent être annulés.
- Les changements dans Paramètres, autres que ceux cités plus haut.
- Une entreprise ou un contact créés depuis un sélecteur à l’intérieur d’un autre formulaire.
- L’épinglage automatique d’un onglet quand vous le modifiez.

Au démarrage de l’application, tout ce qui a été supprimé il y a plus de 30 jours est effacé définitivement,
avec ce que cette suppression avait emporté.
