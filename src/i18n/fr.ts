// Interface text in French (keys mirror en.ts). Facts live in src/data/.
export const fr = {
    meta: {
        breadcrumbHome: 'Accueil',
        imageAlt: 'Nielsen COMBE--BRACCIALE, développeur IA et full-stack',
        home: {
            title: 'Nielsen COMBE--BRACCIALE — Développeur IA et full-stack',
            description:
                'Nielsen COMBE--BRACCIALE (Nexlein), développeur IA et full-stack, étudiant à Epitech : agents IA locaux, RAG, applis web testées, Kubernetes.'
        },
        cv: {
            title: 'Nielsen COMBE--BRACCIALE — CV · Développeur IA et full-stack',
            description:
                "CV de Nielsen COMBE--BRACCIALE, développeur IA et full-stack : agents IA locaux, RAG, applications web, Kubernetes, tests d'abord."
        },
        legal: {
            title: 'Mentions légales et confidentialité — Nielsen COMBE--BRACCIALE',
            description:
                'Qui édite et héberge ce site, comment il compte ses visites sans cookie, et comment vous opposer à cette mesure.'
        },
        notFound: {
            title: 'Page introuvable — Nielsen COMBE--BRACCIALE',
            description: "Cette page n'existe pas. Retour au portfolio de Nielsen COMBE--BRACCIALE (Nexlein)."
        }
    },
    site: {
        nav: {
            label: 'Navigation principale',
            skip: 'Aller au contenu',
            work: 'Projets',
            path: 'Parcours',
            contact: 'Contact',
            cv: 'CV',
            language: 'Langue',
            sections: 'Aller à une section',
            theme: 'Choisir un thème',
            pause: 'Mettre les animations en pause'
        },
        themes: {
            midnight: 'Minuit',
            daylight: 'Plein jour'
        },
        footer: {
            made: 'Fait avec du café, du temps et des tokens',
            email: 'E-mail',
            source: 'Voir le code source',
            legal: 'Mentions légales'
        }
    },
    home: {
        hero: {
            role: 'Développeur IA et full-stack · Epitech',
            title1: 'Nexlein.',
            title2: 'IA qui cite ses sources.',
            title2b: 'Mises à jour sans coupure.',
            title2c: 'Web testé de bout en bout.',
            lede: "J'écris d'abord les tests et je donne des règles écrites aux agents de codage ; la CI vérifie chaque changement. Étudiant en 3e année à Epitech.",
            work: 'Voir les projets',
            contact: 'Me contacter',
            switch: 'Changer de simulation',
            pause: 'Mettre les animations en pause',
            scroll: 'Faire défiler',
            sims: {
                valueIteration: {
                    name: 'Itération sur les valeurs',
                    hint: 'Itération sur les valeurs en direct. Votre pointeur est la récompense. Touchez ou cliquez pour poser un mur.'
                },
                flocking: {
                    name: 'Agents en essaim',
                    hint: 'Essaim en direct. Les agents suivent votre pointeur. Touchez ou cliquez pour les disperser.'
                },
                descent: {
                    name: 'Descente de gradient',
                    hint: 'Descente de gradient en direct. Votre pointeur est le minimum. Touchez ou cliquez pour ajouter une colline.'
                },
                neural: {
                    name: 'Réseau de neurones',
                    hint: 'Réseau de neurones en direct. Votre pointeur active les neurones. Touchez ou cliquez pour envoyer une impulsion.'
                }
            }
        },
        featured: {
            label: 'Pour commencer'
        },
        work: {
            title1: '{n} projets.',
            title2: 'Un seul réseau.',
            sub: 'Les projets sont reliés par leurs compétences communes.',
            subDesk: 'Survolez un projet pour voir ses liens, ou activez un domaine.',
            ask: 'Activer un domaine',
            mapLabel:
                'Les projets en réseau : les plus récents au centre, reliés quand ils partagent des compétences (lien plus lumineux = plus proches). Survolez ou sélectionnez un projet pour un aperçu ; validez pour ouvrir sa page.',
            more: '{shown} projets affichés sur {n}.',
            seeAll: 'Voir tous les projets',
            viewLabel: 'Affichage des projets',
            viewMap: 'Carte',
            viewList: 'Liste',
            showMore: 'Voir {n} de plus',
            showLess: 'Voir moins',
            now: 'En ce moment',
            open: 'Voir le projet',
            similar: '{s} % en commun',
            periods: {
                Tek1: '1re année · 2024-25',
                Tek2: '2e année · 2025-26',
                Tek3: '3e année · 2026-27',
                Personal: 'perso · 2026'
            }
        },
        domains: {
            ai: 'IA',
            fullstack: 'Full-stack',
            systems: 'Systèmes',
            graphical: 'Rendu et jeux',
            devops: 'DevOps'
        },
        domainsShort: {
            ai: 'IA',
            fullstack: 'Full-stack',
            systems: 'Systèmes',
            graphical: 'Rendu et jeux',
            devops: 'DevOps'
        },
        path: {
            title1: 'Le parcours.',
            title2: 'Étape par étape.',
            symbol: 'Compétences · indice de la boîte à outils',
            over: 'sur {n} mois',
            over1: 'sur 1 mois',
            since: 'depuis {d}',
            beforeEpitech: 'Avant Epitech',
            range: 'Période',
            ranges: { '1m': '1M', '6m': '6M', '1y': '1A', max: 'Max' },
            rangeNames: { '1m': '1 mois', '6m': '6 mois', '1y': '1 an', max: 'Depuis le début' },
            aria: "Compétences distinctes au fil du temps : {n} aujourd'hui.",
            table: {
                caption: 'Compétences distinctes à chaque étape',
                month: 'Mois',
                skills: 'Compétences',
                step: 'Étape'
            },
            skills: '{n} compétences',
            shipped: 'Début de {p}',
            prevStep: 'Étape précédente',
            nextStep: 'Étape suivante'
        },
        numbers: {
            heat: 'Domaines par période',
            heatTitle: 'Où se placent les projets',
            prev: 'Graphiques précédents',
            next: 'Graphiques suivants',
            sub: 'Tous les graphiques ci-dessous sont calculés à partir des projets.',
            other: 'Autres',
            infra: 'Infra / config',
            projects: 'projets',
            coverage: 'Étendue',
            domains: '{n} domaines',
            periods: 'Périodes',
            byPeriod: '{n} projets, par période',
            languages: 'Langages',
            languagesTitle: 'Langage principal, par période',
            growth: 'Progression',
            growthTitle: 'Nouvelles compétences, par période',
            mostUsed: 'Les plus utilisées',
            distinct: '{n} dans les projets · {t} au total',
            thisYear: 'Sur un an',
            newSkills: '{n} nouvelles compétences en 12 mois'
        },
        method: {
            title1: 'Comment je travaille.',
            title2: 'Vite, et vérifié.',
            test: {
                title: "Les tests d'abord",
                body: "J'écris le test avant le code, que le code vienne de moi ou d'un agent. Chaque commit lance les tests unitaires, chaque pull request les relance en CI avec les tests de bout en bout, et rien n'arrive en production sans que la CI passe."
            },
            agents: {
                title: 'Des agents sous contrôle',
                body: "Les agents de codage travaillent selon des règles que j'ai écrites : un fichier de conventions, une carte du code régénérée à chaque commit, et des permissions qui les tiennent à l'écart de ce qu'ils ne doivent pas toucher. Parfois j'écris le code, parfois je dirige les agents et je relis ce qu'ils produisent."
            },
            compound: {
                title: 'Chaque projet accélère le suivant',
                body: "Les choix techniques sont consignés avec leur justification (36 décisions documentées sur Bernstein), et chaque projet laisse des scripts, des tests et des règles sur lesquels le suivant s'appuie."
            },
            source: 'Voir comment ce site est construit'
        },
        contact: {
            title1: 'Prenons contact.',
            title2: 'Le plus rapide : un e-mail.',
            talk: 'Une question sur un projet ? Écrivez-moi.',
            copy: "Copier l'e-mail",
            copied: 'E-mail copié'
        }
    },
    notFound: {
        line1: 'Rien ici.',
        line2: "Cette page n'existe pas.",
        text: "Le lien est peut-être ancien ou mal tapé. Tout se trouve sur la page d'accueil.",
        home: "Retour à l'accueil",
        work: 'Voir les projets'
    },
    projectPage: {
        back: 'Tous les projets',
        site: 'Voir le site',
        code: 'Voir le code',
        started: 'Début',
        domain: 'Domaine',
        period: 'Période',
        stack: 'Stack',
        team: 'Équipe',
        solo: 'Solo',
        people: '{n} personnes',
        role: 'Mon rôle',
        result: 'Résultat',
        related1: 'Projets liés.',
        related2: 'Où mènent ces compétences.',
        shares: 'En commun :',
        sameDomain: 'Même domaine : {domain}',
        overlap: '{n} % en commun',
        gallery: "Captures d'écran",
        image: 'Image {i} sur {n}',
        prev: 'Image précédente',
        next: 'Image suivante',
        video: 'Vidéo de démonstration : {p}'
    },
    cv: {
        controls: {
            label: 'Curriculum vitae · A4',
            qr: 'QR code vers le portfolio',
            print: 'Imprimer',
            pdf: 'Télécharger le PDF'
        },
        hero: {
            role: 'Développeur IA et full-stack',
            summary:
                "Des agents IA, des applications web et leur déploiement, construits avec les tests d'abord, des agents de codage encadrés par des règles écrites et la CI sur chaque changement."
        },
        sections: {
            experience: 'Expérience',
            skills: 'Compétences',
            fullstack: 'Projets full-stack, infra et C++',
            ai: 'Projets IA',
            education: 'Formation',
            certs: 'Certifications'
        }
    },
    // The owner's approved text: change it with him, in both languages (docs/content.md)
    legal: {
        title: 'Mentions légales et confidentialité',
        publisher: {
            title: 'Éditeur',
            text: 'Nielsen COMBE--BRACCIALE, à titre personnel. Contact : {email}.'
        },
        hosting: {
            title: 'Hébergement',
            text: 'Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis. {contact}'
        },
        audience: {
            title: "Mesure d'audience",
            text: "Ce site compte ses visites avec Vercel Web Analytics, sans cookie. Chaque visite est reconnue par un identifiant anonyme calculé à partir de la requête. Il change chaque jour et ne permet de suivre personne d'un jour à l'autre ni d'un site à l'autre. Pour chaque page vue sont enregistrés : la page, la page d'origine, le pays, la région et la ville, le système, le navigateur et le type d'appareil. Aucune adresse IP n'est conservée.",
            controller: 'Responsable du traitement : Nielsen COMBE--BRACCIALE (contact ci-dessus).',
            purpose: 'But : savoir quelles pages sont lues, pour améliorer le site.',
            basis: "Base légale : l'intérêt légitime (RGPD, article 6.1.f).",
            processor:
                "Sous-traitant : Vercel Inc., aux États-Unis, certifié au Data Privacy Framework entre l'Union européenne et les États-Unis.",
            retention:
                "Durée : l'identifiant du jour est supprimé au bout de 24 heures ; les statistiques agrégées sont conservées par Vercel.",
            rights: "Vous pouvez vous opposer à cette mesure avec le bouton ci-dessous. Pour vos droits d'accès, de rectification et d'effacement, écrivez à l'adresse ci-dessus. Vous pouvez aussi saisir la CNIL ({cnil})."
        },
        optOut: {
            stop: 'Ne plus compter mes visites',
            stopped: 'Vos visites ne sont plus comptées sur ce navigateur.',
            resume: 'Compter à nouveau'
        },
        data: {
            title: 'Autres données',
            text: "Le site nexlein.dev n'a pas de formulaire et ne collecte rien d'autre. Vos choix (thème, langue, pause des animations, vue en carte ou en liste, et votre opposition à la mesure d'audience) restent dans votre navigateur et ne sont envoyés nulle part."
        },
        asciarium: {
            title: 'Asciarium',
            intro: 'Asciarium ({site}) est un aquarium partagé : chacun peut y ajouter un poisson en ASCII. Pour cela, le site traite :',
            fish: "votre poisson : son nom, ses formes, ses couleurs, sa taille, son numéro et sa date de création. Il est public et conservé jusqu'à sa suppression ; trois signalements venus de trois réseaux en 24 heures le masquent jusqu'à la décision du responsable (cinq poissons par jour au plus sont masqués ainsi). Après sa suppression, seuls son numéro et son identifiant restent, pour que ce numéro ne soit jamais redonné et que le site puisse dire à votre navigateur que son poisson n'existe plus ;",
            links: 'les liens de votre poisson, si vous en ajoutez (LinkedIn, GitHub, site web). Ils sont publics, affichés avec votre poisson, et personne ne les vérifie. Vous pouvez les changer ou les retirer tant que votre poisson nage ; ils disparaissent avec lui, et le responsable peut les retirer ;',
            cookie: "un cookie « __Host-fish », posé quand vous créez un poisson, qui contient son identifiant signé. Il permet au site de reconnaître votre poisson à votre retour, de refuser un second poisson et d'accepter vos signalements. Il dure 400 jours et se renouvelle à chaque visite, même après la suppression de votre poisson. Il ne sert qu'à votre poisson, il est donc exempté de consentement ;",
            network:
                "deux empreintes de votre réseau, calculées à sens unique à chaque visite à partir de votre adresse IP (en IPv6, son /64) et de sa plage (IPv4 /24, IPv6 /48), avec une clé secrète et la date du jour, si bien qu'elles changent chaque jour. Elles servent à freiner les abus (robots, signalements en masse, changements de liens à répétition). La base de données les efface au bout de 24 heures au plus ; un serveur qui a compté vos visites les oublie à sa première requête du lendemain (heure UTC), ou à son arrêt. Asciarium n'enregistre jamais l'adresse IP elle-même ;",
            reports:
                "vos signalements : le poisson signalé, l'identifiant de votre poisson, l'empreinte de la plage de votre réseau et l'heure, effacés au bout de 24 heures.",
            browser:
                "Le thème, la langue et la pause, si vous les choisissez, restent dans votre navigateur et ne sont envoyés nulle part. Asciarium n'a pas de mesure d'audience et ne charge rien depuis d'autres sites.",
            controller: 'Responsable du traitement : Nielsen COMBE--BRACCIALE (contact ci-dessus).',
            purpose:
                "But : afficher votre poisson et ses liens, le retrouver à votre retour et protéger l'aquarium des abus.",
            basis: "Base légale : l'intérêt légitime (RGPD, article 6.1.f), pour afficher le poisson que vous avez choisi d'ajouter et protéger l'aquarium des abus.",
            processors:
                'Sous-traitants : Vercel Inc. (hébergement ; les fonctions du site tournent à Francfort, ses pages sont servies par le réseau mondial de Vercel ; États-Unis, Data Privacy Framework) ; Upstash, Inc. (base de données, hébergée à Francfort, clauses contractuelles types et Data Privacy Framework).',
            retention:
                "Durées : le poisson et ses liens jusqu'à sa suppression, puis son numéro et son identifiant tant que l'aquarium existe ; le cookie 400 jours ; les signalements 24 heures au plus ; les empreintes 24 heures au plus dans la base de données, et dans la mémoire d'un serveur jusqu'à sa première requête du lendemain ou son arrêt. Le responsable garde une sauvegarde des poissons (jamais des empreintes ni des signalements) sur son ordinateur ; chaque nouvelle sauvegarde remplace la précédente. Vercel garde ses journaux de requêtes, qui contiennent l'adresse IP et le navigateur utilisé, selon sa propre politique.",
            rights: "Pour faire retirer un poisson ou ses liens, le vôtre ou un autre : un e-mail à l'adresse ci-dessus avec son numéro. Vous pouvez aussi signaler un poisson depuis la liste des poissons ; vos signalements comptent une fois que votre poisson nage depuis un jour. Vos droits d'accès, de rectification, d'effacement, de limitation et d'opposition s'exercent à la même adresse. Vous pouvez aussi saisir la CNIL ({cnil})."
        },
        content: {
            title: 'Contenus',
            text: 'Sauf mention contraire, les textes, images et vidéos appartiennent à leur auteur.'
        }
    }
};
