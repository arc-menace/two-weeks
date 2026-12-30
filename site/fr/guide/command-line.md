---
title: Ligne de commande
description: Utilisez la commande two-weeks dans un terminal pour lister, ajouter et mettre à jour des candidatures, travailler sur votre journal et vos CV, annuler des suppressions et automatiser votre recherche d’emploi.
---

# Ligne de commande {#command-line}

two weeks est fourni avec une commande, `two-weeks`, qui fait dans un terminal l’essentiel de ce que fait la
fenêtre : lister et ajouter des candidatures, noter des entretiens et des offres, modifier votre journal,
rédiger et exporter des CV, et changer les paramètres. Elle s’adresse aux personnes qui aiment le terminal, et
aux scripts. Cette page met la commande en service, puis passe en revue les tâches pour lesquelles elle est le
plus utile. Pour laisser un agent IA l’utiliser à votre place, consultez [Agents IA (MCP)](/fr/guide/mcp).

## Activer la commande {#turn-the-command-on}

<!-- covers SET-120, SET-121, CLI-201..203 -->

La commande est fournie avec l’application installée. La façon dont elle arrive dans votre terminal dépend de
votre système.

Sous Windows, l’installation de l’application l’active. Ouvrez un nouveau terminal et elle est là.

Sous macOS, ouvrez les [Paramètres](/fr/guide/settings) et activez « Utiliser two-weeks dans un terminal » dans
le groupe « Ligne de commande ». macOS demande le mot de passe de votre Mac, parce que la commande est placée
dans un dossier système. L’application doit d’abord se trouver dans votre dossier Applications.

Sous Linux, le paquet deb ou rpm installe la commande avec l’application.

Après l’avoir activée, ouvrez un nouveau terminal. Un terminal déjà ouvert ne voit pas la commande. Vérifiez
ensuite qu’elle fonctionne :

```sh
two-weeks status
```

Elle indique si l’application est en cours d’exécution. « Not running. » ne pose aucun problème : la commande
démarre l’application d’elle-même quand elle en a besoin.

Sous Windows et macOS, « Nom court », dans le même groupe, donne à la commande un deuxième nom, plus court. Au
départ, c’est `tw` : `tw apps list` revient donc au même que `two-weeks apps list`. Un nom qu’un autre
programme de votre ordinateur utilise déjà n’est pas modifié.

## Lancer vos premières commandes {#run-your-first-commands}

<!-- covers CLI-1, CLI-6, CLI-16 -->

Listez les candidatures de votre recherche d’emploi actuelle :

```sh
two-weeks apps list
```

L’application n’a pas besoin d’être ouverte. Si elle est fermée, la commande la démarre en arrière-plan sans
fenêtre, le signale et affiche votre liste.

Toutes les commandes sont listées avec leurs options par :

```sh
two-weeks --help
```

Cette liste est longue. Ajoutez `--help` après un groupe ou une commande pour ne voir que cette partie, comme
dans `two-weeks apps --help` ou `two-weeks apps add --help`.

## Ajouter et mettre à jour des candidatures {#add-and-update-applications}

<!-- covers CLI-8, CLI-9, CLI-13, CLI-19 -->

Pour enregistrer un poste depuis son lien, comme le fait « Ajouter une candidature » dans la fenêtre :

```sh
two-weeks apps add --url https://example.com/jobs/123
```

L’application lit la page pour y trouver l’intitulé, l’entreprise et d’autres détails. Quand vous n’avez pas de
lien, ou que la page ne peut pas être lue, donnez les détails vous-même. `--applied` note en plus que vous avez
envoyé votre candidature :

```sh
two-weeks apps add --title "Staff Nurse" --company "Riverbend Health" --applied
```

Chaque commande qui ajoute ou liste quelque chose affiche un identifiant, comme `3f9a2c1e`. Vous désignez
ensuite une candidature aux commandes suivantes par son identifiant, et les 4 premiers caractères suffisent
quand aucun autre identifiant ne commence par eux.

Pour noter ce qui s’est passé ensuite, ajoutez une étape à la chronologie de la candidature. L’étape porte le
nom d’un de vos statuts dans les Paramètres :

```sh
two-weeks apps step 3f9a Entretien --date 2026-03-12 --time 14:00
```

`two-weeks apps show 3f9a` affiche la candidature avec sa chronologie. `apps edit` change ses détails,
`apps pay` règle la rémunération et `apps favorite` la met en favori.

## Retrouver des informations {#look-things-up}

<!-- covers CLI-6, CLI-7 -->

La plupart des groupes ont un `list` et un `show`. En voici quelques-uns utiles au quotidien :

```sh
two-weeks apps list --status Entretien
two-weeks companies show "Riverbend Health"
two-weeks contacts list
two-weeks journal jobs list
```

`apps list` accepte `--status` plusieurs fois, `--favorites` pour les seules candidatures en favori et `--all`
pour toutes les recherches d’emploi à la fois.

## Travailler sur les CV {#work-with-resumes}

<!-- covers CLI-181, CLI-183, CLI-186, CLI-187 -->

Vos CV et lettres de motivation sont des fichiers dans votre dossier de CV, et les commandes `docs` désignent
chacun par son chemin dans ce dossier. `docs list` affiche les chemins :

```sh
two-weeks docs list
two-weeks docs show "Riverbend Health/Resume"
two-weeks docs render "Riverbend Health/Resume" --out resume.pdf
```

`docs show` affiche le markdown d’un document, et `docs render` écrit son PDF, comme le fait « Enregistrer le
PDF sous… » dans la fenêtre. `docs check` lui applique les
[vérifications du CV](/fr/guide/resumes#check-a-resume-before-you-send-it). `docs write` remplace le markdown
d’un document par le contenu d’un fichier : c’est ainsi qu’un script ou un autre éditeur enregistre dans
l’application.

## Annuler une suppression {#undo-a-delete}

<!-- covers CLI-31, CLI-168, CLI-172 -->

Annuler dans la fenêtre (Ctrl+Z, ou Cmd+Z sur macOS) ne couvre pas ce que supprime la ligne de commande. Chaque
suppression affiche à la place sa propre annulation, une ligne qui commence par « Undo with: ». Lancez la
commande de cette ligne pour faire revenir ce qui a été supprimé.

Si vous n’avez plus cette ligne, listez ce qui peut encore être récupéré, avec la commande de chaque
élément :

```sh
two-weeks trash list
```

Une suppression peut être annulée pendant 30 jours. Une suppression qui en entraîne d’autres, comme celle d’une
candidature avec sa chronologie, ne s’exécute que si vous ajoutez `--yes`.

Les CV et lettres de motivation se récupèrent autrement. `docs delete` affiche une commande `docs restore`, et
`two-weeks docs deleted` liste les documents supprimés, absents de `trash list`. La restauration ramène la
dernière version enregistrée, mais ne la rattache pas à ses candidatures.

## L’utiliser dans des scripts {#use-it-in-scripts}

<!-- covers CLI-16 -->

Ajoutez `--json` à n’importe quelle commande pour obtenir sa réponse en JSON au lieu de texte :

```sh
two-weeks apps list --json
```

La réponse est un seul objet. `ok` vaut true ou false. Si c’est true, `data` contient le résultat. Si c’est
false, `error` contient un `kind` et un `message`. Un script peut aussi se fier au code de sortie, listé sous
[Codes de sortie](#exit-codes). Seule la réponse est écrite sur la sortie standard. Les notes, comme celle qui
signale le démarrage de l’application, vont sur la sortie d’erreur : rediriger la sortie vers un autre
programme est donc sans risque.

## Comment ça marche {#how-it-works}

### La commande et l’application {#the-command-and-the-app}

<!-- covers CLI-1, CLI-2, CLI-4, CLI-5, CLI-14, CLI-15 -->

La commande ne lit jamais vos données elle-même. Elle les demande à l’application : un changement fait en ligne
de commande passe donc par les mêmes vérifications qu’un changement fait dans la fenêtre, et une fenêtre
ouverte l’affiche aussitôt.

Quand l’application n’est pas en cours d’exécution, la commande la démarre sans fenêtre. Une application
démarrée ainsi se ferme d’elle-même après 15 minutes sans commande. Ces commandes la gèrent :

| Commande | Ce qu’elle fait |
| :- | :- |
| `two-weeks status` | Indique si l’application est en cours d’exécution. Ne la démarre jamais. |
| `two-weeks open` | Ouvre la fenêtre, en démarrant l’application si nécessaire. |
| `two-weeks quit` | Quitte l’application. |

Ajouter `--ui` à toute autre commande ouvre la fenêtre une fois la commande exécutée.

### Identifiants et noms {#ids-and-names}

<!-- covers CLI-13 -->

Les listes affichent les 8 premiers caractères de chaque identifiant. Une commande accepte l’identifiant
entier ou n’importe quel début d’au moins 4 caractères qui ne correspond qu’à un seul élément. Les
entreprises, les contacts, les recherches d’emploi et les statuts peuvent aussi être donnés par leur nom,
entre guillemets droits quand le nom contient une espace. Pour associer un contact avec `apps contacts` ou
`journal refs`, il faut son identifiant.

Dans une commande qui modifie, une option que vous omettez laisse ce champ tel quel, et une option à valeur
vide, comme `--location ""`, l’efface. Un champ obligatoire, comme l’intitulé du poste, ne peut pas être effacé.

### Groupes de commandes {#command-groups}

| Groupe | Ce sur quoi il travaille |
| :- | :- |
| `apps`, `steps` | Les candidatures, leurs chronologies, la rémunération, les contacts, les pour et contre, les questions et les documents |
| `searches` | Les recherches d’emploi |
| `companies`, `contacts` | Les entreprises, leurs bureaux et les personnes |
| `journal` | Votre profil, vos postes, faits marquants, formations, certifications, distinctions, compétences et références |
| `docs` | Les CV et lettres de motivation : les fichiers, leur historique, leur apparence et les dossiers de CV |
| `settings`, `statuses`, `rules` | Les paramètres, votre liste de statuts et les pour et contre automatiques |
| `prompts` | Les prompts et les notes des fonctionnalités d’IA |
| `restore`, `trash` | La récupération de ce qui a été supprimé |

### Codes de sortie {#exit-codes}

<!-- covers CLI-16 -->

| Code | Signification |
| :- | :- |
| 0 | La commande a réussi. |
| 1 | La commande a échoué, par exemple parce que l’application a refusé une valeur. |
| 2 | La commande a été mal saisie : une commande ou une option inconnue, ou une valeur manquante. |
| 3 | L’application n’a pas pu être jointe ou démarrée. |

### Ce qui reste dans la fenêtre {#what-stays-in-the-window}

Quelques actions n’ont pas de commande : choisir un fichier de logo ou de photo,
[importer une feuille de calcul](/fr/guide/spreadsheet-import), l’interview par l’IA et les autres chats IA. Utilisez la fenêtre pour
celles-là. `two-weeks open` vous y amène.
