---
title: Configuration de l’IA
description: Comment activer les fonctionnalités d’IA, connecter un outil d’IA installé sur votre ordinateur, choisir des modèles, ajuster les prompts, et ce qu’envoie chaque fonctionnalité d’IA.
---

# Configuration de l’IA {#ai-setup}

Les fonctionnalités d’IA sont facultatives. two weeks n’a pas d’IA à lui. Il lance un outil d’IA installé sur
votre ordinateur et connecté à votre propre compte, ou un modèle qui tourne sur votre ordinateur : vous
choisissez donc l’outil et vous pouvez voir exactement ce qu’il reçoit. Cette page explique comment en connecter
un et l’essayer, puis présente les modèles, les prompts et ce qu’envoie chaque fonctionnalité.

## Activer les fonctionnalités d’IA {#turn-ai-features-on}

<!-- covers SET-6, ONB-8, SET-26 -->

La configuration initiale pose la question une fois, à sa dernière étape. Si vous l’avez ignorée à ce moment-là, ouvrez
[Paramètres](/fr/guide/settings) et activez « Fonctionnalités d’IA » dans le groupe IA.

Vous pouvez les désactiver à tout moment. Une fois l’option désactivée, tous les boutons et chats IA sont
masqués et le reste de l’application fonctionne comme avant.

## Choisir un fournisseur {#pick-a-provider}

<!-- covers ONB-13, ONB-14, SET-42 -->

Un fournisseur est l’outil d’IA que two weeks lance pour vous. Quatre outils en ligne de commande sont pris en
charge :

- Claude Code, d’Anthropic
- Codex, d’OpenAI
- GitHub Copilot, de GitHub
- Antigravity, de Google

Si vous utilisez déjà l’un d’eux, c’est presque terminé. Sinon :

1. Installez-en un en suivant les instructions de son éditeur. Chacun est un programme distinct qui fonctionne
   avec votre compte et votre abonnement chez cet éditeur : tout coût éventuel est donc une affaire entre vous
   et lui.
2. De retour dans Paramètres, regardez sous « Fournisseur d’IA ». Quand vous activez les fonctionnalités d’IA,
   l’application cherche les outils sur votre ordinateur et liste ceux qu’elle trouve. Si vous en avez installé
   un pendant que l’application était ouverte, cliquez sur « Vérifier à nouveau ».
3. Choisissez celui à utiliser.

Tous les fournisseurs prennent en charge toutes les fonctionnalités sauf une : la recherche sur l’entreprise
demande un fournisseur capable d’utiliser le web, c’est-à-dire tous sauf « Local model », et l’option
« Autoriser la recherche web » activée. [Ce que peut faire chaque fournisseur](#what-each-provider-can-do) donne
les détails.

### Utiliser plutôt un modèle local {#use-a-local-model-instead}

<!-- covers SET-42 -->

Si vous préférez que rien ne quitte votre ordinateur, choisissez « Local model » comme fournisseur. two weeks
lance alors des modèles sur votre propre ordinateur avec [Ollama](https://ollama.com). Le prompt ne quitte
jamais votre ordinateur et il n’y a pas de compte, mais la qualité et la rapidité des réponses dépendent du
modèle et de votre matériel.

Un serveur compatible avec l’API d’OpenAI, comme LM Studio, fonctionne aussi. Indiquez son adresse sous
« Adresse du serveur » dans Paramètres. Seule une adresse située sur votre ordinateur est acceptée.

## Se connecter à votre fournisseur {#sign-in-to-your-provider}

<!-- covers SET-66, ONB-17 -->

Le fournisseur doit être connecté à votre compte chez son éditeur. La façon de faire dépend de l’outil.

Pour Claude Code et Codex, two weeks peut lancer la connexion. Quand l’un d’eux n’est pas connecté, Paramètres
affiche « Claude Code n’est pas connecté » (ou « Codex n’est pas connecté ») sous « Fournisseur d’IA ».

1. Cliquez sur « Se connecter ».
2. Terminez dans votre navigateur. La page de connexion est celle de l’éditeur.
3. Pour Claude Code, collez le code dans l’application si la page en affiche un. Pour Codex, l’application
   détecte toute seule que vous avez terminé.

two weeks ne conserve pas ce code.

Pour GitHub Copilot et Antigravity, connectez-vous avec l’outil lui-même. Aucun des deux ne peut dire à
l’application s’il est connecté. Un modèle local ne demande aucune connexion.

## L’essayer {#try-it}

<!-- covers JRN-AI-1, JRN-IMP-1, APPS-ADD-16, RES-166 -->

Une fois un fournisseur choisi et connecté, des boutons d’IA apparaissent dans toute l’application. Trois bons
points de départ :

- Dans la page [Journal de carrière](/fr/guide/journal), cliquez sur « Importer depuis un CV » pour que l’IA
  remplisse votre parcours à partir d’un CV existant, ou sur « M’interviewer » sur un poste pour qu’elle vous
  interroge à son sujet et rédige les faits marquants.
- Quand vous [ajoutez une candidature](/fr/guide/applications), cliquez sur « Lire avec l’IA » pour remplir une
  annonce que la première lecture a mal comprise.
- Dans la page [Documents](/fr/guide/resumes), ouvrez le [chat IA](/fr/guide/resume-ai) sur un CV et demandez une
  modification.

L’IA n’enregistre jamais rien toute seule. Le brouillon d’une interview, les éléments importés dans le journal
et la recherche sur une entreprise attendent votre vérification, et les modifications qu’un chat propose pour un
document attendent que vous les acceptiez ou les refusiez.

Chaque fonctionnalité n’envoie à votre fournisseur que ce dont elle a besoin, et two weeks n’en reçoit jamais de
copie. [Ce qu’envoie chaque fonctionnalité](#what-each-feature-sends) en donne la liste.

## Choisir les modèles {#choose-models}

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

Vous n’avez rien à choisir : chaque fonctionnalité a un modèle par défaut. Changez-en quand vous voulez un autre
modèle de votre fournisseur pour un type de travail.

Il y a quatre choix, chacun partagé par des fonctionnalités proches :

| Fonctionnalités | Où choisir |
| :- | :- |
| Interview par l’IA, Importer depuis un CV, aide à l’import de feuille de calcul | Dans la fenêtre d’interview ou d’import |
| Chat du CV et chat des questions | Le bouton engrenage dans l’en-tête du chat |
| « Lire avec l’IA » | Paramètres, IA, « Modèle de lecture des annonces » |
| Recherche sur l’entreprise | Paramètres, IA, « Recherche sur l’entreprise » |

Certains modèles ont aussi un niveau de réflexion, de Faible à Max. Un niveau plus élevé laisse le modèle
réfléchir plus longtemps avant de répondre.

Chaque choix est mémorisé. Changer de fournisseur les ramène aux valeurs par défaut du nouveau fournisseur. [Les
modèles et leurs valeurs par défaut](#models-and-their-defaults) liste ce que propose chaque fournisseur.

## Ajuster les prompts {#adjust-the-prompts}

<!-- covers SET-59..64 -->

Chaque fonctionnalité d’IA suit des instructions rédigées par l’application. Si une fonctionnalité fait sans
cesse quelque chose qui vous gêne, comme employer une orthographe ou un ton qui vous déplaît, vous pouvez
ajuster ses instructions sous « Prompts » dans le groupe IA des Paramètres, une fonctionnalité à la fois. Il y
a deux façons de faire, et la première est celle à essayer.

Pour ajouter des notes, ouvrez la ligne d’une fonctionnalité et écrivez dans « Notes ». Dites-lui ce qu’elle
doit toujours savoir ou faire. Les notes sont ajoutées après les instructions de l’application. C’est le choix
le plus sûr, car la fonctionnalité continue de recevoir le prompt de l’application quand une mise à jour
l’améliore.

Pour remplacer le prompt, activez « Utiliser mon propre prompt » sous « Avancé » et modifiez le texte. La
fonctionnalité suit alors votre texte. Les règles d’écriture de l’application, vos notes et le format de réponse
nécessaire viennent toujours à la suite. Quand une mise à jour change le prompt de l’application, celle-ci vous
montre ce qui a changé et vous laisse prendre le nouveau texte ou garder le vôtre. « Revenir au prompt de
l’application » permet de revenir en arrière à tout moment.

## Réagir à une réponse qui a échoué {#fix-a-reply-that-failed}

<!-- covers SET-65, SET-67, SET-74 -->

La plupart des échecs disent quoi faire. Ces trois-là sont les plus courants :

| Ce que vous voyez | Ce qui s’est passé | Que faire |
| :- | :- | :- |
| Un message disant que le fournisseur n’est pas connecté | La connexion du fournisseur est absente ou a expiré. | Reconnectez-vous comme décrit plus haut, puis refaites ce que vous étiez en train de faire. |
| « L’IA n’a rien envoyé pendant 3 minutes » | L’application a cessé d’attendre une réponse bloquée. Une réponse de chat ou d’interview qui continue de produire du texte n’est pas interrompue. | Envoyez à nouveau votre message. |
| « L’IA a perdu le fil ; sa réponse a donc été écartée » | Chaque réponse doit commencer par un marqueur demandé par l’application, que vous ne voyez jamais. Une réponse qui ne l’a pas signifie en général que l’IA a perdu de vue ses instructions, souvent dans une très longue conversation : l’application n’en montre donc rien et n’applique aucune de ses modifications. | Réessayez. |

## Supprimer les anciennes conversations IA {#delete-old-ai-conversations}

<!-- covers SET-47, RES-212 -->

L’application conserve les conversations d’interview, ainsi que le chat de chaque document et de chaque question
de candidature, dans des fichiers sur votre ordinateur. C’est ainsi qu’un chat survit à la fermeture de son
onglet ou au redémarrage de l’application.

Pour faire le ménage, allez à « Données » dans Paramètres et cliquez sur « Supprimer les anciennes
conversations ». Toutes les conversations qui n’ont pas été mises à jour depuis 30 jours sont supprimées. Les
conversations qu’Antigravity garde dans son propre historique se gèrent dans Antigravity.

## Comment ça marche {#how-it-works}

### Où va un prompt {#where-a-prompt-goes}

<!-- covers SET-42 -->

two weeks transmet un prompt au fournisseur installé sur votre ordinateur, et celui-ci l’envoie à son éditeur :
Anthropic pour Claude Code, OpenAI pour Codex, GitHub pour GitHub Copilot, Google pour Antigravity. Cet envoi
est régi par votre contrat avec eux et par leur politique de confidentialité. two weeks n’en reçoit jamais de
copie. Un modèle local garde le prompt sur votre ordinateur.

Les fournisseurs d’IA peuvent aussi garder une copie de chaque conversation dans leur propre historique. Ce
qu’ils gardent dépend d’eux, et two weeks ne le connaît pas et ne le contrôle pas.

[Confidentialité](/privacy) explique en détail ce qui quitte votre ordinateur.

### Ce qu’envoie chaque fonctionnalité {#what-each-feature-sends}

<!-- covers JRN-AI-1, JRN-AI-12..14, JRN-IMP-1, JRN-IMP-8, APPS-ADD-16, APPS-ADD-29, APPS-IMP-20, APPS-IMP-21, CO-26, RES-166, RES-169, RES-184, RES-185 -->

| Fonctionnalité | Ce qu’elle fait | Ce qui est envoyé |
| :- | :- | :- |
| Interview par l’IA, dans la page [Journal de carrière](/fr/guide/journal) | Vous interroge sur un poste passé et rédige des faits marquants à partir de vos réponses. | Vos messages, ce poste et ses faits marquants et, du reste du journal, votre localisation, vos liens, formations, certifications, distinctions, faits marquants hors travail, notes et compétences. Jamais votre e-mail ni votre téléphone. |
| Importer depuis un CV, dans la page [Journal de carrière](/fr/guide/journal) | Lit un fichier de CV et propose des éléments de journal à vérifier. | Le texte du fichier de CV et votre journal enregistré, pour pouvoir fusionner avec l’existant. |
| « Lire avec l’IA », lors de l’[ajout d’une candidature](/fr/guide/applications) | Lit la page d’une annonce et remplit ses champs et ses compétences. | La page de l’annonce et les noms des compétences de votre journal. |
| Aide à l’[import de feuille de calcul](/fr/guide/spreadsheet-import) | Fait correspondre les colonnes de votre feuille aux champs, ou réécrit les lignes pour qu’elles s’y adaptent. | Le contenu de la feuille. Suggérer les correspondances envoie l’en-tête et les 20 premières lignes. |
| [Recherche sur l’entreprise](/fr/guide/companies) | Cherche une entreprise sur le web et propose des informations et des notes à vérifier. | Le nom de l’entreprise, son site web et les informations de son profil, ainsi que le lien d’avis et la note que vous avez enregistrés. Jamais vos notes personnelles ni vos candidatures. |
| [Chat du CV](/fr/guide/resume-ai) | Modifie un CV ou une lettre de motivation à votre demande. | Le document tel qu’il est dans l’éditeur, son fichier de style, les vérifications du CV activées, votre journal, votre modèle de CV par défaut et, pour un document associé à une candidature, l’annonce de ce poste. Claude Code peut aussi lire les autres documents du même dossier de CV. |
| [Chat des questions](/fr/guide/resume-ai) | Rédige ou modifie une réponse à une question de candidature. | La question et votre réponse actuelle, l’annonce de la candidature, ce que l’application sait de l’entreprise, et votre journal. |

La recherche sur l’entreprise est la seule fonctionnalité qui va sur le web, et seulement si « Autoriser la
recherche web » est activé. Votre fournisseur se renseigne sur l’entreprise et lit les pages trouvées : le moteur
de recherche et ces sites voient donc les requêtes. Claude Code et Antigravity peuvent chercher sur le web et
lire des pages, et rien d’autre : ni fichiers, ni commandes. Codex et GitHub Copilot ne peuvent pas être limités
aussi strictement.

### Ce que peut faire chaque fournisseur {#what-each-provider-can-do}

<!-- covers SET-42, SET-101, CO-26 -->

Les fournisseurs diffèrent sur un point qui compte ici : la recherche sur l’entreprise fonctionne avec tous les
fournisseurs sauf « Local model », qui ne peut pas utiliser le web.

Elle demande aussi « Autoriser la recherche web », dans le groupe IA des Paramètres. Cette option est désactivée
tant que vous ne l’activez pas, et ne vaut que pour cet ordinateur. Quand elle est désactivée, « Rechercher avec
l’IA », sur la page d’une entreprise, n’est pas cliquable et indique pourquoi, et l’onglet « Recherches » de la
page Entreprises est masqué.

Claude Code et Antigravity peuvent être limités aux seuls outils web. Codex et GitHub Copilot ne le peuvent pas,
et Paramètres vous en avertit quand vous utilisez l’un d’eux. GitHub Copilot peut ouvrir des pages web, mais pas
faire de recherche.

### Les modèles et leurs valeurs par défaut {#models-and-their-defaults}

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

Les modèles viennent de votre fournisseur. Claude Code propose Haiku, Sonnet et Opus. Codex et Antigravity
proposent les modèles qu’ils listent eux-mêmes. GitHub Copilot ne propose qu’Auto, qui laisse Copilot choisir le
modèle. Un modèle local propose les modèles installés sur son serveur.

| Fonctionnalités | Par défaut avec Claude Code |
| :- | :- |
| Interview par l’IA, Importer depuis un CV, aide à l’import de feuille de calcul | Sonnet, Faible |
| Chat du CV et chat des questions | Opus, Moyen |
| « Lire avec l’IA » | Haiku |
| Recherche sur l’entreprise | Haiku |
