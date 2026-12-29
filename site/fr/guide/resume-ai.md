---
title: Chat IA de la page Documents
description: Demandez à une IA d’adapter un CV à un poste, d’en créer un depuis votre journal, de modifier un document ou de rédiger une réponse à une question de candidature, puis vérifiez ce qu’elle a fait.
---

# Chat IA de la page Documents {#ai-chat-on-the-documents-page}

Quand les fonctionnalités d’IA sont activées, chaque document et chaque question de candidature de la page
Documents a un chat. Vous demandez un changement, et l’IA propose des modifications du document, que vous
acceptez ou refusez.

Le chat utilise l’outil d’IA que vous avez configuré. Pour en choisir et en installer un, consultez
[Configuration de l’IA](/fr/guide/ai).

## Adapter un CV à un poste {#tailor-a-resume-to-a-job}

<!-- covers RES-166, RES-169, RES-173, RES-176, RES-361 -->

L’usage le plus courant est d’ajuster un CV à une annonce. Partez d’un CV associé à une candidature, pour que
l’IA dispose de l’annonce du poste.

1. Ouvrez le CV et cliquez sur le bouton baguette magique (« Chat IA ») dans l’en-tête de son onglet markdown.
   Le chat s’ouvre sous l’éditeur.
2. Cliquez sur « Adapter le CV ». Cela démarre une nouvelle conversation avec le message « Tailor my resume to
   this job », envoyé en anglais.
3. Attendez pendant qu’elle travaille. Elle modifie le CV, le raccourcit s’il dépasse votre limite de pages,
   puis compare ses affirmations à votre journal.
4. Parcourez les modifications proposées et acceptez celles que vous voulez. Consultez [Vérifier les
   modifications](#review-the-edits).
5. Lisez la fiche « Vérification des affirmations » sous la conversation et corrigez ce qu’elle a signalé.
   Consultez [Comparer les affirmations à votre journal](#check-claims-against-your-journal).

L’IA puise dans votre [journal](/fr/guide/journal) en plus du document : elle peut donc faire remonter un fait
marquant que le CV avait laissé de côté. C’est la raison de tenir un journal détaillé. [Ce que reçoit
l’IA](#what-the-ai-is-given) donne la liste complète.

## Créer un nouveau CV depuis votre journal {#build-a-new-resume-from-your-journal}

<!-- covers RES-235..237, RES-350 -->

L’IA peut aussi rédiger un CV à partir de votre journal, au lieu de modifier un CV existant.

1. Cliquez sur le + d’« Autres documents », ou ouvrez le menu d’actions d’une candidature, et choisissez
   « Nouveau CV avec l’IA… ».
2. Choisissez un modèle ou un autre CV de départ, puis réglez le poste visé et la limite de pages.
3. Sous « Description du poste », choisissez une candidature ou collez une annonce. « Aucune » convient aussi.
4. Décochez les expériences que vous voulez laisser de côté, et cliquez sur « Créer le CV ».

L’application crée le document et l’IA le remplit, directement dans l’éditeur. Relisez-le, puis enregistrez-le
pour le garder, ou cliquez sur « Abandonner » pour supprimer le document.

## Demander tout autre changement {#ask-for-any-other-change}

<!-- covers RES-166, RES-171, RES-174, RES-176 -->

Vous pouvez aussi saisir votre propre demande, ou une question sur le document, et appuyer sur Entrée. « Réduis
ce CV à une page » et « Mon résumé est-il trop long ? » fonctionnent tous les deux.

Pendant que l’IA répond, l’éditeur est en lecture seule. « Arrêter » met fin à la réponse et garde ce qu’elle
avait écrit jusque-là. Si une réponse se termine pendant que vous êtes dans une autre fenêtre, un point sur
l’onglet du document vous l’indique.

L’IA peut aussi modifier le style du document. Une modification du style attend votre vérification dans l’onglet
Style du document, et le PDF montre le nouveau style une fois que vous l’avez acceptée.

## Vérifier les modifications {#review-the-edits}

<!-- covers RES-171, RES-172, RES-351..356, RES-371 -->

Quand une réponse se termine, ses modifications s’affichent à la place de l’éditeur sous forme de comparaison :
les lignes retirées en rouge, les lignes ajoutées en vert. L’aperçu PDF montre à quoi ressemblerait le document
avec elles.

- « Accepter » place une modification dans le document et l’enregistre.
- « Refuser » laisse cette partie telle quelle.
- « Tout accepter » et « Tout refuser » s’appliquent à tout ce que la réponse a changé, style compris.

Vous pouvez aussi envoyer un autre message pendant que des modifications attendent, et l’IA les affine. Pour
revenir sur une modification acceptée, utilisez l’annulation de l’éditeur (Ctrl+Z, ou Cmd+Z sur macOS), puis
enregistrez.

Si vous préférez que les modifications aillent directement dans l’éditeur, cliquez sur le bouton engrenage
(« Paramètres du chat IA ») et désactivez « Vérifier les modifications de l’IA avant qu’elles ne changent le
document ». Les modifications arrivent alors non enregistrées, comme votre propre saisie, et « Annuler les
modifications », sous une réponse, remet le document dans l’état où il était avant cette réponse. Ce bouton ne
fonctionne que tant que rien n’a changé depuis.

L’application contrôle aussi le travail de l’IA pour vous, et lui fait corriger ce qu’elle a cassé. Consultez
[Comment les modifications sont contrôlées](#how-edits-are-checked).

## Comparer les affirmations à votre journal {#check-claims-against-your-journal}

<!-- covers RES-227..231 -->

Une IA peut exagérer ce que vous avez fait. La vérification des affirmations compare le document à votre journal
et à votre CV principal, et liste chaque affirmation qu’ils n’étayent pas. Elle s’exécute à la fin d’« Adapter
le CV », et « Vérifier les affirmations », dans l’en-tête du chat, la lance sur n’importe quel CV ou lettre de
motivation.

Chaque affirmation listée porte la mention « Absent de votre journal » ou « En dit plus que votre journal »,
avec la raison. Corrigez celles qui sont fausses. Quand une affirmation est vraie et que seul le détail manque
au journal, la fiche peut vous poser une question. Répondez, cliquez sur « Envoyer les réponses », et elle
propose des modifications du journal que vous vérifiez et enregistrez.

Cette vérification est elle aussi faite par une IA : relisez donc vous-même le CV avant de l’envoyer.

## Rédiger des réponses aux questions de candidature {#draft-answers-to-application-questions}

<!-- covers RES-184, RES-185, RES-187 -->

Un [onglet de question](/fr/guide/resumes#answer-application-questions) a le même chat, avec les mêmes réglages de
modèle. Cliquez sur « Rédiger une réponse » pour démarrer une nouvelle conversation avec le message « Draft an
answer to this question. », envoyé en anglais. Vous pouvez aussi saisir votre propre demande, comme un
changement de la réponse que vous avez.

L’IA écrit la réponse entière dans le champ « Réponse », et celle-ci s’enregistre toute seule, comme quand vous
écrivez. « Annuler les modifications », sous la réponse de l’IA, remet la réponse que vous aviez avant, tant
que vous ne l’avez pas changée depuis.

## Choisir un modèle et gérer les conversations {#pick-a-model-and-manage-conversations}

<!-- covers RES-168, RES-173, RES-212 -->

Le bouton engrenage (« Paramètres du chat IA ») sert à choisir le modèle et son niveau de réflexion. Un nouveau
choix s’applique à partir de votre prochain message.

Chaque document a sa propre conversation, et elle est toujours là quand vous revenez au document. Quand une
conversation s’est égarée, cliquez sur « Nouveau chat » pour recommencer. Le document reste tel quel.

## Comment ça marche {#how-it-works}

Les règles derrière cette page, pour quand vous voulez savoir pourquoi l’application a fait ce qu’elle a fait.

### Ce que reçoit l’IA {#what-the-ai-is-given}

<!-- covers RES-169, RES-177, RES-178, RES-186, RES-227, RES-236, RES-238 -->

Votre premier message sur un document démarre une session, et l’IA reçoit :

- le texte du document tel qu’il est dans l’éditeur, modifications non enregistrées comprises
- le fichier de style du document
- votre journal
- votre modèle de CV par défaut, en tant que CV principal
- l’annonce du poste, quand le document est associé à une candidature
- les vérifications du CV activées dans [Paramètres](/fr/guide/settings) : la limite de pages, la taille limite du
  fichier et, si « Images et tableaux » est activé, la consigne de mettre en page sans tableau

Avec Claude Code comme fournisseur, l’IA peut aussi lire les autres documents du même dossier de CV. Elle ne
modifie que celui que vous avez ouvert.

« Vérifier les affirmations » envoie le document, votre journal et votre CV principal. « Nouveau CV avec
l’IA… » n’envoie, parmi les postes de votre journal, que les expériences que vous avez laissées cochées.

Les modifications que vous faites entre deux messages parviennent à l’IA avec votre prochain message : elle
travaille donc toujours sur le document tel qu’il est à ce moment.

Pour une question, l’IA reçoit la question, sa limite de caractères, votre réponse actuelle, l’annonce de la
candidature, ce que l’application sait de l’entreprise (et de l’agence qui a publié l’annonce, s’il y en a une)
et votre journal.

L’IA est un outil qui tourne sur votre ordinateur, connecté à votre propre compte. Tout ce que citent ces listes
passe par cet outil jusqu’au fournisseur que vous avez choisi, et two weeks n’en reçoit jamais de copie.
Consultez [Confidentialité](/privacy).

### Comment les modifications sont contrôlées {#how-edits-are-checked}

<!-- covers RES-177, RES-178, RES-179, RES-188 -->

Après une réponse qui a fait des modifications, l’application génère le résultat et le contrôle. Si les
modifications ont cassé la génération, fait dépasser au PDF votre limite de pages ou de taille, ajouté un
tableau alors que la vérification « Images et tableaux » est activée, ou répété un titre, l’application le
signale à l’IA, qui a droit à deux essais au plus pour corriger. Les problèmes restants s’affichent en rouge
avec « Des problèmes subsistent après les modifications. »

Une réponse qui dépasse la limite de caractères d’une question est renvoyée à l’IA pour qu’elle la raccourcisse,
deux fois au plus. Si elle dépasse encore, le chat indique de combien de caractères.

### Quand des modifications ne sont pas appliquées {#when-edits-are-not-made}

<!-- covers RES-181 -->

« Certaines modifications n’ont pas pu être appliquées. » signifie que l’IA a désigné un texte que
l’application n’a pas trouvé dans le document. Les modifications appliquées sont conservées. « L’IA a perdu le
fil ; sa réponse a donc été écartée » signifie que la réponse n’a pas suivi les instructions de l’application.
Envoyez un autre message pour continuer.

### Ce que garde une conversation {#what-a-conversation-keeps}

<!-- covers RES-168, RES-173, RES-212 -->

La conversation d’un document est conservée quand vous fermez le chat, fermez l’onglet ou redémarrez
l’application, et votre prochain message la poursuit. Renommer ou déplacer le document la conserve. « Adapter
le CV » et « Rédiger une réponse » repartent de zéro avant d’envoyer leur message, comme le fait « Nouveau
chat ».

Le modèle et le niveau de réflexion sont propres au chat de la page Documents, distincts de ceux de l’interview
du journal.
