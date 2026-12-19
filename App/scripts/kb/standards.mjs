// International standards that cover the same ground as the national (mostly US) sources the drafts cite.
// FOUNDATION §3.9: cite international standards (ISO, IEC, CEN/EN) first and national ones second.
//
// Each record names the national sources it parallels in `counterpartOf`. No claim cites these records
// yet: an international standard may set different limits from the US source, so a reviewer must read it
// and decide which claims it supports before adding it to a claim's sourceIds.
//
// Added on 16 December 2026, with AI assistance, from each publisher's catalogue entry: number, edition,
// title and scope only. Nobody has read the standards' full text for this collection yet.

const ADDED = 'Added on 2026-12-16, with AI assistance, from the publisher\'s catalogue entry. No claim cites it yet.';
const PAYWALLED = 'Copyrighted standard sold by the publisher and its national members; cited for facts only';

const standard = ({ notes, ...record }) => ({
  kind: 'standard',
  license: PAYWALLED,
  rights: 'reference-only',
  accessedAt: '',
  ...record,
  notes: `${notes} ${ADDED}`,
});

export const INTERNATIONAL_STANDARDS = [
  // Measuring tools: US Army TM 9-243
  standard({
    id: 'src-iso-13385-1-2019',
    title: 'ISO 13385-1:2019 Geometrical product specifications (GPS) — Dimensional measuring equipment — Part 1: Design and metrological characteristics of callipers',
    url: 'https://www.iso.org/standard/71149.html',
    authors: 'ISO/TC 213',
    locator: 'ISO 13385-1:2019, edition 2',
    counterpartOf: ['src-army-tm9-243'],
    notes: 'Design and metrological characteristics of vernier, dial and digital callipers. Parallels the calliper sections of the US Army manual.',
  }),
  standard({
    id: 'src-iso-3611-2023',
    title: 'ISO 3611:2023 Geometrical product specifications (GPS) — Dimensional measuring equipment — Design and metrological characteristics of micrometers for external measurements',
    url: 'https://www.iso.org/standard/77951.html',
    authors: 'ISO/TC 213',
    locator: 'ISO 3611:2023, edition 3',
    counterpartOf: ['src-army-tm9-243'],
    notes: 'Design and metrological characteristics of analogue and digital external micrometers. Parallels the micrometer sections of the US Army manual.',
  }),
  standard({
    id: 'src-iso-1-2022',
    title: 'ISO 1:2022 Geometrical product specifications (GPS) — Standard reference temperature for the specification of geometrical and dimensional properties',
    url: 'https://www.iso.org/standard/80702.html',
    authors: 'ISO/TC 213',
    locator: 'ISO 1:2022, edition 4',
    counterpartOf: ['src-army-tm9-243'],
    notes: 'Fixes 20 °C as the temperature at which dimensions are specified, because parts and gauges expand with heat.',
  }),

  // Measurement uncertainty, hashing and archiving: NIST FIPS 180-4, NIST TN 1297 and Library of Congress
  standard({
    id: 'src-jcgm-100-2008',
    title: 'JCGM 100:2008 Evaluation of measurement data — Guide to the expression of uncertainty in measurement (GUM)',
    url: 'https://doi.org/10.59161/JCGM100-2008E',
    authors: 'Joint Committee for Guides in Metrology (JCGM)',
    locator: 'DOI: 10.59161/JCGM100-2008E (published 2008: the 1995 GUM with minor corrections)',
    license: 'Free to download from the BIPM; copyright JCGM; cited for facts only',
    counterpartOf: ['src-nist-fips180-tn1297-loc'],
    notes: 'The international guide on which NIST TN 1297 is based: Type A and Type B evaluation, combined and expanded uncertainty.',
  }),
  standard({
    id: 'src-iso-iec-10118-3-2018',
    title: 'ISO/IEC 10118-3:2018 IT Security techniques — Hash-functions — Part 3: Dedicated hash-functions',
    url: 'https://www.iso.org/standard/67116.html',
    authors: 'ISO/IEC JTC 1/SC 27',
    locator: 'ISO/IEC 10118-3:2018, edition 4 (confirmed 2024)',
    counterpartOf: ['src-nist-fips180-tn1297-loc', 'src-nist-fips-180-4'],
    notes: 'Specifies dedicated hash-functions, including the SHA-2 family to which SHA-256 belongs. Parallels FIPS 180-4.',
  }),
  standard({
    id: 'src-iso-14721-2025',
    title: 'ISO 14721:2025 Space Data System Practices — Reference model for an open archival information system (OAIS)',
    url: 'https://www.iso.org/standard/87471.html',
    authors: 'ISO/TC 20/SC 13 (with CCSDS)',
    locator: 'ISO 14721:2025, edition 3',
    counterpartOf: ['src-nist-fips180-tn1297-loc', 'src-loc-sustainability-factors'],
    notes: 'Reference model for archives that preserve information for a designated community: ingest, storage, data management and access. Parallels the Library of Congress digital-preservation guidance.',
  }),

  // Digital signatures: NIST FIPS 186-5
  standard({
    id: 'src-rfc-8032',
    title: 'RFC 8032: Edwards-Curve Digital Signature Algorithm (EdDSA)',
    url: 'https://doi.org/10.17487/RFC8032',
    kind: 'other',
    authors: 'Simon Josefsson, Ilari Liusvaara',
    locator: 'DOI: 10.17487/RFC8032 (Internet Research Task Force, January 2017)',
    license: 'IETF Trust copyright; cited for facts only',
    counterpartOf: ['src-nist-fips186-5'],
    notes: 'Specifies Ed25519 and Ed448 with test vectors; FIPS 186-5 adopted EdDSA from it. An Informational RFC, not an Internet Standard.',
  }),

  // Electrical safety: OSHA
  standard({
    id: 'src-iec-60364-4-41',
    title: 'IEC 60364-4-41:2005+AMD1:2017 Low-voltage electrical installations — Part 4-41: Protection for safety — Protection against electric shock',
    url: 'https://webstore.iec.ch/en/publication/60169',
    authors: 'IEC TC 64',
    locator: 'IEC 60364-4-41:2005+AMD1:2017 CSV, edition 5.1 (includes the 2018 corrigendum)',
    counterpartOf: ['src-osha-electrical'],
    notes: 'Basic, fault and additional protection against electric shock, including automatic disconnection and residual-current devices (RCDs). Additional protection in European installations uses RCDs rated at 30 mA or less, a different rule from the roughly 5 mA US GFCI trip level in the OSHA source.',
  }),
  standard({
    id: 'src-iec-60479-1-2018',
    title: 'IEC 60479-1:2018 Effects of current on human beings and livestock — Part 1: General aspects',
    url: 'https://webstore.iec.ch/en/publication/62980',
    authors: 'IEC TC 64',
    locator: 'IEC 60479-1:2018',
    counterpartOf: ['src-osha-electrical'],
    notes: 'Time–current zones for the physiological effects of shock current through the body. Parallels the shock-current thresholds in the OSHA source.',
  }),

  // Boat stability: US Coast Guard
  standard({
    id: 'src-iso-12217-3-2022',
    title: 'ISO 12217-3:2022 Small craft — Stability and buoyancy assessment and categorization — Part 3: Boats of hull length less than 6 m',
    url: 'https://www.iso.org/standard/79074.html',
    authors: 'ISO/TC 188',
    locator: 'ISO 12217-3:2022, edition 4',
    counterpartOf: ['src-uscg-stability'],
    notes: 'Stability and buoyancy tests that place an intact boat under 6 m in design category C or D. Canoes and kayaks are outside its scope.',
  }),

  // Rainwater harvesting: Texas Water Development Board
  standard({
    id: 'src-en-16941-1-2024',
    title: 'EN 16941-1:2024 On-site non-potable water systems — Part 1: Systems for the use of rainwater',
    url: 'https://evs.ee/en/evs-en-16941-1-2024',
    authors: 'CEN (European Committee for Standardization)',
    locator: 'EN 16941-1:2024 (replaces EN 16941-1:2018); national editions include DIN EN, NF EN, SS-EN and BS EN 16941-1:2024',
    counterpartOf: ['src-twdb-rainwater'],
    notes: 'Design, sizing, installation, commissioning and maintenance of rainwater systems for non-potable use. Drinking water, food preparation and personal hygiene are outside its scope.',
  }),

  // Solar water heating: US Department of Energy
  standard({
    id: 'src-iso-9806-2025',
    title: 'ISO 9806:2025 Solar energy — Solar thermal collectors — Test methods',
    url: 'https://www.iso.org/standard/78801.html',
    authors: 'ISO/TC 180',
    locator: 'ISO 9806:2025, edition 3',
    counterpartOf: ['src-doe-thermosiphon'],
    notes: 'Test methods for the durability, reliability, safety and thermal performance of solar collectors.',
  }),
  standard({
    id: 'src-en-12976-1-2021',
    title: 'EN 12976-1:2021 Thermal solar systems and components — Factory made systems — Part 1: General requirements',
    url: 'https://www.evs.ee/en/evs-en-12976-1-2021',
    authors: 'CEN (European Committee for Standardization)',
    locator: 'EN 12976-1:2021 (replaces EN 12976-1:2017)',
    counterpartOf: ['src-doe-thermosiphon'],
    notes: 'Durability, reliability and safety requirements for factory-made solar water heating systems, including thermosiphon systems. Test methods are in EN 12976-2.',
  }),

  // Solar photovoltaics: US Department of Energy
  standard({
    id: 'src-iec-61215-1-2021',
    title: 'IEC 61215-1:2021 Terrestrial photovoltaic (PV) modules — Design qualification and type approval — Part 1: Test requirements',
    url: 'https://webstore.iec.ch/en/publication/61345',
    authors: 'IEC TC 82',
    locator: 'IEC 61215-1:2021, edition 2.0',
    counterpartOf: ['src-doe-solar-pv'],
    notes: 'Design qualification of PV modules for long-term outdoor use.',
  }),
  standard({
    id: 'src-iec-62548-1-2023',
    title: 'IEC 62548-1:2023+AMD1:2025 Photovoltaic (PV) arrays — Part 1: Design requirements',
    url: 'https://webstore.iec.ch/en/publication/110893',
    authors: 'IEC TC 82',
    locator: 'IEC 62548-1:2023+AMD1:2025 CSV',
    counterpartOf: ['src-doe-solar-pv'],
    notes: 'Design of PV arrays: DC wiring, protective devices, switching and earthing, including arrays connected directly to batteries.',
  }),

  // Small wind and hydro: US Department of Energy
  standard({
    id: 'src-iec-61400-2-2013',
    title: 'IEC 61400-2:2013 Wind turbines — Part 2: Small wind turbines',
    url: 'https://webstore.iec.ch/en/publication/5433',
    authors: 'IEC TC 88',
    locator: 'IEC 61400-2:2013, edition 3.0 (includes the 2019 corrigendum; a revision is in progress)',
    counterpartOf: ['src-doe-wind-hydro'],
    notes: 'Safety and design requirements for small wind turbines. Parallels the small-wind part of the DOE source.',
  }),

  // Electric motors: US Department of Energy motor sourcebook
  standard({
    id: 'src-iec-60034-30-1-2025',
    title: 'IEC 60034-30-1:2025 Rotating electrical machines — Part 30-1: Efficiency classes of line operated AC motors (IE code)',
    url: 'https://webstore.iec.ch/en/publication/91195',
    authors: 'IEC TC 2',
    locator: 'IEC 60034-30-1:2025, edition 2.0',
    counterpartOf: ['src-doe-motors-sourcebook'],
    notes: 'Efficiency classes IE1 to IE5 for single-speed motors from 0.12 kW to 1 000 kW.',
  }),

  // Soldering workmanship: NASA
  standard({
    id: 'src-iec-61191-1-2018',
    title: 'IEC 61191-1:2018 Printed board assemblies — Part 1: Generic specification — Requirements for soldered electrical and electronic assemblies using surface mount and related assembly technologies',
    url: 'https://webstore.iec.ch/en/publication/30733',
    authors: 'IEC TC 91',
    locator: 'IEC 61191-1:2018, edition 3.0',
    counterpartOf: ['src-nasa-workmanship-solder'],
    notes: 'Materials, methods and acceptance criteria for soldered joints and assemblies.',
  }),
  standard({
    id: 'src-iec-61191-3-2017',
    title: 'IEC 61191-3:2017 Printed board assemblies — Part 3: Sectional specification — Requirements for through-hole mount soldered assemblies',
    url: 'https://webstore.iec.ch/en/publication/33318',
    authors: 'IEC TC 91',
    locator: 'IEC 61191-3:2017',
    counterpartOf: ['src-nasa-workmanship-solder'],
    notes: 'Requirements for through-hole soldered joints, the kind of joint the soldering drafts describe.',
  }),

  // First aid: American College of Surgeons, American Red Cross
  standard({
    id: 'src-erc-2021-first-aid',
    title: 'European Resuscitation Council Guidelines 2021: First aid',
    url: 'https://doi.org/10.1016/j.resuscitation.2021.02.013',
    kind: 'paper',
    authors: 'David A. Zideman, Eunice M. Singletary, Vere Borra, Pascal Cassan, et al.',
    locator: 'DOI: 10.1016/j.resuscitation.2021.02.013 (Resuscitation 161: 270-290, 2021)',
    license: 'Journal article; licence not recorded; cited for facts only',
    counterpartOf: ['src-acs-stopthebleed', 'src-who-redcross-burns-splint'],
    notes: 'European first-aid guidelines based on the ILCOR 2020 consensus, covering bleeding control, burns and suspected fractures among other topics.',
  }),

  // Drinking water: US CDC and EPA
  standard({
    id: 'src-who-gdwq-2026',
    title: 'Guidelines for drinking-water quality: fourth edition incorporating the first, second and third addenda',
    url: 'https://www.who.int/publications/i/item/9789240121225',
    authors: 'World Health Organization (WHO)',
    locator: 'WHO, June 2026 (supersedes the 2022 edition incorporating the first and second addenda)',
    license: 'WHO publication; licence not recorded; cited for facts only',
    counterpartOf: ['src-cdc-sws-chlorine', 'src-epa-gac-water'],
    notes: 'The international basis for national drinking-water rules, including the EU Drinking Water Directive: microbial safety, disinfection and chemical guideline values.',
  }),

  // Timber and firewood: USDA Wood Handbook
  standard({
    id: 'src-en-1995-1-1',
    title: 'EN 1995-1-1 Eurocode 5: Design of timber structures — Part 1-1: General — Common rules and rules for buildings',
    url: 'https://eurocodes.jrc.ec.europa.eu/EN-Eurocodes/eurocode-5-design-timber-structures',
    authors: 'CEN/TC 250 (Structural Eurocodes)',
    locator: 'EN 1995-1-1:2004+A2:2014; a second-generation edition (2025) replaces it during the Eurocode transition',
    counterpartOf: ['src-usda-wood-handbook'],
    notes: 'European design rules for timber structures. Parallels the structural chapters of the Wood Handbook, not its fuel chapters. Check which edition applies nationally.',
  }),
  standard({
    id: 'src-iso-17225-5-2026',
    title: 'ISO 17225-5:2026 Solid biofuels — Fuel specifications and classes — Part 5: Graded firewood',
    url: 'https://www.iso.org/standard/91137.html',
    authors: 'ISO/TC 238',
    locator: 'ISO 17225-5:2026, edition 3',
    counterpartOf: ['src-usda-wood-handbook'],
    notes: 'Quality classes for graded firewood. Parallels the fuel and seasoning chapters of the Wood Handbook, not its structural chapters.',
  }),
];
