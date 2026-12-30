// The site's French text. en.ts says how a catalog is written and what each entry is for.
import type { Catalog } from './en'

const fr: Catalog = {
    site: {
        description:
            'Une application de bureau gratuite et open source pour votre recherche d’emploi : suivez vos candidatures, créez vos CV et renseignez-vous sur les entreprises. Sans compte, sans abonnement, et l’IA est facultative.',
        shareImage:
            'Suivez vos pistes, créez vos CV, changez de job avec two weeks. Application gratuite et open source de recherche d’emploi.',
        inEnglish: '(en anglais)',
        aiTranslated: 'Cette page a été traduite par une IA et peut contenir des erreurs.',
        table: 'Tableau',
    },

    layout: {
        skipToContent: 'Aller au contenu',
        mainNav: 'Navigation principale',
        footerNav: 'Pied de page',
        download: 'Télécharger',
        docs: 'Docs',
        faq: 'FAQ',
        menu: 'Menu',
        language: 'Langue',
        darkTheme: 'Passer au thème sombre',
        lightTheme: 'Passer au thème clair',
        privacy: 'Confidentialité',
        license: 'Licence',
        support: 'Soutenir two weeks',
    },

    notFound: {
        title: 'Page introuvable',
        body: 'Il n’y a rien à cette adresse. <a>Aller à la page d’accueil</a>.',
    },

    search: {
        button: 'Rechercher',
        title: 'Rechercher dans la documentation',
        close: 'Fermer',
        results: 'Résultats',
        loading: 'Chargement…',
        failed: 'La recherche n’a pas pu se charger. Vérifiez votre connexion, puis rechargez la page.',
        none: ({ query }) => `Aucun résultat pour « ${query} ».`,
        found: ({ count }) => (count === 1 ? '1 résultat' : `${count} résultats`),
    },

    guide: {
        docs: 'Documentation',
        onThisPage: 'Sur cette page',
        pages: 'Pages',
        previous: 'Précédent',
        next: 'Suivant',
        groups: {
            start: 'Pour commencer',
            walkthroughs: 'Guides pas à pas',
            search: 'Votre recherche d’emploi',
            work: 'Parcours et CV',
            app: 'L’application',
            automate: 'Ligne de commande et agents',
        },
        page: {
            index: {
                text: 'Vue d’ensemble',
                summary: 'Toutes les pages de la documentation.',
            },
            'getting-started': {
                text: 'Premiers pas',
                summary:
                    'La configuration initiale, la visite, vos repères dans l’application et l’endroit où vivent vos données.',
            },
            'first-application': {
                text: 'Suivre votre première candidature',
                summary:
                    'Enregistrez un poste depuis son lien, notez l’envoi de votre candidature et suivez-la jusqu’au bout.',
            },
            'tailored-resume': {
                text: 'Envoyer un CV adapté',
                summary:
                    'Remplissez votre journal, rédigez un CV pour un poste, vérifiez-le et exportez le PDF.',
            },
            'interview-to-offer': {
                text: 'De l’entretien à l’offre',
                summary:
                    'Planifiez les entretiens, relancez, notez une offre et une contre-offre, puis décidez.',
            },
            'work-search-log': {
                text: 'Tenir un relevé de recherche d’emploi',
                summary:
                    'Notez vos recherches semaine par semaine et enregistrez le rapport pour une demande d’allocations chômage.',
            },
            home: {
                text: 'Accueil',
                summary:
                    'Commencez votre journée ici : votre objectif, la semaine à venir et ce qui attend une réponse de votre part.',
            },
            applications: {
                text: 'Candidatures',
                summary:
                    'Ajoutez une candidature depuis un lien, puis retrouvez, triez et comparez-les toutes.',
            },
            'spreadsheet-import': {
                text: 'Importer une feuille de calcul',
                summary: 'Récupérez les candidatures que vous suiviez ailleurs.',
            },
            'application-details': {
                text: 'Détails d’une candidature',
                summary:
                    'La chronologie, les personnes, les pour et contre, les documents et les questions d’une candidature.',
            },
            companies: {
                text: 'Entreprises',
                summary:
                    'Une page par entreprise : son logo, les informations publiques que trouve l’application, les contacts et les recherches.',
            },
            journal: {
                text: 'Journal de carrière',
                summary:
                    'Vos postes, faits marquants, formations, compétences et références, et l’interview par l’IA.',
            },
            resumes: {
                text: 'CV et lettres de motivation',
                summary:
                    'Rédigez CV et lettres de motivation, prévisualisez-les et exportez un PDF.',
            },
            'resume-markdown': {
                text: 'Markdown et styles',
                summary: 'Comment un document est écrit, mis en forme et réutilisé comme modèle.',
            },
            'resume-styling': {
                text: 'Styles personnalisés',
                summary:
                    'Pour aller plus loin : modifier le fichier de style, écrire le vôtre, et ce qui est possible.',
            },
            'resume-history': {
                text: 'Historique des versions',
                summary: 'Les versions antérieures, comment en restaurer une, et la copie envoyée.',
            },
            'resume-ai': {
                text: 'Chat IA',
                summary:
                    'Demandez à l’IA de modifier un document ou de répondre à une question de candidature.',
            },
            ai: {
                text: 'Configuration de l’IA',
                summary:
                    'Les fournisseurs d’IA compatibles avec two weeks et ce qu’envoie chaque fonctionnalité. L’IA est facultative.',
            },
            settings: {
                text: 'Paramètres',
                summary:
                    'Recherches d’emploi, statuts, objectifs, candidatures sans réponse, calendriers et le reste.',
            },
            shortcuts: {
                text: 'Raccourcis et annulation',
                summary:
                    'Les raccourcis par défaut, comment les changer, et ce qui peut être annulé.',
            },
            'command-line': {
                text: 'Ligne de commande',
                summary:
                    'La commande two-weeks : ajoutez et mettez à jour des candidatures, exportez des CV et automatisez votre recherche depuis un terminal.',
            },
            mcp: {
                text: 'Agents IA (MCP)',
                summary:
                    'Connectez un agent IA comme Claude Code pour qu’il lise et mette à jour votre recherche d’emploi.',
            },
        },
    },

    download: {
        pageTitle: 'Télécharger',
        pageDescription: 'Téléchargez two weeks pour macOS, Windows ou Linux.',
        title: 'Télécharger two weeks',
        release: ({ version, date }) => `Version ${version}, publiée le ${date}`,
        megabytes: ({ size }) => `${size} Mo`,
        forPlatform: ({ platform }) => `Télécharger pour ${platform}`,
        installer: ({ installer }) => `Télécharger ${installer}`,
        next: 'Étape suivante',
        command: 'Commande d’installation',
        all: 'Toutes les plateformes',
        releaseNotes: 'Notes de version',
        allReleases: 'Toutes les versions sur GitHub',
        installers: {
            mac: {
                detail: 'Puce Apple et Intel',
                nextStep:
                    'Ouvrez le fichier .dmg téléchargé et faites glisser two weeks dans Applications.',
            },
            windows: {
                detail: 'Windows 10 et versions ultérieures',
                nextStep:
                    'Lancez le programme d’installation. Si Windows SmartScreen le bloque, choisissez « Informations complémentaires », puis « Exécuter quand même ».',
            },
            deb: {
                detail: 'Debian, Ubuntu et similaires',
                nextStep: 'Installez-le depuis le dossier où vous l’avez enregistré :',
            },
            rpm: {
                detail: 'Fedora, RHEL et similaires',
                nextStep: 'Installez-le depuis le dossier où vous l’avez enregistré :',
            },
        },
        send: {
            body: ({ address }) =>
                `two weeks est une application de bureau pour macOS, Windows et Linux. Ouvrez <strong>${address}</strong> sur votre ordinateur pour la télécharger, ou envoyez-vous le lien.`,
            share: 'Partager le lien',
            copy: 'Copier le lien',
            email: 'Me l’envoyer par e-mail',
            copied: 'Lien copié.',
            subject: 'Télécharger two weeks',
            message: ({ url }) =>
                `Ouvrez ce lien sur votre ordinateur pour télécharger two weeks : ${url}`,
        },
    },

    lookup: {
        title: 'Arrivez en connaissant l’entreprise',
        lead: 'Ajoutez un site web à une entreprise, et two weeks cherche dans les registres publics son effectif, son siège, son secteur et ses réseaux sociaux. Au fil des entretiens, vous pouvez aussi y garder vos notes et vos contacts.',
        field: 'Essayez avec le site d’une vraie entreprise',
        placeholder: 'entreprise.com',
        submit: 'Rechercher',
        submitting: 'Recherche…',
        notice: 'S’exécute dans votre navigateur. Ce que vous saisissez est envoyé à Wikidata, Wikipédia, GLEIF, SEC EDGAR, Greenhouse et au DNS de Cloudflare, et l’icône est demandée au site de l’entreprise. <a>Confidentialité</a>',
        progress: ({ address }) => `Recherche de ${address}…`,
        done: ({ found, total, host }) =>
            `Sources ayant une information sur ${host} : ${found} sur ${total}. L’application lit aussi le site de l’entreprise et en trouve donc généralement plus.`,
        invalid: 'Cela ne ressemble pas à un site web. Essayez par exemple entreprise.com.',
        sharedPlatform: ({ platform }) =>
            `C’est une page sur ${platform}, que beaucoup d’entreprises partagent. Essayez le site de l’entreprise elle-même.`,
        loadFailed: 'La recherche n’a pas pu se charger. Vérifiez votre connexion et réessayez.',
        asked: {
            wikidata: 'Wikipédia et Wikidata',
            jobs: 'Site de recrutement',
            dns: 'E-mail et outils',
            sec: 'Déclarations à la SEC',
            gleif: 'Registre légal',
        },
        outcomes: {
            pending: 'recherche…',
            found: 'trouvé',
            none: 'rien trouvé',
            error: 'injoignable',
            skipped: 'pas nécessaire',
        },
        ai: {
            text: '<strong>Rechercher avec l’IA.</strong> Une recherche plus poussée sur le web. Chaque résultat cite sa source, et vous cochez ceux à garder.',
            funding: '<b>Financement :</b> série C, 80 M$ en 2024 · <u>source</u>',
            rating: '<b>Note :</b> 4,1 d’après 212 avis · <u>source</u>',
        },
        card: {
            exampleLabel: 'Exemple de profil d’entreprise',
            liveLabel: ({ host }) => `Profil d’entreprise de ${host}`,
            live: 'Résultat en direct',
            empty: 'Aucune information publique trouvée pour cette adresse. L’application lit aussi le site de l’entreprise, ce qui donne généralement plus de résultats.',
            facts: {
                'Legal name': 'Raison sociale',
                Industry: 'Secteur',
                Founded: 'Création',
                Headquarters: 'Siège',
                Employees: 'Effectif',
                Public: 'Cotation',
                Parent: 'Société mère',
                CEO: 'PDG',
                Incorporated: 'Immatriculation',
                Email: 'E-mail',
                Tools: 'Outils',
            },
            employees: ({ count, asOf }) => (asOf ? `${count} (${asOf})` : count),
            sources: {
                site: 'Site de l’entreprise',
                jobs: 'Site de recrutement',
                dns: 'Données du domaine',
                wikidata: 'Wikidata',
                sec: 'Déclarations à la SEC',
                gleif: 'Registre légal',
            },
            // French counts 0 as singular too.
            openRoles: ({ count, remote, board }) =>
                `<strong>${count} ${count < 2 ? 'poste ouvert' : 'postes ouverts'}</strong>${remote ? ` (${remote} en télétravail)` : ''} sur ${board}`,
            hiresThrough: ({ board }) => `Recrute via ${board}`,
            teams: 'Équipes',
            where: 'Lieux',
            newTab: '(s’ouvre dans un nouvel onglet)',
        },
        sample: {
            tagline: 'Encaissez, payez votre équipe et bouclez vos comptes, au même endroit.',
            about: 'Kitepay est née dans un atelier de vélos de Portland qui voulait payer ses mécaniciens le jour même. Aujourd’hui, elle fait circuler l’argent de 40 000 petites entreprises dans tous les États-Unis.',
            legalName: 'Kitepay, Inc.',
            founded: '2017',
            employees: '350',
            address: 'Portland, Oregon',
            teams: {
                engineering: 'Ingénierie',
                sales: 'Ventes',
                operations: 'Opérations',
                risk: 'Risques',
                design: 'Design',
            },
            locations: {
                remote: 'Télétravail, États-Unis',
                portland: 'Portland, Oregon',
                newYork: 'New York',
            },
        },
    },

    home: {
        hero: {
            title: {
                track: 'Suivez vos pistes,',
                build: 'créez vos CV,',
                handIn: 'changez de job avec <mark>two weeks</mark>.',
            },
            lead: 'two weeks est une application de bureau gratuite et open source pour macOS, Windows et Linux qui réunit toute votre recherche d’emploi au même endroit : chaque candidature, entreprise, entretien et CV.',
            download: 'Télécharger',
            noAccount: 'Sans compte',
            noSubscription: 'Sans abonnement',
            privacy: 'Vie privée respectée',
        },

        aiSwitch: {
            name: 'Fonctionnalités d’IA',
            on: 'Activées',
            off: 'Désactivées',
        },
        withAi: 'Avec l’IA',
        ai: {
            title: 'Avec ou sans IA, à vous de voir.',
            on: 'Avec l’IA activée, two weeks lance un outil d’IA en ligne de commande installé sur votre ordinateur (Claude Code, Codex, GitHub Copilot ou Antigravity), avec votre propre compte et votre propre forfait, ou un modèle qui tourne sur votre ordinateur via Ollama. Nous ne voyons jamais ce que vous envoyez, et nous ne vendons aucun forfait d’IA.',
            off: 'two weeks est une application de recherche d’emploi complète, même avec l’IA désactivée. Aucun bouton d’IA n’apparaît, et il n’y a rien de plus à configurer ni à payer.',
            features: {
                tailor: {
                    name: 'Adapter le CV',
                    body: 'Modifie votre CV pour qu’il corresponde à une annonce, à partir de votre journal. Vous acceptez ou refusez chaque changement.',
                },
                interview: {
                    name: 'M’interviewer',
                    body: 'Répondez à quelques questions sur un ancien poste, et l’IA rédige des entrées de journal que vous n’avez plus qu’à enregistrer.',
                },
                research: {
                    name: 'Rechercher avec l’IA',
                    body: 'Une recherche plus poussée sur une entreprise, sur le web, avec une source pour chaque information.',
                },
                read: {
                    name: 'Lire avec l’IA',
                    body: 'Relit une annonce quand sa page n’a pas bien rempli les champs.',
                },
                spreadsheet: {
                    name: 'Aide à l’import',
                    body: 'Fait correspondre les colonnes d’une feuille de calcul importée et met de l’ordre dans ses lignes.',
                },
            },
        },

        applications: {
            title: 'Chaque candidature, du premier clic à la signature',
            lead: 'Notez chaque étape du processus de recrutement et filtrez par statut pour voir la suite.',
            also: 'Toutes les entreprises n’envoient pas de refus. two weeks peut donc passer automatiquement une candidature en « Sans réponse » après un certain temps d’inactivité.',
        },

        listing: {
            title: 'Collez un lien, évitez la saisie',
            lead: 'two weeks lit dans l’annonce l’intitulé, l’entreprise, la rémunération, le lieu et le type de poste, et garde la description avec la candidature : elle reste là même quand l’annonce a été retirée.',
            paste: 'Dans l’application, collez le lien d’une annonce',
            read: 'Lire',
            exampleLabel: 'Exemple d’annonce lue par l’application',
            add: 'Ajouter une candidature',
            url: 'jobs.example.com/st-brigid-medical/registered-nurse-icu',
            fields: {
                title: { label: 'Intitulé du poste', value: 'Infirmier en réanimation (H/F)' },
                company: { label: 'Entreprise', value: 'St. Brigid Medical Center' },
                pay: { label: 'Rémunération', value: '44–56 $/h' },
                benefits: {
                    label: 'Avantages',
                    value: 'Assurance santé · Aide aux études · Prime d’embauche',
                },
                location: { label: 'Lieu', value: 'Portland, Oregon' },
                workplace: { label: 'Mode de travail', value: 'Sur site' },
                employment: { label: 'Temps de travail', value: 'Temps plein' },
                posted: { label: 'Date de publication', value: '10 nov. 2026' },
            },
            descriptionLabel: 'Description, enregistrée en Markdown',
            description: `**Le poste**
Le St. Brigid Medical Center recrute un infirmier ou une infirmière pour son service de réanimation adulte de 24 lits, à raison de trois nuits de 12 heures par semaine.

**Vos missions**
- Prendre en charge deux patients en état critique par nuit
- Élaborer chaque plan de soins avec les médecins, les kinésithérapeutes respiratoires et les familles`,
            filled: ({ count }) =>
                `${count} ${count < 2 ? 'champ rempli' : 'champs remplis'}, ainsi que la description.`,
            ai: {
                text: '<strong>Lire avec l’IA.</strong> Quand la page d’une annonce ne remplit pas bien les champs, l’IA la relit et complète ce qui manque.',
                button: 'Lire avec l’IA',
                result: 'Rémunération, lieu et type de poste remplis',
            },
        },

        resumes: {
            title: 'CV et lettres de motivation, créés dans l’application',
            lead: 'Écrivez en Markdown et voyez le PDF se mettre à jour à mesure que vous tapez. Partez d’un modèle, gardez une copie par candidature et marquez la version envoyée.',
            style: 'Votre texte est séparé de sa mise en forme : vous pouvez changer le style d’un CV sans rien retaper, ou reprendre celui d’un autre. Chaque document est un simple fichier sur votre ordinateur, que tout éditeur de texte peut ouvrir.',
            checks: 'Chaque document passe des vérifications, par exemple son nombre de pages ou sa lisibilité par un logiciel d’analyse de CV.',
            ai: '<strong>Adapter le CV.</strong> L’IA réécrit votre CV pour le poste, à partir de l’annonce et de votre journal. Elle signale les affirmations que votre journal n’étaye pas, et vous acceptez ou refusez chaque changement.',
        },

        journal: {
            title: 'Souvenez-vous de ce que vous avez vraiment fait',
            lead: 'Le journal décrit vos anciens postes avec plus de détails qu’un CV ne peut en contenir : projets, résultats, chiffres et compliments reçus. C’est la matière première de tous vos CV.',
            ai: '<strong>M’interviewer.</strong> L’IA vous interroge sur un ancien poste, une question à la fois, et rédige les entrées à partir de vos réponses. Vous les relisez, puis vous enregistrez.',
        },

        offers: {
            title: 'Suivez vos offres et pesez vos options',
            lead: 'two weeks peut générer automatiquement des listes de pour et de contre selon vos propres critères, pour vous aider à choisir.',
        },

        extras: {
            title: 'Également dans l’application',
            items: {
                spreadsheet: {
                    title: 'Import de feuille de calcul',
                    body: 'Vous suivez déjà tout dans une feuille de calcul ? Importez-la, liens compris.',
                    ai: 'Avec l’IA activée, les colonnes peuvent être associées pour vous.',
                },
                contacts: {
                    title: 'Contacts',
                    body: 'Recruteurs, interlocuteurs en entretien et références, chacun lié à son entreprise et à sa candidature.',
                },
                report: {
                    title: 'Rapport de recherche d’emploi',
                    body: 'Vous demandez des allocations chômage ? Enregistrez un PDF de vos démarches, semaine par semaine, prêt à remettre.',
                },
                goals: {
                    title: 'Objectifs et activité',
                    body: 'Fixez un objectif, suivez votre activité et voyez ce qui arrive.',
                },
            },
        },
    },

    pieces: {
        application: {
            label: 'Exemple de candidature',
            statuses: {
                saved: 'Enregistrée',
                applied: 'Envoyée',
                phoneScreen: 'Entretien téléphonique',
                interview: 'Entretien',
                offer: 'Offre',
                ghosted: 'Sans réponse',
            },
            marketing: {
                title: 'Responsable marketing',
                company: 'Tidewell Health',
                pay: '92–105 k$/an',
                pros: '3 pour · 1 contre · <b>Score +7</b>',
                dates: {
                    saved: '28 oct.',
                    applied: '30 oct.',
                    phoneScreen: '6 nov.',
                    interview: '17 nov.',
                },
            },
            primaryTeacher: {
                title: 'Professeur en CM2',
                company: 'Maple Grove Elementary',
                pay: '54–61 k$/an',
                dates: {
                    saved: '29 sept.',
                    applied: '1er oct.',
                    interview: '20 oct.',
                    offer: '3 nov.',
                },
            },
            englishTeacher: {
                title: 'Professeur d’anglais, lycée',
                company: 'Ridgeview High School',
                pay: '58–66 k$/an',
                dates: {
                    saved: '12 oct.',
                    applied: '14 oct.',
                    phoneScreen: '4 nov.',
                    interview: '19 nov.',
                },
            },
            scienceTeacher: {
                title: 'Professeur de sciences',
                company: 'Cedar Hollow Middle School',
                dates: { saved: '15 sept.', applied: '17 sept.', ghosted: '8 oct.' },
            },
        },

        upcoming: {
            label: 'Exemple d’événements à venir',
            heading: 'À venir',
            interview: {
                month: 'NOV.',
                day: '17',
                what: 'Entretien',
                where: 'Responsable marketing · Tidewell Health',
                when: 'mar. 14:00',
            },
            phoneScreen: {
                month: 'NOV.',
                day: '19',
                what: 'Entretien téléphonique',
                where: 'Brand manager · Larchmere Labs',
                when: 'jeu. 10:30',
            },
            deadline: {
                month: 'NOV.',
                day: '20',
                what: 'Date limite de l’offre',
                where: 'Responsable éditorial · Kitepay',
                when: 'ven. 17:00',
            },
        },

        goal: {
            label: 'Exemple d’objectif quotidien',
            progress: ({ done, goal }) => `${done} sur ${goal}`,
            heading: 'Objectif du jour',
            toGo: ({ count }) => `Encore ${count}`,
            sent: ({ count, days }) =>
                `${count} ${count < 2 ? 'candidature' : 'candidatures'} ces ${days} derniers jours`,
        },

        interview: {
            label: 'Exemple d’interview par l’IA',
            heading: 'Interview : Responsable des bénévoles',
            question:
                'Qu’est-ce qui a changé quand vous avez repris les inscriptions des bénévoles ?',
            answer: '62 % de bénévoles en plus le week-end en six mois. J’ai mis les inscriptions en ligne et envoyé un SMS de rappel la veille de chaque créneau.',
            secondQuestion: 'Combien de bénévoles avez-vous aujourd’hui ?',
            secondAnswer: 'Environ 1 400 actifs.',
            drafted: 'Rédigé pour votre journal : « Refonte des inscriptions des bénévoles »',
        },

        journal: {
            label: 'Exemple d’entrée de journal',
            job: 'Responsable des bénévoles',
            employer: 'Riverbend Food Bank · 2021 – Aujourd’hui',
            entries: {
                signUp: {
                    kind: 'Projet',
                    title: 'Refonte des inscriptions des bénévoles',
                    dates: 'mars – sept. 2024',
                    metrics: {
                        weekend: { figure: '62 %', label: 'de bénévoles en plus le week-end' },
                        active: { figure: '1 400', label: 'bénévoles actifs' },
                    },
                    body: 'Inscriptions mises en ligne et SMS de rappel la veille de chaque créneau.',
                    tags: { first: 'Bénévoles', second: 'Planning' },
                },
                thanks: {
                    kind: 'Éloge',
                    title: 'Remerciements à l’assemblée annuelle',
                    dates: 'juin 2024',
                    body: '« Nos distributions du samedi ne manquent plus jamais de bras. » — La directrice générale',
                    tags: { first: 'Leadership' },
                },
                gala: {
                    kind: 'Réussite',
                    title: '120 000 $ collectés avec l’équipe au gala de printemps',
                    dates: '2023 – 2024',
                    body: 'Recrutement et formation de 80 bénévoles, et gestion de l’accueil.',
                    tags: { first: 'Événements', second: 'Collecte de fonds' },
                },
            },
        },

        resume: {
            label: 'Exemple de CV',
            name: 'Alex Morgan',
            contact: 'Denver, Colorado · alex@example.com',
            experience: 'Expérience',
            coordinator: {
                title: 'Chargé de marketing (H/F)',
                company: 'Kestrel Labs',
                dates: '2022 – Aujourd’hui',
                newsletter:
                    'Refonte de la newsletter hebdomadaire : taux d’ouverture passé de 21 à 34 %',
                campaigns: '12 campagnes menées pour 3 lancements de produits',
            },
            assistant: {
                title: 'Assistant marketing (H/F)',
                company: 'Larchmere Labs',
                dates: '2019 – 2022',
                calendar: 'Gestion d’un calendrier annuel de 40 événements',
                following: '60 % d’abonnés en plus sur les réseaux sociaux',
            },
            education: 'Formation',
            degree: { title: 'Licence en communication', dates: '2019' },
            pages: '1 page',
        },

        offer: {
            label: 'Exemple de comparaison d’offres',
            heading: 'Évolution de la rémunération',
            base: 'Base',
            yearly: 'Annuel',
            columns: {
                listed: {
                    name: 'Affichée',
                    note: 'Annonce',
                    base: '92–105 k$',
                    yearly: '~96–110 k$',
                },
                offer: { name: 'Offre', note: '6 nov.', base: '98 k$', yearly: '~104 k$' },
                counter: {
                    name: 'Votre contre-offre',
                    note: '10 nov.',
                    base: '108 k$',
                    yearly: '~115 k$',
                },
                revised: {
                    name: 'Offre révisée',
                    note: '13 nov.',
                    base: '105 k$',
                    yearly: '~113 k$',
                },
            },
            reasons: 'Pour et contre <b>Score +7</b>',
            team: '<b>+4</b> Équipe rencontrée formidable',
            hybrid: '<b>+3</b> Hybride, deux jours au bureau',
            pay: '<b>+2</b> Au-dessus de ma rémunération visée',
            commute: '<b>−2</b> 30 minutes de trajet',
        },
    },
}

export default fr
