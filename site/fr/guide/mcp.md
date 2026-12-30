---
title: Agents IA (MCP)
description: Connectez un agent IA comme Claude Code à two weeks par MCP, pour qu’il lise et mette à jour vos candidatures, votre journal et vos CV quand vous le lui demandez.
---

# Agents IA (MCP) {#ai-agents-mcp}

Si vous utilisez un agent IA, comme Claude Code, vous pouvez le laisser travailler directement sur votre
recherche d’emploi. Vous demandez avec vos propres mots, « ajoute ce poste et note que j’ai postulé » ou
« quelles candidatures n’ont pas eu de réponse depuis deux semaines ? », et l’agent lit et modifie two weeks
pour vous. La connexion utilise MCP, le Model Context Protocol, que la plupart des agents prennent en charge.

Ceci est distinct des [fonctionnalités d’IA](/fr/guide/ai) intégrées à l’application et ne dépend pas de
l’option « Fonctionnalités d’IA ». Celles-ci sont des outils que l’application lance pour vous. Ici, c’est un
agent que vous lancez qui utilise l’application.

## Avant de commencer {#before-you-start}

<!-- covers SET-120 -->

L’agent accède à two weeks par la commande `two-weeks` :
[activez donc la commande](/fr/guide/command-line#turn-the-command-on) d’abord. Vérifiez-la dans un nouveau
terminal :

```sh
two-weeks status
```

## Connecter votre agent {#connect-your-agent}

<!-- covers CLI-175 -->

Dans Claude Code, lancez ceci une fois dans un terminal :

```sh
claude mcp add two-weeks -- two-weeks mcp
```

Les autres agents et applications ont un fichier de réglages ou un formulaire pour les serveurs MCP. Ajoutez un
serveur nommé `two-weeks` qui lance la commande `two-weeks` avec le seul argument `mcp`. Dans le format JSON
que la plupart utilisent, cela donne :

```json
{
    "mcpServers": {
        "two-weeks": {
            "command": "two-weeks",
            "args": ["mcp"]
        }
    }
}
```

La documentation de votre agent indique où placer cela. Redémarrez ensuite l’agent pour qu’il prenne le serveur
en compte.

Vous ne lancez jamais `two-weeks mcp` vous-même. L’agent le démarre quand il en a besoin, et l’application n’a
pas à être ouverte : la première demande la démarre en arrière-plan sans fenêtre.

## Essayer {#try-it}

Demandez à l’agent quelque chose à quoi il ne peut répondre qu’à partir de vos données, par exemple :

- « Liste mes candidatures qui en sont à l’étape de l’entretien. »
- « Ajoute ce poste à two weeks et note que j’ai postulé aujourd’hui », avec le lien de l’annonce.
- « J’ai un entretien téléphonique avec Riverbend Health jeudi à 14 h. Inscris-le dans cette candidature. »
- « Lis mon journal et dis-moi quels postes n’ont pas encore de faits marquants. »

La première fois, l’agent vous demandera sans doute la permission d’utiliser chaque outil. Si la fenêtre est
ouverte, vous y voyez ses changements à mesure qu’il les fait.

## Vérifier ce que l’agent a changé {#review-what-the-agent-changed}

<!-- covers CLI-15, CLI-168, CLI-172 -->

Un agent peut mal comprendre une demande : relisez donc son travail comme vous le feriez pour celui de
n’importe qui. Ses changements apparaissent dans la fenêtre comme les vôtres.

Annuler dans la fenêtre (Ctrl+Z, ou Cmd+Z sur macOS) ne couvre pas les changements d’un agent. Une suppression
peut être récupérée pendant 30 jours : demandez à l’agent de la restaurer, ou lancez `two-weeks trash list`
dans un terminal, puis la commande affichée pour elle. Pour un CV ou une lettre de motivation, trouvez
son chemin avec `two-weeks docs deleted`, puis donnez-le à `two-weeks docs restore`. Consultez [Annuler une suppression](/fr/guide/command-line#undo-a-delete). Une
modification n’a pas d’annulation de ce genre : dans ce cas, dites à l’agent ce qu’il doit remettre. Les
documents gardent [leur historique](/fr/guide/resume-history).

## Comment ça marche {#how-it-works}

### Ce qu’un agent peut faire {#what-an-agent-can-do}

<!-- covers CLI-175, CLI-176, CLI-177 -->

Chaque commande de la [ligne de commande](/fr/guide/command-line#command-groups) qui lit ou change des données
est un outil pour l’agent, nommé d’après les mots de la commande reliés par `_` : `apps list` devient
`apps_list`, et `journal jobs edit` devient `journal_jobs_edit`. Un agent peut donc faire ce que fait la ligne
de commande : les candidatures et leurs chronologies, les entreprises, les contacts, le journal, les CV et
lettres de motivation, les paramètres et la récupération des suppressions. Les changements passent par les
mêmes vérifications que ceux faits dans la fenêtre.

`status`, `open` et `quit` ne sont pas des outils, et ce qui
[reste dans la fenêtre](/fr/guide/command-line#what-stays-in-the-window) est aussi hors de portée d’un agent.
Là où une commande lit du texte dans un fichier, l’agent donne le chemin d’un fichier.

### Ce que voit l’agent {#what-the-agent-sees}

La connexion entre l’agent et two weeks reste sur votre ordinateur. Ce que l’agent fait faire à l’application
peut quand même passer par Internet, comme dans la fenêtre : ajouter une candidature par son lien lit cette
page, par exemple, et les données d’utilisation sont envoyées sauf si vous les avez désactivées. L’agent demande des
données sur votre ordinateur et les reçoit. Elles sont ensuite traitées comme tout ce que vous confiez à cet
agent : ce qu’il lit part en général chez l’entreprise qui fait tourner son modèle. Cela peut inclure les noms
et coordonnées de vos contacts, vos montants de rémunération et vos notes. Si cela compte pour vous, utilisez
un agent qui fait tourner un modèle sur votre propre ordinateur, ou n’en connectez pas. La
[page de confidentialité](/privacy) liste ce qu’envoie l’application elle-même.

### Si l’agent ne trouve pas la commande {#if-the-agent-can-t-find-the-command}

Certaines applications ne cherchent pas dans les mêmes dossiers qu’un terminal, et signalent que `two-weeks`
est introuvable. Donnez-leur le chemin complet de la commande à la place de `two-weeks`. Dans un terminal,
`which two-weeks` l’affiche sous macOS et Linux, et `where.exe two-weeks` sous Windows.
