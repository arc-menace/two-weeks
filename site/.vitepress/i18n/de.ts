// The site's German text. en.ts says how a catalog is written and what each entry is for.
import type { Catalog } from './en'

const de: Catalog = {
    site: {
        description:
            'Eine kostenlose Open-Source-Desktop-App für deine Jobsuche: Bewerbungen verfolgen, Lebensläufe erstellen und Unternehmen nachschlagen. Kein Konto, kein Abo, und KI ist optional.',
        shareImage:
            'Jobs verfolgen, Lebensläufe bauen, mit two weeks kündigen. Kostenlose Open-Source-App für deine Jobsuche.',
        inEnglish: '(auf Englisch)',
        aiTranslated: 'Diese Seite wurde mit KI übersetzt und kann Fehler enthalten.',
        table: 'Tabelle',
    },

    layout: {
        skipToContent: 'Zum Inhalt springen',
        mainNav: 'Hauptnavigation',
        footerNav: 'Fußzeile',
        download: 'Download',
        docs: 'Anleitung',
        faq: 'FAQ',
        menu: 'Menü',
        language: 'Sprache',
        darkTheme: 'Zum dunklen Design wechseln',
        lightTheme: 'Zum hellen Design wechseln',
        privacy: 'Datenschutz',
        license: 'Lizenz',
        support: 'two weeks unterstützen',
    },

    notFound: {
        title: 'Seite nicht gefunden',
        body: 'Unter dieser Adresse gibt es nichts. <a>Zur Startseite</a>.',
    },

    search: {
        button: 'Suchen',
        title: 'Anleitung durchsuchen',
        close: 'Schließen',
        results: 'Ergebnisse',
        loading: 'Wird geladen …',
        failed: 'Die Suche konnte nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.',
        none: ({ query }) => `Nichts gefunden für „${query}“.`,
        found: ({ count }) => (count === 1 ? '1 Ergebnis' : `${count} Ergebnisse`),
    },

    guide: {
        docs: 'Anleitung',
        onThisPage: 'Auf dieser Seite',
        pages: 'Seiten',
        previous: 'Zurück',
        next: 'Weiter',
        groups: {
            start: 'Zum Einstieg',
            walkthroughs: 'Schritt für Schritt',
            search: 'Deine Jobsuche',
            work: 'Werdegang und Lebensläufe',
            app: 'Die App',
            automate: 'Befehlszeile und Agenten',
        },
        page: {
            index: {
                text: 'Übersicht',
                summary: 'Alle Seiten der Anleitung.',
            },
            'getting-started': {
                text: 'Erste Schritte',
                summary: 'Einrichtung, Tour, wo du was findest und wo deine Daten liegen.',
            },
            'first-application': {
                text: 'Deine erste Bewerbung verfolgen',
                summary:
                    'Speichere einen Job über seinen Link, halte fest, dass du dich beworben hast, und begleite ihn bis zum Ende.',
            },
            'tailored-resume': {
                text: 'Einen angepassten Lebenslauf verschicken',
                summary:
                    'Fülle dein Journal, schreib einen Lebenslauf für einen bestimmten Job, prüfe ihn und exportiere das PDF.',
            },
            'interview-to-offer': {
                text: 'Vom Vorstellungsgespräch zum Angebot',
                summary:
                    'Plane Gespräche, fasse nach, trage Angebot und Gegenangebot ein und entscheide dich.',
            },
            'work-search-log': {
                text: 'Nachweise über deine Jobsuche führen',
                summary:
                    'Halte deine Suche Woche für Woche fest und speichere den Bericht für einen Antrag auf Arbeitslosengeld in den USA.',
            },
            home: {
                text: 'Startseite',
                summary:
                    'Hier beginnt dein Tag: dein Ziel, die kommende Woche und was auf dich wartet.',
            },
            applications: {
                text: 'Bewerbungen',
                summary:
                    'Füge eine Bewerbung über einen Link hinzu. Danach kannst du suchen, sortieren und vergleichen.',
            },
            'spreadsheet-import': {
                text: 'Aus einer Tabelle importieren',
                summary: 'Übernimm Bewerbungen, die du bisher woanders verfolgt hast.',
            },
            'application-details': {
                text: 'Details zur Bewerbung',
                summary:
                    'Zeitleiste, Personen, Vor- und Nachteile, Dokumente und Fragen zu einer Bewerbung.',
            },
            companies: {
                text: 'Unternehmen',
                summary:
                    'Eine Seite pro Unternehmen: Logo, öffentliche Fakten, die die App nachschlägt, Kontakte und Recherche.',
            },
            journal: {
                text: 'Karrierejournal',
                summary:
                    'Deine Jobs, Highlights, Ausbildung, Skills und Referenzen, dazu das KI-Interview.',
            },
            resumes: {
                text: 'Lebensläufe und Anschreiben',
                summary:
                    'Schreib Lebensläufe und Anschreiben, sieh sie in der Vorschau und exportiere ein PDF.',
            },
            'resume-markdown': {
                text: 'Markdown, Stile und Vorlagen',
                summary:
                    'Wie du ein Dokument schreibst, gestaltest und als Vorlage wiederverwendest.',
            },
            'resume-styling': {
                text: 'Eigene Stile',
                summary:
                    'Für Fortgeschrittene: die Stildatei bearbeiten, einen eigenen Stil schreiben und was dabei möglich ist.',
            },
            'resume-history': {
                text: 'Versionsverlauf',
                summary:
                    'Frühere Versionen, wie du eine wiederherstellst, und die Kopie, die du gesendet hast.',
            },
            'resume-ai': {
                text: 'KI-Chat',
                summary:
                    'Lass die KI ein Dokument bearbeiten oder eine Frage zur Bewerbung beantworten.',
            },
            ai: {
                text: 'KI-Einrichtung',
                summary:
                    'Mit welchen KI-Anbietern two weeks funktioniert und was jede Funktion sendet. KI ist optional.',
            },
            settings: {
                text: 'Einstellungen',
                summary: 'Jobsuchen, Status, Ziele, Ghosting, Kalender und alles Übrige.',
            },
            shortcuts: {
                text: 'Tastenkürzel und Rückgängig',
                summary:
                    'Die Standard-Tastenkürzel, wie du sie änderst und was sich rückgängig machen lässt.',
            },
            'command-line': {
                text: 'Befehlszeile',
                summary:
                    'Der Befehl two-weeks: Bewerbungen hinzufügen und aktualisieren, Lebensläufe exportieren und deine Suche im Terminal skripten.',
            },
            mcp: {
                text: 'KI-Agenten (MCP)',
                summary:
                    'Verbinde einen KI-Agenten wie Claude Code, damit er deine Jobsuche lesen und aktualisieren kann.',
            },
        },
    },

    download: {
        pageTitle: 'Download',
        pageDescription: 'Lade two weeks für macOS, Windows oder Linux herunter.',
        title: 'two weeks herunterladen',
        release: ({ version, date }) => `Version ${version}, veröffentlicht am ${date}`,
        megabytes: ({ size }) => `${size} MB`,
        forPlatform: ({ platform }) => `Download für ${platform}`,
        installer: ({ installer }) => `Download für ${installer}`,
        next: 'Nächster Schritt',
        command: 'Installationsbefehl',
        all: 'Alle Plattformen',
        releaseNotes: 'Versionshinweise',
        allReleases: 'Alle Versionen auf GitHub',
        installers: {
            mac: {
                detail: 'Apple Chip und Intel',
                nextStep:
                    'Öffne die heruntergeladene .dmg-Datei und zieh two weeks in den Ordner „Programme“.',
            },
            windows: {
                detail: 'Windows 10 und neuer',
                nextStep:
                    'Führe das Installationsprogramm aus. Wenn Windows SmartScreen es blockiert, klicke auf „Weitere Informationen“ und dann auf „Trotzdem ausführen“.',
            },
            deb: {
                detail: 'Debian, Ubuntu und ähnliche',
                nextStep: 'Installiere das Paket aus dem Ordner, in dem du es gespeichert hast:',
            },
            rpm: {
                detail: 'Fedora, RHEL und ähnliche',
                nextStep: 'Installiere das Paket aus dem Ordner, in dem du es gespeichert hast:',
            },
        },
        send: {
            body: ({ address }) =>
                `two weeks ist eine Desktop-App für macOS, Windows und Linux. Öffne <strong>${address}</strong> auf deinem Computer, um sie herunterzuladen, oder schick dir den Link.`,
            share: 'Link teilen',
            copy: 'Link kopieren',
            email: 'Per E-Mail an dich senden',
            copied: 'Link kopiert.',
            subject: 'two weeks herunterladen',
            message: ({ url }) =>
                `Öffne diesen Link auf deinem Computer, um two weeks herunterzuladen: ${url}`,
        },
    },

    lookup: {
        title: 'Geh gut informiert ins Gespräch',
        lead: 'Gib bei einem Unternehmen die Website an, und two weeks sucht in öffentlichen Quellen nach Größe, Hauptsitz, Branche und Social-Media-Konten. Im Lauf der Gespräche kannst du auch Notizen und Kontaktdaten speichern.',
        field: 'Teste es mit einer echten Unternehmenswebsite',
        placeholder: 'unternehmen.de',
        submit: 'Nachschlagen',
        submitting: 'Suche läuft …',
        notice: 'Läuft in deinem Browser. Was du eingibst, geht an Wikidata, Wikipedia, GLEIF, SEC EDGAR, Greenhouse und Cloudflare DNS, und von der Website des Unternehmens wird das Symbol abgerufen. <a>Datenschutz</a>',
        progress: ({ address }) => `${address} wird nachgeschlagen …`,
        done: ({ found, total, host }) =>
            `${found} von ${total} Quellen hatten etwas zu ${host}. Die App liest auch die Website des Unternehmens und findet deshalb meist mehr.`,
        invalid:
            'Das sieht nicht nach einer Website aus. Versuch es zum Beispiel mit unternehmen.de.',
        sharedPlatform: ({ platform }) =>
            `Das ist eine Seite auf ${platform}, wo viele Unternehmen vertreten sind. Versuch es mit der eigenen Website des Unternehmens.`,
        loadFailed:
            'Die Suche konnte nicht geladen werden. Prüfe deine Verbindung und versuch es noch einmal.',
        asked: {
            wikidata: 'Wikipedia und Wikidata',
            jobs: 'Jobbörse',
            dns: 'E-Mail und Tools',
            sec: 'SEC-Unterlagen',
            gleif: 'Firmenregister',
        },
        outcomes: {
            pending: 'wird gesucht',
            found: 'gefunden',
            none: 'nichts gefunden',
            error: 'nicht erreichbar',
            skipped: 'nicht nötig',
        },
        ai: {
            text: '<strong>Mit KI recherchieren.</strong> Ein gründlicherer Blick ins Web. Zu jedem Ergebnis steht die Quelle, und du hakst an, was du behalten möchtest.',
            funding:
                '<b>Finanzierung:</b> Series C, 80\u00a0Mio.\u00a0$ im Jahr 2024 · <u>Quelle</u>',
            rating: '<b>Bewertung:</b> 4,1 aus 212 Bewertungen · <u>Quelle</u>',
        },
        card: {
            exampleLabel: 'Beispiel für ein Unternehmensprofil',
            liveLabel: ({ host }) => `Unternehmensprofil zu ${host}`,
            live: 'Live-Ergebnis',
            empty: 'Zu dieser Adresse gab es keine öffentlichen Einträge. Die App liest auch die Website des Unternehmens und findet deshalb meist mehr.',
            facts: {
                'Legal name': 'Firmenname',
                Industry: 'Branche',
                Founded: 'Gegründet',
                Headquarters: 'Hauptsitz',
                Employees: 'Beschäftigte',
                Public: 'Börsennotiert',
                Parent: 'Mutterunternehmen',
                CEO: 'CEO',
                Incorporated: 'Eingetragen in',
                Email: 'E-Mail',
                Tools: 'Tools',
            },
            employees: ({ count, asOf }) => (asOf ? `${count} (${asOf})` : count),
            sources: {
                site: 'Website',
                jobs: 'Jobbörse',
                dns: 'DNS',
                wikidata: 'Wikidata',
                sec: 'SEC EDGAR',
                gleif: 'GLEIF',
            },
            openRoles: ({ count, remote, board }) =>
                `<strong>${count} offene ${count === 1 ? 'Stelle' : 'Stellen'}</strong>${remote ? ` (${remote} remote)` : ''} auf ${board}`,
            hiresThrough: ({ board }) => `Stellt über ${board} ein`,
            teams: 'Teams',
            where: 'Orte',
            newTab: '(öffnet einen neuen Tab)',
        },
        sample: {
            tagline: 'Geld erhalten, Team bezahlen, Bücher abschließen: alles an einem Ort.',
            about: 'Kitepay begann in einem Fahrradladen in Portland, der sein Werkstattteam noch am selben Tag bezahlen wollte. Heute wickelt es Zahlungen für 40.000 kleine Unternehmen in den USA ab.',
            legalName: 'Kitepay, Inc.',
            founded: '2017',
            employees: '350',
            address: 'Portland, OR',
            teams: {
                engineering: 'Entwicklung',
                sales: 'Vertrieb',
                operations: 'Betrieb',
                risk: 'Risiko',
                design: 'Design',
            },
            locations: {
                remote: 'Remote, USA',
                portland: 'Portland, OR',
                newYork: 'New York, NY',
            },
        },
    },

    home: {
        hero: {
            title: {
                track: 'Jobs verfolgen,',
                build: 'Lebensläufe bauen,',
                handIn: 'mit <mark>two weeks</mark> kündigen.',
            },
            lead: 'two weeks ist eine kostenlose Open-Source-Desktop-App für macOS, Windows und Linux, die deine ganze Jobsuche an einem Ort zusammenhält: alle Bewerbungen, Unternehmen, Gespräche und Lebensläufe.',
            download: 'Herunterladen',
            noAccount: 'Kein Konto',
            noSubscription: 'Kein Abo',
            privacy: 'Datenschutz im Fokus',
        },

        aiSwitch: {
            name: 'KI-Funktionen',
            on: 'An',
            off: 'Aus',
        },
        withAi: 'Mit KI',
        ai: {
            title: 'Mit KI oder ohne. Du entscheidest.',
            on: 'Mit eingeschalteter KI startet two weeks ein KI-Befehlszeilentool, das auf deinem Computer installiert ist (Claude Code, Codex, GitHub Copilot oder Antigravity) und über dein eigenes Konto und deinen eigenen Tarif läuft, oder über Ollama ein Modell auf deinem Computer. Wir sehen nie, was du sendest, und verkaufen dir auch kein KI-Abo.',
            off: 'Auch mit ausgeschalteter KI ist two weeks eine vollständige App für die Jobsuche. Nirgends erscheinen KI-Schaltflächen, und du musst nichts zusätzlich einrichten oder bezahlen.',
            features: {
                tailor: {
                    name: 'Lebenslauf anpassen',
                    body: 'Passt deinen Lebenslauf mit Inhalten aus deinem Journal an eine Stellenanzeige an. Jede Änderung nimmst du an oder lehnst sie ab.',
                },
                interview: {
                    name: 'KI-Interview',
                    body: 'Beantworte ein paar Fragen zu einem früheren Job, und die KI entwirft Journaleinträge, die du speichern kannst.',
                },
                research: {
                    name: 'Mit KI recherchieren',
                    body: 'Ein gründlicherer Blick auf ein Unternehmen im Web, mit einer Quelle zu jedem Fakt.',
                },
                read: {
                    name: 'Mit KI lesen',
                    body: 'Liest eine Stellenanzeige noch einmal, wenn die Felder nicht sauber ausgefüllt wurden.',
                },
                spreadsheet: {
                    name: 'Hilfe bei Tabellen',
                    body: 'Ordnet beim Import die Spalten deiner Tabelle zu und räumt die Zeilen auf.',
                },
            },
        },

        applications: {
            title: 'Jede Bewerbung, vom Speichern bis zur Unterschrift',
            lead: 'Halte jeden Schritt im Bewerbungsprozess fest und filtere nach Status, um zu sehen, was als Nächstes ansteht.',
            also: 'Nicht jedes Unternehmen schickt eine Absage. Deshalb kann two weeks Jobs automatisch als geghostet markieren, wenn sich eine Zeit lang nichts getan hat.',
        },

        listing: {
            title: 'Link einfügen statt abtippen',
            lead: 'two weeks liest Titel, Unternehmen, Gehalt, Ort und Arbeitszeit aus der Anzeige und speichert die Beschreibung bei der Bewerbung. So hast du sie auch dann noch, wenn die Anzeige offline ist.',
            paste: 'In der App fügst du den Link zu einer Stellenanzeige ein',
            read: 'Lesen',
            exampleLabel: 'Beispiel für eine Anzeige, in die App eingelesen',
            add: 'Bewerbung hinzufügen',
            url: 'jobs.example.com/st-brigid-medical/pflegefachkraft-intensivstation',
            fields: {
                title: { label: 'Jobtitel', value: 'Pflegefachkraft, Intensivstation' },
                company: { label: 'Unternehmen', value: 'St. Brigid Medical Center' },
                pay: { label: 'Gehalt', value: '44–56\u00a0$/Std.' },
                benefits: {
                    label: 'Benefits',
                    value: 'Kranken\u00adversicherung · Zuschuss zur Weiterbildung · Antrittsbonus',
                },
                location: { label: 'Ort', value: 'Portland, OR' },
                workplace: { label: 'Arbeitsmodell', value: 'Vor Ort' },
                employment: { label: 'Arbeitszeit', value: 'Vollzeit' },
                posted: { label: 'Veröffentlicht am', value: '10. Nov. 2026' },
            },
            descriptionLabel: 'Beschreibung, als Markdown gespeichert',
            description: `**Über die Stelle**
Das St. Brigid Medical Center sucht eine Pflegefachkraft für seine Intensivstation für Erwachsene mit 24 Betten, in drei 12-Stunden-Nachtschichten pro Woche.

**Deine Aufgaben**
- Pro Schicht zwei schwerkranke Menschen versorgen
- Jeden Pflegeplan mit dem ärztlichen Team, der Atemtherapie und den Angehörigen abstimmen`,
            filled: ({ count }) => `${count} Felder und die Beschreibung ausgefüllt.`,
            ai: {
                text: '<strong>Mit KI lesen.</strong> Wenn eine Anzeige die Felder nicht sauber ausfüllt, liest die KI sie noch einmal und ergänzt, was gefehlt hat.',
                button: 'Mit KI lesen',
                result: 'Gehalt, Ort und Arbeitszeit ergänzt',
            },
        },

        resumes: {
            title: 'Lebensläufe und Anschreiben, direkt in der App',
            lead: 'Schreib in Markdown und sieh zu, wie sich das PDF beim Tippen aktualisiert. Beginne mit einer Vorlage, leg für jede Bewerbung eine Kopie an und markiere die Version, die du gesendet hast.',
            style: 'Text und Aussehen bleiben getrennt. So kannst du einen Lebenslauf umgestalten, ohne ihn neu zu tippen, oder den Stil eines anderen übernehmen. Jeder ist eine einfache Datei auf deinem Computer, die sich in jedem Texteditor öffnen lässt.',
            checks: 'Jedes Dokument wird geprüft, zum Beispiel auf die Seitenzahl und darauf, ob ein Lebenslauf-Parser es lesen kann.',
            ai: '<strong>Lebenslauf anpassen.</strong> Die KI schreibt deinen Lebenslauf für den Job um, auf Grundlage der Anzeige und deines Journals. Sie markiert Angaben, die dein Journal nicht belegt, und du nimmst jede Änderung an oder lehnst sie ab.',
        },

        journal: {
            title: 'Weißt du noch, was du alles geleistet hast?',
            lead: 'Im Journal stehen deine bisherigen Jobs ausführlicher, als es ein Lebenslauf erlaubt: Projekte, Ergebnisse, Zahlen und Lob. Es ist das Rohmaterial für jeden Lebenslauf, den du schreibst.',
            ai: '<strong>KI-Interview.</strong> Die KI befragt dich zu einem früheren Job, eine Frage nach der anderen, und entwirft aus deinen Antworten die Einträge. Du prüfst sie und speicherst sie dann.',
        },

        offers: {
            title: 'Angebote im Blick, Optionen abgewogen',
            lead: 'Lass two weeks nach deinen eigenen Kriterien automatisch Listen mit Vor- und Nachteilen erstellen, die dir bei der Entscheidung helfen.',
        },

        extras: {
            title: 'Auch in der App',
            items: {
                spreadsheet: {
                    title: 'Tabellenimport',
                    body: 'Du führst schon eine Tabelle? Importiere sie, samt allen Links.',
                    ai: 'Mit eingeschalteter KI kann sie die Spalten für dich zuordnen.',
                },
                contacts: {
                    title: 'Kontakte',
                    body: 'Kontakte aus Recruiting und Gesprächen sowie Referenzen, jeweils mit Unternehmen und Bewerbung verknüpft.',
                },
                report: {
                    title: 'Bericht zur Jobsuche',
                    body: 'Du beantragst Arbeitslosengeld in den USA? Speichere deine Aktivitäten bei der Jobsuche Woche für Woche als PDF, fertig zum Einreichen.',
                },
                goals: {
                    title: 'Ziele und Aktivität',
                    body: 'Setz dir ein Ziel, verfolge deine Aktivität und sieh, was ansteht.',
                },
            },
        },
    },

    pieces: {
        application: {
            label: 'Beispiel für eine Bewerbung',
            statuses: {
                saved: 'Gespeichert',
                applied: 'Beworben',
                phoneScreen: 'Erstgespräch',
                // The app's "Vorstellungsgespräch" is cut off under its icon.
                interview: 'Gespräch',
                offer: 'Angebot',
                ghosted: 'Geghostet',
            },
            marketing: {
                title: 'Marketingleitung',
                company: 'Tidewell Health',
                pay: '92.000–105.000\u00a0$/Jahr',
                pros: '3 Vorteile · 1 Nachteil · <b>Punkte:\u00a0+7</b>',
                dates: {
                    saved: '28. Okt.',
                    applied: '30. Okt.',
                    phoneScreen: '6. Nov.',
                    interview: '17. Nov.',
                },
            },
            primaryTeacher: {
                title: 'Lehrkraft, 5. Klasse',
                company: 'Maple Grove Elementary',
                pay: '54.000–61.000\u00a0$/Jahr',
                dates: {
                    saved: '29. Sept.',
                    applied: '1. Okt.',
                    interview: '20. Okt.',
                    offer: '3. Nov.',
                },
            },
            englishTeacher: {
                title: 'Lehrkraft für Englisch',
                company: 'Ridgeview High School',
                pay: '58.000–66.000\u00a0$/Jahr',
                dates: {
                    saved: '12. Okt.',
                    applied: '14. Okt.',
                    phoneScreen: '4. Nov.',
                    interview: '19. Nov.',
                },
            },
            scienceTeacher: {
                title: 'Lehrkraft für Biologie',
                company: 'Cedar Hollow Middle School',
                dates: { saved: '15. Sept.', applied: '17. Sept.', ghosted: '8. Okt.' },
            },
        },

        upcoming: {
            label: 'Beispiel für anstehende Termine',
            heading: 'Anstehend',
            interview: {
                month: 'NOV',
                day: '17',
                what: 'Vorstellungsgespräch',
                where: 'Marketingleitung · Tidewell Health',
                when: 'Di., 14:00',
            },
            phoneScreen: {
                month: 'NOV',
                day: '19',
                what: 'Erstgespräch',
                where: 'Markenleitung · Larchmere Labs',
                when: 'Do., 10:30',
            },
            deadline: {
                month: 'NOV',
                day: '20',
                what: 'Frist fürs Angebot',
                where: 'Content-Leitung · Kitepay',
                when: 'Fr., 17:00',
            },
        },

        goal: {
            label: 'Beispiel für ein Tagesziel',
            progress: ({ done, goal }) => `${done} von ${goal}`,
            heading: 'Tagesziel',
            toGo: ({ count }) => `Noch ${count}`,
            sent: ({ count, days }) => `${count} Bewerbungen in den letzten ${days} Tagen`,
        },

        interview: {
            label: 'Beispiel für ein KI-Interview',
            heading: 'Interview: Ehrenamtskoordination',
            question:
                'Was hat sich geändert, seit du die Anmeldung der Ehrenamtlichen übernommen hast?',
            answer: 'Am Wochenende kamen nach sechs Monaten 62\u00a0% mehr Ehrenamtliche. Ich habe die Anmeldung ins Internet verlegt und am Tag vor jeder Schicht eine SMS zur Erinnerung geschickt.',
            secondQuestion: 'Wie viele Ehrenamtliche habt ihr jetzt?',
            secondAnswer: 'Etwa 1.400 Aktive.',
            drafted: 'Entwurf für dein Journal: „Anmeldung für Ehrenamtliche neu aufgebaut“',
        },

        journal: {
            label: 'Beispiel für einen Journaleintrag',
            job: 'Ehrenamtskoordination',
            employer: 'Riverbend Food Bank · 2021 – heute',
            entries: {
                signUp: {
                    kind: 'Projekt',
                    title: 'Anmeldung für Ehrenamtliche neu aufgebaut',
                    dates: 'März – Sept. 2024',
                    metrics: {
                        weekend: { figure: '62\u00a0%', label: 'mehr Ehrenamtliche am Wochenende' },
                        active: { figure: '1.400', label: 'aktive Ehrenamtliche' },
                    },
                    body: 'Anmeldung ins Internet verlegt und am Tag vor jeder Schicht per SMS erinnert.',
                    tags: { first: 'Ehrenamt', second: 'Schichtplanung' },
                },
                thanks: {
                    kind: 'Lob',
                    title: 'Dank auf der Jahresversammlung',
                    dates: 'Juni 2024',
                    body: '„Bei der Ausgabe am Samstag fehlt es uns nie mehr an Leuten.“ – Geschäftsführung',
                    tags: { first: 'Führung' },
                },
                gala: {
                    kind: 'Erfolg',
                    title: 'Bei der Frühjahrsgala 120.000\u00a0$ mit eingeworben',
                    dates: '2023 – 2024',
                    body: '80 Ehrenamtliche für die Veranstaltung gewonnen und geschult und den Empfang geleitet.',
                    tags: { first: 'Events', second: 'Fundraising' },
                },
            },
        },

        resume: {
            label: 'Beispiel für einen Lebenslauf',
            name: 'Alex Morgan',
            contact: 'Denver, CO · alex@example.com',
            experience: 'Berufserfahrung',
            coordinator: {
                title: 'Marketingkoordination',
                company: 'Kestrel Labs',
                dates: '2022 – heute',
                newsletter:
                    'Wöchentlichen Newsletter neu aufgebaut: Öffnungsrate von 21\u00a0% auf 34\u00a0% gesteigert',
                campaigns: '12 Kampagnen für 3 Produkteinführungen umgesetzt',
            },
            assistant: {
                title: 'Marketingassistenz',
                company: 'Larchmere Labs',
                dates: '2019 – 2022',
                calendar: 'Jahreskalender mit 40 Veranstaltungen betreut',
                following: 'Follower-Zahl in sozialen Medien um 60\u00a0% gesteigert',
            },
            education: 'Ausbildung',
            degree: { title: 'B.A. Kommunikationswissenschaft', dates: '2019' },
            pages: '1 Seite',
        },

        offer: {
            label: 'Beispiel für einen Angebotsvergleich',
            heading: 'Gehalt im Verlauf',
            base: 'Grundgehalt',
            yearly: 'Jährlich',
            columns: {
                listed: {
                    name: 'Laut Anzeige',
                    note: 'Anzeige',
                    base: '92.000–105.000\u00a0$',
                    yearly: '~96.000–110.000\u00a0$',
                },
                offer: {
                    name: 'Angebot',
                    note: '6. Nov.',
                    base: '98.000\u00a0$',
                    yearly: '~104.000\u00a0$',
                },
                counter: {
                    name: 'Dein Gegenangebot',
                    note: '10. Nov.',
                    base: '108.000\u00a0$',
                    yearly: '~115.000\u00a0$',
                },
                revised: {
                    name: 'Neues Angebot',
                    note: '13. Nov.',
                    base: '105.000\u00a0$',
                    yearly: '~113.000\u00a0$',
                },
            },
            reasons: 'Vor- und Nachteile <b>Punkte:\u00a0+7</b>',
            team: '<b>+4</b> Tolles Team kennengelernt',
            hybrid: '<b>+3</b> Hybrid, zwei Tage im Büro',
            pay: '<b>+2</b> Gehalt über meinem Ziel',
            commute: '<b>−2</b> 30 Minuten Arbeitsweg',
        },
    },
}

export default de
