// The site's Spanish (Mexico) text. en.ts says how a catalog is written and what each entry is for.
import type { Catalog } from './en'

const es: Catalog = {
    site: {
        description:
            'Una app de escritorio gratuita y de código abierto para tu búsqueda de empleo: registra postulaciones, crea tus CV e investiga empresas. Sin cuenta, sin suscripción y con IA opcional.',
        shareImage:
            'Registra postulaciones, arma tus CV y renuncia con two weeks. App gratuita y de código abierto para tu búsqueda de empleo.',
        inEnglish: '(en inglés)',
        aiTranslated: 'Esta página se tradujo con IA y puede contener errores.',
        table: 'Tabla',
    },

    layout: {
        skipToContent: 'Saltar al contenido',
        mainNav: 'Principal',
        footerNav: 'Pie de página',
        download: 'Descargar',
        docs: 'Documentación',
        faq: 'FAQ',
        menu: 'Menú',
        language: 'Idioma',
        darkTheme: 'Cambiar al tema oscuro',
        lightTheme: 'Cambiar al tema claro',
        privacy: 'Privacidad',
        license: 'Licencia',
        support: 'Apoya a two weeks',
    },

    notFound: {
        title: 'Página no encontrada',
        body: 'No hay nada en esta dirección. <a>Ir a la página de inicio</a>.',
    },

    search: {
        button: 'Buscar',
        title: 'Buscar en la documentación',
        close: 'Cerrar',
        results: 'Resultados',
        loading: 'Cargando…',
        failed: 'No se pudo cargar la búsqueda. Revisa tu conexión y vuelve a cargar la página.',
        none: ({ query }) => `No se encontró nada para “${query}”.`,
        found: ({ count }) => (count === 1 ? '1 resultado' : `${count} resultados`),
    },

    guide: {
        docs: 'Documentación',
        onThisPage: 'En esta página',
        pages: 'Páginas',
        previous: 'Anterior',
        next: 'Siguiente',
        groups: {
            start: 'Empieza aquí',
            walkthroughs: 'Guías paso a paso',
            search: 'Tu búsqueda de empleo',
            work: 'Historial laboral y CV',
            app: 'La app',
            automate: 'Línea de comandos y agentes',
        },
        page: {
            index: {
                text: 'Resumen',
                summary: 'Todas las páginas de la documentación.',
            },
            'getting-started': {
                text: 'Primeros pasos',
                summary:
                    'La configuración inicial, el recorrido, dónde está cada cosa y dónde se guardan tus datos.',
            },
            'first-application': {
                text: 'Registra tu primera postulación',
                summary:
                    'Guarda un empleo desde su enlace, registra que te postulaste y síguelo hasta el final.',
            },
            'tailored-resume': {
                text: 'Envía un CV adaptado',
                summary:
                    'Completa tu bitácora, escribe un CV para un puesto, revísalo y exporta el PDF.',
            },
            'interview-to-offer': {
                text: 'De la entrevista a la oferta',
                summary:
                    'Programa entrevistas, da seguimiento, registra una oferta y una contraoferta, y decide.',
            },
            'work-search-log': {
                text: 'Lleva un registro de tu búsqueda de empleo',
                summary:
                    'Registra tu búsqueda semana a semana y guarda el reporte para un trámite de desempleo en Estados Unidos.',
            },
            home: {
                text: 'Inicio',
                summary: 'Empieza tu día aquí: tu meta, lo que viene esta semana y tus pendientes.',
            },
            applications: {
                text: 'Postulaciones',
                summary:
                    'Agrega una postulación desde un enlace y luego búscalas, ordénalas y compáralas.',
            },
            'spreadsheet-import': {
                text: 'Importar desde una hoja de cálculo',
                summary: 'Trae las postulaciones que llevabas en otro lado.',
            },
            'application-details': {
                text: 'Detalles de la postulación',
                summary:
                    'La línea de tiempo, las personas, los pros y contras, los documentos y las preguntas de una postulación.',
            },
            companies: {
                text: 'Empresas',
                summary:
                    'Una página por empresa: su logo, los datos públicos que busca la app, contactos e investigación.',
            },
            journal: {
                text: 'Bitácora profesional',
                summary:
                    'Tus trabajos, destacados, formación académica, habilidades y referencias, y la entrevista con IA.',
            },
            resumes: {
                text: 'CV y cartas de presentación',
                summary:
                    'Escribe CV y cartas de presentación, consulta la vista previa y exporta un PDF.',
            },
            'resume-markdown': {
                text: 'Markdown y estilos',
                summary:
                    'Cómo se escribe un documento, se le da estilo y se reutiliza como plantilla.',
            },
            'resume-styling': {
                text: 'Estilos personalizados',
                summary:
                    'Avanzado: edita el archivo de estilo, escribe un estilo propio y conoce lo que se puede hacer.',
            },
            'resume-history': {
                text: 'Historial de versiones',
                summary: 'Versiones anteriores, cómo restaurar una y la copia que enviaste.',
            },
            'resume-ai': {
                text: 'Chat de IA',
                summary:
                    'Pídele a la IA que edite un documento o responda una pregunta de la postulación.',
            },
            ai: {
                text: 'Configuración de la IA',
                summary:
                    'Los proveedores de IA con los que funciona two weeks y lo que envía cada función. La IA es opcional.',
            },
            settings: {
                text: 'Configuración',
                summary:
                    'Búsquedas de empleo, estados, metas, postulaciones sin respuesta, calendarios y lo demás.',
            },
            shortcuts: {
                text: 'Atajos y deshacer',
                summary: 'Las teclas predeterminadas, cómo cambiarlas y qué se puede deshacer.',
            },
            'command-line': {
                text: 'Línea de comandos',
                summary:
                    'El comando two-weeks: agrega y actualiza postulaciones, exporta CV y automatiza tu búsqueda desde una terminal.',
            },
            mcp: {
                text: 'Agentes de IA (MCP)',
                summary:
                    'Conecta un agente de IA, como Claude Code, para que lea y actualice tu búsqueda de empleo.',
            },
        },
    },

    download: {
        pageTitle: 'Descarga',
        pageDescription: 'Descarga two weeks para macOS, Windows o Linux.',
        title: 'Descarga two weeks',
        release: ({ version, date }) => `Versión ${version}, publicada el ${date}`,
        megabytes: ({ size }) => `${size} MB`,
        forPlatform: ({ platform }) => `Descargar para ${platform}`,
        installer: ({ installer }) => `Descargar para ${installer}`,
        next: 'Qué sigue',
        command: 'Comando de instalación',
        all: 'Todas las plataformas',
        releaseNotes: 'Notas de la versión',
        allReleases: 'Todas las versiones en GitHub',
        installers: {
            mac: {
                detail: 'Apple silicon e Intel',
                nextStep: 'Abre el .dmg que descargaste y arrastra two weeks a Aplicaciones.',
            },
            windows: {
                detail: 'Windows 10 y posteriores',
                nextStep:
                    'Ejecuta el instalador. Si SmartScreen de Windows lo detiene, elige “Más información” y luego “Ejecutar de todas formas”.',
            },
            deb: {
                detail: 'Debian, Ubuntu y similares',
                nextStep: 'Instálalo desde la carpeta donde lo guardaste:',
            },
            rpm: {
                detail: 'Fedora, RHEL y similares',
                nextStep: 'Instálalo desde la carpeta donde lo guardaste:',
            },
        },
        send: {
            body: ({ address }) =>
                `two weeks es una app de escritorio para macOS, Windows y Linux. Abre <strong>${address}</strong> en tu computadora para descargarla, o mándate el enlace.`,
            share: 'Compartir enlace',
            copy: 'Copiar enlace',
            email: 'Enviármelo por correo',
            copied: 'Enlace copiado.',
            subject: 'Descarga two weeks',
            message: ({ url }) => `Abre esto en tu computadora para descargar two weeks: ${url}`,
        },
    },

    lookup: {
        title: 'Llega a la entrevista conociendo la empresa',
        lead: 'Guarda el sitio web de una empresa y two weeks consulta registros públicos para encontrar su tamaño, sede, industria y redes sociales. Conforme avanzas en el proceso de entrevistas, también puedes guardar notas y datos de contacto.',
        field: 'Pruébalo con el sitio web de una empresa real',
        placeholder: 'empresa.com',
        submit: 'Buscar',
        submitting: 'Buscando…',
        notice: 'Funciona en tu navegador. Lo que escribes se envía a Wikidata, Wikipedia, GLEIF, SEC EDGAR, Greenhouse y el DNS de Cloudflare, y al sitio de la empresa se le pide su ícono. <a>Privacidad</a>',
        progress: ({ address }) => `Buscando ${address}…`,
        done: ({ found, total, host }) =>
            `${found} de ${total} fuentes ${found === 1 ? 'tenía' : 'tenían'} algo sobre ${host}. La app también lee el sitio web de la empresa, así que suele encontrar más.`,
        invalid: 'Eso no parece un sitio web. Prueba con algo como empresa.com.',
        sharedPlatform: ({ platform }) =>
            `Esa es una página de ${platform}, que comparten muchas empresas. Prueba con el sitio web propio de la empresa.`,
        loadFailed: 'No se pudo cargar la búsqueda. Revisa tu conexión y vuelve a intentarlo.',
        asked: {
            wikidata: 'Wikipedia y Wikidata',
            jobs: 'Bolsa de trabajo',
            dns: 'Correo y herramientas',
            sec: 'Informes a la SEC',
            gleif: 'Registro legal',
        },
        outcomes: {
            pending: 'buscando',
            found: 'con datos',
            none: 'sin resultados',
            error: 'no respondió',
            skipped: 'no hizo falta',
        },
        ai: {
            text: '<strong>Investigar con IA.</strong> Una búsqueda más a fondo en la web. Cada hallazgo indica su fuente, y tú marcas los que quieres conservar.',
            funding:
                '<b>Financiamiento:</b> Serie C, 80 millones de dólares en 2024 · <u>fuente</u>',
            rating: '<b>Calificación:</b> 4.1 con 212 reseñas · <u>fuente</u>',
        },
        card: {
            exampleLabel: 'Perfil de empresa de ejemplo',
            liveLabel: ({ host }) => `Perfil de empresa de ${host}`,
            live: 'Resultado en vivo',
            empty: 'No aparecieron registros públicos de esta dirección. En la app también se lee el sitio web de la empresa, donde suele haber más.',
            facts: {
                'Legal name': 'Razón social',
                Industry: 'Industria',
                Founded: 'Fundación',
                Headquarters: 'Sede',
                Employees: 'Empleados',
                Public: 'Cotiza en bolsa',
                Parent: 'Empresa matriz',
                CEO: 'CEO',
                Incorporated: 'Constituida en',
                Email: 'Correo',
                Tools: 'Herramientas',
            },
            employees: ({ count, asOf }) => (asOf ? `${count} (${asOf})` : count),
            sources: {
                site: 'Sitio de la empresa',
                jobs: 'Bolsa de trabajo',
                dns: 'Registros del dominio',
                wikidata: 'Wikidata',
                sec: 'Informes a la SEC',
                gleif: 'Registro legal',
            },
            openRoles: ({ count, remote, board }) =>
                `<strong>${count} ${count === 1 ? 'vacante abierta' : 'vacantes abiertas'}</strong>${remote ? ` (remotas: ${remote})` : ''} en ${board}`,
            hiresThrough: ({ board }) => `Contrata a través de ${board}`,
            teams: 'Equipos',
            where: 'Dónde',
            newTab: '(se abre en una pestaña nueva)',
        },
        sample: {
            tagline: 'Cobra, paga a tu equipo y haz tu cierre contable, en un solo lugar.',
            about: 'Kitepay nació en un taller de bicicletas de Portland que quería pagarles a sus mecánicos el mismo día. Hoy mueve el dinero de 40,000 pequeñas empresas en todo Estados Unidos.',
            legalName: 'Kitepay, Inc.',
            founded: '2017',
            employees: '350',
            address: 'Portland, OR',
            teams: {
                engineering: 'Ingeniería',
                sales: 'Ventas',
                operations: 'Operaciones',
                risk: 'Riesgos',
                design: 'Diseño',
            },
            locations: {
                remote: 'Remoto, EE. UU.',
                portland: 'Portland, OR',
                newYork: 'Nueva York, NY',
            },
        },
    },

    home: {
        hero: {
            title: {
                track: 'Registra postulaciones,',
                build: 'arma tus CV',
                handIn: 'y renuncia con <mark>two weeks</mark>.',
            },
            lead: 'two weeks es una app de escritorio gratuita y de código abierto para macOS, Windows y Linux que reúne toda tu búsqueda de empleo en un solo lugar: cada postulación, empresa, entrevista y CV.',
            download: 'Descargar',
            noAccount: 'Sin cuenta',
            noSubscription: 'Sin suscripción',
            privacy: 'Cuida tu privacidad',
        },

        aiSwitch: {
            name: 'Funciones de IA',
            on: 'Activadas',
            off: 'Desactivadas',
        },
        withAi: 'Con IA',
        ai: {
            title: 'Con IA o sin IA, tú decides.',
            on: 'Con la IA activada, two weeks ejecuta una herramienta de IA de línea de comandos instalada en tu computadora (Claude Code, Codex, GitHub Copilot o Antigravity) con tu propia cuenta y tu propio plan, o un modelo en tu propia computadora con Ollama. Nunca vemos lo que envías, y no te vendemos ningún plan de IA.',
            off: 'Con la IA desactivada, two weeks es una app completa para buscar empleo. No aparece ningún botón de IA, y no hay nada más que configurar ni que pagar.',
            features: {
                tailor: {
                    name: 'Adaptar CV',
                    body: 'Edita tu CV para ajustarlo a una vacante con lo que hay en tu bitácora. Tú aceptas o rechazas cada cambio.',
                },
                interview: {
                    name: 'Entrevístame',
                    body: 'Responde unas preguntas sobre un trabajo anterior y la IA redacta las entradas de la bitácora para que las guardes.',
                },
                research: {
                    name: 'Investigar con IA',
                    body: 'Una mirada más a fondo a una empresa a partir de la web, con una fuente para cada dato.',
                },
                read: {
                    name: 'Leer con IA',
                    body: 'Vuelve a leer una vacante cuando los datos de su página no se llenaron bien.',
                },
                spreadsheet: {
                    name: 'Ayuda con hojas de cálculo',
                    body: 'Relaciona las columnas de la hoja de cálculo que importas y ordena sus filas.',
                },
            },
        },

        applications: {
            title: 'Cada postulación, desde que la guardas hasta que firmas',
            lead: 'Registra cada paso del proceso de entrevistas y filtra por estado para ver qué sigue.',
            also: 'No todas las empresas avisan cuando te rechazan, así que two weeks puede marcar automáticamente como “Sin respuesta” las postulaciones que llevan cierto tiempo sin actividad.',
        },

        listing: {
            title: 'Pega un enlace y ahórrate la captura',
            lead: 'two weeks lee en la vacante el puesto, la empresa, el sueldo, la ubicación y la jornada, y guarda la descripción con la postulación, así que sigue ahí cuando la vacante ya no está publicada.',
            paste: 'En la app, pega el enlace de una vacante',
            read: 'Leer',
            exampleLabel: 'Vacante de ejemplo, leída en la app',
            add: 'Agregar una postulación',
            url: 'jobs.example.com/st-brigid-medical/registered-nurse-icu',
            fields: {
                title: { label: 'Puesto', value: 'Enfermería titulada, terapia intensiva' },
                company: { label: 'Empresa', value: 'St. Brigid Medical Center' },
                pay: { label: 'Sueldo', value: 'USD 44–56/h' },
                benefits: {
                    label: 'Prestaciones',
                    value: 'Seguro médico · Apoyo para estudios · Bono de contratación',
                },
                location: { label: 'Ubicación', value: 'Portland, OR' },
                workplace: { label: 'Modalidad', value: 'Presencial' },
                employment: { label: 'Jornada', value: 'Tiempo completo' },
                posted: { label: 'Fecha de publicación', value: '10 nov 2026' },
            },
            descriptionLabel: 'Descripción, guardada en Markdown',
            description: `**Sobre el puesto**
St. Brigid Medical Center busca personal de enfermería titulado para su unidad de terapia intensiva de adultos de 24 camas, con tres turnos nocturnos de 12 horas a la semana.

**Qué harás**
- Atender a dos pacientes en estado crítico por turno
- Trabajar con personal médico, terapeutas respiratorios y familias en cada plan de cuidados`,
            filled: ({ count }) =>
                `Se ${count === 1 ? 'llenó 1 campo' : `llenaron ${count} campos`} y la descripción.`,
            ai: {
                text: '<strong>Leer con IA.</strong> Cuando los datos de una vacante no se llenan bien, la IA vuelve a leer la página y completa lo que faltó.',
                button: 'Leer con IA',
                result: 'Se completaron el sueldo, la ubicación y la jornada',
            },
        },

        resumes: {
            title: 'CV y cartas de presentación, hechos en la app',
            lead: 'Escribe en Markdown y mira cómo se actualiza el PDF mientras escribes. Empieza con una plantilla, guarda una copia para cada postulación y marca la versión que enviaste.',
            style: 'El texto va aparte del diseño, así que puedes cambiar el estilo de un CV sin volver a escribirlo, o copiar el estilo de otro. Cada uno es un archivo de texto en tu computadora que se abre con cualquier editor.',
            checks: 'Cada documento pasa por revisiones, como el número de páginas y si un lector automático de CV puede leerlo.',
            ai: '<strong>Adaptar CV.</strong> La IA reescribe tu CV para el puesto a partir de la vacante y de tu bitácora. Señala las afirmaciones que tu bitácora no respalda, y tú aceptas o rechazas cada cambio.',
        },

        journal: {
            title: 'Recuerda lo que de verdad hiciste',
            lead: 'La bitácora guarda tus trabajos anteriores con más detalle del que cabe en un CV: proyectos, resultados, cifras y palabras de reconocimiento. Es la materia prima de cada CV que escribes.',
            ai: '<strong>Entrevístame.</strong> La IA te pregunta sobre un trabajo anterior, una pregunta a la vez, y redacta las entradas con tus respuestas. Tú las revisas y luego las guardas.',
        },

        offers: {
            title: 'Registra ofertas y compara tus opciones',
            lead: 'Deja que two weeks genere listas de pros y contras según los criterios que tú definas, para ayudarte a decidir.',
        },

        extras: {
            title: 'También en la app',
            items: {
                spreadsheet: {
                    title: 'Importar hojas de cálculo',
                    body: '¿Ya llevas el registro en una hoja de cálculo? Impórtala, con todo y enlaces.',
                    ai: 'Con la IA activada, puede relacionar las columnas por ti.',
                },
                contacts: {
                    title: 'Contactos',
                    body: 'Personas de reclutamiento, quienes te entrevistan y tus referencias, cada quien con su empresa y su postulación.',
                },
                report: {
                    title: 'Reporte de búsqueda de empleo',
                    body: '¿Recibes seguro de desempleo en Estados Unidos? Guarda un PDF de tu actividad de búsqueda, semana a semana, listo para entregar.',
                },
                goals: {
                    title: 'Metas y actividad',
                    body: 'Ponte una meta, sigue tu actividad y ve lo que se acerca.',
                },
            },
        },
    },

    pieces: {
        application: {
            label: 'Postulación de ejemplo',
            statuses: {
                saved: 'Guardada',
                applied: 'Enviada',
                phoneScreen: 'Llamada',
                interview: 'Entrevista',
                offer: 'Oferta',
                ghosted: 'Sin respuesta',
            },
            marketing: {
                title: 'Gerente de Marketing',
                company: 'Tidewell Health',
                pay: 'USD 92k–105k/año',
                pros: '3 pros · 1 contra · <b>Puntuación +7</b>',
                dates: {
                    saved: '28 oct',
                    applied: '30 oct',
                    phoneScreen: '6 nov',
                    interview: '17 nov',
                },
            },
            primaryTeacher: {
                title: 'Docente de 5.º de primaria',
                company: 'Maple Grove Elementary',
                pay: 'USD 54k–61k/año',
                dates: { saved: '29 sep', applied: '1 oct', interview: '20 oct', offer: '3 nov' },
            },
            englishTeacher: {
                title: 'Docente de Inglés',
                company: 'Ridgeview High School',
                pay: 'USD 58k–66k/año',
                dates: {
                    saved: '12 oct',
                    applied: '14 oct',
                    phoneScreen: '4 nov',
                    interview: '19 nov',
                },
            },
            scienceTeacher: {
                title: 'Docente de Ciencias',
                company: 'Cedar Hollow Middle School',
                dates: { saved: '15 sep', applied: '17 sep', ghosted: '8 oct' },
            },
        },

        upcoming: {
            label: 'Próximos eventos de ejemplo',
            heading: 'Próximos',
            interview: {
                month: 'NOV',
                day: '17',
                what: 'Entrevista',
                where: 'Gerente de Marketing · Tidewell Health',
                when: 'mar, 2:00 p.m.',
            },
            phoneScreen: {
                month: 'NOV',
                day: '19',
                what: 'Llamada',
                where: 'Líder de Marca · Larchmere Labs',
                when: 'jue, 10:30 a.m.',
            },
            deadline: {
                month: 'NOV',
                day: '20',
                what: 'Límite de la oferta',
                where: 'Dirección de Contenido · Kitepay',
                when: 'vie, 5:00 p.m.',
            },
        },

        goal: {
            label: 'Meta diaria de ejemplo',
            progress: ({ done, goal }) => `${done} de ${goal}`,
            heading: 'Meta de hoy',
            toGo: ({ count }) => `${count} por enviar`,
            sent: ({ count, days }) =>
                `${count} ${count === 1 ? 'postulación' : 'postulaciones'} en los últimos ${days} días`,
        },

        interview: {
            label: 'Entrevista con IA de ejemplo',
            heading: 'Entrevista: Coordinación de Voluntariado',
            question: '¿Qué cambió cuando empezaste a encargarte del registro de voluntarios?',
            answer: 'Los voluntarios de fin de semana aumentaron 62% en seis meses. Pasé el registro a internet y mandaba un mensaje de recordatorio un día antes de cada turno.',
            secondQuestion: '¿Cuántos voluntarios tienen ahora?',
            secondAnswer: 'Unos 1,400 activos.',
            drafted: 'Borrador para tu bitácora: “Rehíce el registro de voluntarios”',
        },

        journal: {
            label: 'Entrada de bitácora de ejemplo',
            job: 'Coordinación de Voluntariado',
            employer: 'Riverbend Food Bank · 2021 – Actualidad',
            entries: {
                signUp: {
                    kind: 'Proyecto',
                    title: 'Rehíce el registro de voluntarios',
                    dates: 'mar – sep 2024',
                    metrics: {
                        weekend: { figure: '62%', label: 'más voluntarios de fin de semana' },
                        active: { figure: '1,400', label: 'voluntarios activos' },
                    },
                    body: 'Pasé el registro a internet y mandaba un mensaje de recordatorio un día antes de cada turno.',
                    tags: { first: 'Voluntariado', second: 'Horarios' },
                },
                thanks: {
                    kind: 'Reconocimiento',
                    title: 'Agradecimiento en la reunión anual',
                    dates: 'jun 2024',
                    body: '“Ahora nunca nos falta gente en las entregas de los sábados”. — Dirección Ejecutiva',
                    tags: { first: 'Liderazgo' },
                },
                gala: {
                    kind: 'Logro',
                    title: 'Ayudé a recaudar USD 120k en la gala de primavera',
                    dates: '2023 – 2024',
                    body: 'Recluté y capacité a 80 voluntarios para el evento y coordiné la mesa de registro.',
                    tags: { first: 'Eventos', second: 'Recaudación' },
                },
            },
        },

        resume: {
            label: 'CV de ejemplo',
            name: 'Alex Morgan',
            contact: 'Denver, CO · alex@example.com',
            experience: 'Experiencia laboral',
            coordinator: {
                title: 'Coordinación de Marketing',
                company: 'Kestrel Labs',
                dates: '2022 – Actualidad',
                newsletter: 'Rehíce el boletín semanal: la tasa de apertura subió de 21% a 34%',
                campaigns: 'Dirigí 12 campañas para 3 lanzamientos de producto',
            },
            assistant: {
                title: 'Asistente de Marketing',
                company: 'Larchmere Labs',
                dates: '2019 – 2022',
                calendar: 'Administré un calendario anual de 40 eventos',
                following: 'Aumenté 60% los seguidores en redes sociales',
            },
            education: 'Formación académica',
            degree: { title: 'Licenciatura en Comunicación', dates: '2019' },
            pages: '1 página',
        },

        offer: {
            label: 'Comparación de ofertas de ejemplo',
            heading: 'Sueldo a lo largo del tiempo',
            base: 'Base',
            yearly: 'Anual',
            columns: {
                listed: {
                    name: 'Publicado',
                    note: 'Vacante',
                    base: 'USD 92k–105k',
                    yearly: '~USD 96k–110k',
                },
                offer: { name: 'Oferta', note: '6 nov', base: 'USD 98k', yearly: '~USD 104k' },
                counter: {
                    name: 'Tu contraoferta',
                    note: '10 nov',
                    base: 'USD 108k',
                    yearly: '~USD 115k',
                },
                revised: {
                    name: 'Oferta revisada',
                    note: '13 nov',
                    base: 'USD 105k',
                    yearly: '~USD 113k',
                },
            },
            reasons: 'Pros y contras <b>Puntuación +7</b>',
            team: '<b>+4</b> Me encantó el equipo que conocí',
            hybrid: '<b>+3</b> Híbrido, dos días en la oficina',
            pay: '<b>+2</b> El sueldo supera mi meta',
            commute: '<b>−2</b> 30 minutos de traslado',
        },
    },
}

export default es
