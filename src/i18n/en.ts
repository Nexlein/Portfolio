// Interface text in English (keys mirror fr.ts). Facts live in src/data/.
export const en = {
    meta: {
        breadcrumbHome: 'Home',
        imageAlt: 'Nielsen COMBE--BRACCIALE, AI & full-stack developer',
        home: {
            title: 'Nielsen COMBE--BRACCIALE — AI & Full-Stack Developer',
            description:
                'Nielsen COMBE--BRACCIALE (Nexlein), AI and full-stack developer, student at Epitech: local AI agents with RAG, tested web apps, Kubernetes deployments.'
        },
        cv: {
            title: 'Nielsen COMBE--BRACCIALE — CV · AI & Full-Stack Developer',
            description:
                'CV of Nielsen COMBE--BRACCIALE, AI and full-stack developer: local AI agents, RAG, web apps, Kubernetes, tests first.'
        },
        legal: {
            title: 'Legal notice and privacy — Nielsen COMBE--BRACCIALE',
            description:
                'Who publishes and hosts this site, how it counts its visits without cookies, and how to object to that measurement.'
        },
        notFound: {
            title: 'Page not found — Nielsen COMBE--BRACCIALE',
            description: 'This page does not exist. Back to the portfolio of Nielsen COMBE--BRACCIALE (Nexlein).'
        }
    },
    site: {
        nav: {
            label: 'Main navigation',
            skip: 'Skip to content',
            work: 'Work',
            path: 'Path',
            contact: 'Contact',
            cv: 'CV',
            language: 'Language',
            sections: 'Go to a section',
            theme: 'Choose a theme',
            pause: 'Pause animations'
        },
        themes: {
            midnight: 'Midnight',
            daylight: 'Daylight'
        },
        footer: {
            made: 'Made with coffee, time and tokens',
            email: 'Email',
            source: 'View the source',
            legal: 'Legal notice'
        }
    },
    home: {
        hero: {
            role: 'AI & Full-Stack Developer · Epitech',
            title1: 'Nexlein.',
            title2: 'AI that cites its sources.',
            title2b: 'Zero-downtime deploys.',
            title2c: 'End-to-end tested apps.',
            lede: 'I write the tests first and give coding agents written rules; CI checks every change. Third-year student at Epitech.',
            work: 'See the work',
            contact: 'Contact me',
            switch: 'Show another simulation',
            pause: 'Pause animations',
            scroll: 'Scroll down',
            sims: {
                valueIteration: {
                    name: 'Value iteration',
                    hint: 'Live value iteration. Your pointer is the reward. Tap or click to place a wall.'
                },
                flocking: {
                    name: 'Flocking agents',
                    hint: 'Live flocking agents. They chase your pointer. Tap or click to scare them.'
                },
                descent: {
                    name: 'Gradient descent',
                    hint: 'Live gradient descent. Your pointer is the minimum. Tap or click to add a hill.'
                },
                neural: {
                    name: 'Neural network',
                    hint: 'Live neural network. Your pointer fires neurons. Tap or click to send a pulse.'
                }
            }
        },
        featured: {
            label: 'Start here'
        },
        work: {
            title1: '{n} projects.',
            title2: 'One network.',
            sub: 'Projects connect where they share skills.',
            subDesk: 'Hover one to see its links, or light up a domain.',
            ask: 'Light up a domain',
            mapLabel:
                'Projects as a network: the most recent closest to the center, links join projects that share skills (brighter = more similar). Hover or focus a project to preview it; select it to open its page.',
            more: 'Showing {shown} of {n}.',
            seeAll: 'See all projects',
            viewLabel: 'Projects view',
            viewMap: 'Map',
            viewList: 'List',
            showMore: 'Show {n} more',
            showLess: 'Show less',
            now: 'Now',
            open: 'Open project',
            similar: '{s}% overlap',
            periods: {
                Tek1: 'year 1 · 2024-25',
                Tek2: 'year 2 · 2025-26',
                Tek3: 'year 3 · 2026-27',
                Personal: 'personal · 2026'
            }
        },
        domains: {
            ai: 'AI',
            fullstack: 'Full-stack',
            systems: 'Systems',
            graphical: 'Graphics & games',
            devops: 'DevOps'
        },
        domainsShort: {
            ai: 'AI',
            fullstack: 'Full-stack',
            systems: 'Systems',
            graphical: 'Graphics',
            devops: 'DevOps'
        },
        path: {
            title1: 'The path so far.',
            title2: 'Every checkpoint earned.',
            symbol: 'Skills · toolbox index',
            over: 'past {n} months',
            over1: 'past month',
            since: 'since {d}',
            beforeEpitech: 'Before Epitech',
            range: 'Time range',
            ranges: { '1m': '1M', '6m': '6M', '1y': '1Y', max: 'Max' },
            rangeNames: { '1m': '1 month', '6m': '6 months', '1y': '1 year', max: 'All time' },
            aria: 'Distinct skills over time: {n} today.',
            table: { caption: 'Distinct skills at each step', month: 'Month', skills: 'Skills', step: 'Step' },
            skills: '{n} skills',
            shipped: '{p} started',
            prevStep: 'Previous step',
            nextStep: 'Next step'
        },
        numbers: {
            heat: 'Domains by period',
            heatTitle: 'Where the projects sit',
            prev: 'Previous charts',
            next: 'Next charts',
            sub: 'Every chart below is calculated from the projects themselves.',
            other: 'Other',
            infra: 'Infra / config',
            projects: 'projects',
            coverage: 'Breadth',
            domains: '{n} domains',
            periods: 'Periods',
            byPeriod: '{n} projects, by period',
            languages: 'Languages',
            languagesTitle: 'Main language, by period',
            growth: 'Growth',
            growthTitle: 'New skills, by period',
            mostUsed: 'Most used',
            distinct: '{n} skills in projects · {t} in all',
            thisYear: 'Past year',
            newSkills: '{n} new skills in 12 months'
        },
        method: {
            title1: 'How I work.',
            title2: 'Fast, and checked.',
            test: {
                title: 'Tests first',
                body: 'I write the test before the code, whether the code comes from me or from an agent. Every commit runs the unit tests, every pull request runs them again in CI with the browser tests, and nothing reaches production until CI passes.'
            },
            agents: {
                title: 'Agents with guardrails',
                body: 'Coding agents work inside rules I wrote: a conventions file, a code map rebuilt on every commit, and permissions that keep them away from what they must not touch. Sometimes I write the code, sometimes I direct the agents and review what they produce.'
            },
            compound: {
                title: 'Each project speeds up the next',
                body: 'Technical choices are written down with their reason (36 decision records on Bernstein), and each project leaves scripts, tests and rules that the next one builds on.'
            },
            source: 'See how this site is built'
        },
        contact: {
            title1: 'Get in touch.',
            title2: 'Email is fastest.',
            talk: 'Questions about a project? Write to me.',
            copy: 'Copy email',
            copied: 'Email copied'
        }
    },
    notFound: {
        line1: 'Nothing here.',
        line2: 'That page does not exist.',
        text: 'The link may be old or mistyped. Everything lives on the home page.',
        home: 'Back home',
        work: 'See the work'
    },
    projectPage: {
        back: 'All projects',
        site: 'Visit the site',
        code: 'View the code',
        started: 'Started',
        domain: 'Domain',
        period: 'Period',
        stack: 'Stack',
        team: 'Team',
        solo: 'Solo',
        people: '{n} people',
        role: 'My role',
        result: 'Result',
        related1: 'Connected projects.',
        related2: 'Where the skills lead next.',
        shares: 'Shares',
        sameDomain: 'Same domain: {domain}',
        overlap: '{n}% overlap',
        gallery: 'Screenshots',
        image: 'Image {i} of {n}',
        prev: 'Previous image',
        next: 'Next image',
        video: 'Demo video: {p}'
    },
    cv: {
        controls: {
            label: 'Curriculum vitae · A4',
            qr: 'QR code to the portfolio',
            print: 'Print',
            pdf: 'Download PDF'
        },
        hero: {
            role: 'AI & Full-Stack Developer',
            summary:
                'AI agents, web apps and their deployment, built with tests first, coding agents under written rules and CI on every change.'
        },
        sections: {
            experience: 'Experience',
            skills: 'Skills',
            fullstack: 'Full-stack, infra & C++ projects',
            ai: 'AI projects',
            education: 'Education',
            certs: 'Certifications'
        }
    },
    // The owner's approved text: change it with him, in both languages (docs/content.md)
    legal: {
        title: 'Legal notice and privacy',
        publisher: {
            title: 'Publisher',
            text: 'Nielsen COMBE--BRACCIALE, as a private individual. Contact: {email}.'
        },
        hosting: {
            title: 'Hosting',
            text: 'Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, United States. {contact}'
        },
        audience: {
            title: 'Audience measurement',
            text: 'This site counts its visits with Vercel Web Analytics, without cookies. Each visit is recognised by an anonymous identifier computed from the request. It changes every day and cannot follow anyone from one day or one site to the next. For each page view, the site records the page, the referring page, the country, region and city, the operating system, the browser and the device type. No IP address is kept.',
            controller: 'Controller: Nielsen COMBE--BRACCIALE (contact above).',
            purpose: 'Purpose: knowing which pages are read, to improve the site.',
            basis: 'Legal basis: legitimate interest (GDPR, Article 6(1)(f)).',
            processor:
                'Processor: Vercel Inc., in the United States, certified under the EU-U.S. Data Privacy Framework.',
            retention:
                "Retention: the day's identifier is deleted after 24 hours; Vercel keeps the aggregated statistics.",
            rights: 'You can object to this measurement with the button below. For your rights of access, rectification and erasure, write to the address above. You may also complain to the CNIL ({cnil}).'
        },
        optOut: {
            stop: 'Stop counting my visits',
            stopped: 'Your visits are no longer counted on this browser.',
            resume: 'Count them again'
        },
        data: {
            title: 'Other data',
            text: 'nexlein.dev has no form and collects nothing else. Your choices (theme, language, the animation pause, the map or list view, and your objection to the audience measurement) stay in your browser and are sent nowhere.'
        },
        asciarium: {
            title: 'Asciarium',
            intro: 'Asciarium ({site}) is a shared aquarium where anyone can add an ASCII fish. To do this, the site handles:',
            fish: 'your fish: its name, shapes, colours, size, number and creation date. It is public and kept until it is removed; reports from three networks within 24 hours hide it until the controller decides (five fish a day at most are hidden this way). After removal, only its number and identifier remain, so the number is never given again and the site can tell your browser its fish is gone;',
            links: "your fish's links, if you add any (LinkedIn, GitHub, website). They are public, shown with your fish, and no one checks them. You can change or remove them while your fish swims; they go with your fish, and the controller may remove them;",
            cookie: "a '__Host-fish' cookie, set when you make a fish, holding its signed identifier. The site uses it to recognise your fish when you come back, to refuse a second fish and to accept your reports. It lasts 400 days, renewed on each visit, even after your fish is removed. It serves only your fish, so it needs no consent;",
            network:
                "two one-way codes of your network, computed on each visit from your IP address (IPv6: its /64) and from its range (IPv4 /24, IPv6 /48) with a secret key and the day's date, so they change every day. They hold back abuse (bots, mass reports, repeated link changes). The database deletes them within 24 hours; a server that counted your visits forgets them at its first request of the next day (UTC), or when it shuts down. Asciarium never stores the IP address itself;",
            reports:
                "your reports: the reported fish, your fish's identifier, the code of your network's range and the time, deleted after 24 hours.",
            browser:
                'Theme, language and pause, if you choose them, stay in your browser and are sent nowhere. Asciarium has no audience measurement and loads nothing from other sites.',
            controller: 'Controller: Nielsen COMBE--BRACCIALE (contact above).',
            purpose:
                'Purpose: showing your fish and its links, finding it again when you return, and protecting the aquarium from abuse.',
            basis: 'Legal basis: legitimate interest (GDPR, Article 6(1)(f)), to show the fish you chose to add and to protect the aquarium from abuse.',
            processors:
                "Processors: Vercel Inc. (hosting; the site's functions run in Frankfurt, its pages are served from Vercel's worldwide network; United States, Data Privacy Framework); Upstash, Inc. (database, hosted in Frankfurt, standard contractual clauses and Data Privacy Framework).",
            retention:
                "Retention: the fish and its links until it is removed, then its number and identifier for as long as the aquarium runs; the cookie 400 days; reports 24 hours at most; the codes 24 hours at most in the database, and in a server's memory until its first request of the next day or its shutdown. The controller keeps one backup of the fish (never codes or reports) on a personal computer; each new backup replaces the last. Vercel keeps its request logs, which hold the IP address and the browser used, under its own policy.",
            rights: "To have a fish or its links removed, yours or anyone's: an email to the address above with its number. You can also report a fish from the list of fish; your reports count once your own fish is a day old. You can exercise your rights of access, rectification, erasure, restriction and objection at the same address. You may also complain to the CNIL ({cnil})."
        },
        content: {
            title: 'Content',
            text: 'Unless stated otherwise, the texts, images and videos belong to their author.'
        }
    }
};
