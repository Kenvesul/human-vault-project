import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { SCHEMA_VERSION } from '../src/model.ts';
import { validateVault } from '../src/domain.ts';
import { serializeBackup } from '../src/transfer.ts';

const GENERATED_AT = '2026-11-28T18:00:00.000Z';
const MODEL_VERSION = 'Gemini 4 Neon (Reputable-Source Distillation)';
const CONTRIBUTOR = 'AI Research Distillation (reputable primary sources)';

function detUuid(seed) {
  const hex = createHash('sha256').update(`human-vault-kb-v2:${seed}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function aiClaim(text, sourceIds, confidence = 'medium', confidenceRationale = 'Synthesized in original wording from cited primary institutional or peer-reviewed reference; awaiting human expert verification.') {
  return {
    text,
    unknownReason: '',
    sourceIds,
    origin: 'ai-inferred',
    confidence,
    confidenceRationale,
    contributor: CONTRIBUTOR,
    modelVersion: MODEL_VERSION,
    acceptedBy: '',
  };
}

function unknownClaim(reason) {
  return {
    text: null,
    unknownReason: reason,
    sourceIds: [],
    origin: 'human',
    confidence: 'unknown',
    contributor: CONTRIBUTOR,
    modelVersion: '',
    acceptedBy: '',
  };
}

const SOURCES = [
  {
    id: 'src-usda-wood-handbook',
    title: 'Wood Handbook: Wood as an Engineering Material (FPL-GTR-282)',
    url: 'https://research.fs.usda.gov/download/treesearch/62200.pdf',
    kind: 'standard',
    authors: 'USDA Forest Service, Forest Products Laboratory',
    locator: 'General Technical Report FPL-GTR-282 (Centennial/2021 Edition), Ch. 4, 5, 13',
    license: 'Public Domain (U.S. Government Work, 17 U.S.C. § 105)',
    rights: 'reuse-permitted',
    accessedAt: GENERATED_AT,
    notes: 'Authoritative U.S. federal engineering handbook covering wood moisture relations, seasoning shrinkage, structural strength, fastener/joinery mechanics, and biomass fuel properties.',
  },
  {
    id: 'src-usda-compost-neh637',
    title: 'National Engineering Handbook, Part 637 Environmental Engineering, Chapter 2: Composting',
    url: 'https://directives.nrcs.usda.gov/sites/default/files2/1720464003/Chapter%202%20-%20Composting.pdf',
    kind: 'standard',
    authors: 'USDA Natural Resources Conservation Service (NRCS)',
    locator: 'NEH Part 637, Chapter 2 (Tables 2-1 to 2-5, Process Control)',
    license: 'Public Domain (U.S. Government Work, 17 U.S.C. § 105)',
    rights: 'reuse-permitted',
    accessedAt: GENERATED_AT,
    notes: 'Federal agricultural engineering specification for aerobic thermophilic composting including C:N balance, moisture envelope, aeration, and pathogen-reduction time-temperature thresholds.',
  },
  {
    id: 'src-usgs-mcs-clays-lime',
    title: 'Mineral Commodity Summaries: Clays and Lime',
    url: 'https://www.usgs.gov/centers/national-minerals-information-center/mineral-commodity-summaries',
    kind: 'standard',
    authors: 'U.S. Geological Survey (USGS), National Minerals Information Center',
    locator: 'USGS Mineral Commodity Summaries (Clays & Lime chapters)',
    license: 'Public Domain (U.S. Government Work, 17 U.S.C. § 105)',
    rights: 'reuse-permitted',
    accessedAt: GENERATED_AT,
    notes: 'Public-domain geological reference on industrial and natural clay mineral groups (kaolin, ball clay, bentonite/smectite, common clay) and limestone calcination / hydrated lime production.',
  },
  {
    id: 'src-fao-charcoal-41',
    title: 'Simple Technologies for Charcoal Making (FAO Forestry Paper 41)',
    url: 'https://www.fao.org/4/x5328e/x5328e.htm',
    kind: 'book',
    authors: 'Food and Agriculture Organization of the United Nations (FAO)',
    locator: 'FAO Forestry Paper 41 (Ch. 3-6, Earth-Mound & Pit Carbonization)',
    license: 'FAO Open Access / Reference Educational Publication',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Foundational international forestry manual detailing wood seasoning, kiln stacking, drying/pyrolysis/cooling phases, smoke color cues, and yield factors.',
  },
  {
    id: 'src-mit-dlab-evap',
    title: 'Evaporative Cooling Best Practices: Producing and Using Evaporative Cooling Chambers and Clay Pot Coolers',
    url: 'https://d-lab.mit.edu/resources/publications/evaporative-cooling-best-practices-guide',
    kind: 'field-report',
    authors: 'Eric Verploegen, Peter Rinker, Kukom Edoh Ognakossan (MIT D-Lab & World Vegetable Center)',
    locator: 'MIT D-Lab Best Practices Guide (Sections 2-5, Clay Pot Coolers)',
    license: 'Open Educational Publication (MIT D-Lab); facts re-expressed originally',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Field-validated appropriate-technology engineering guide for pot-in-pot (zeer) coolers covering clay porosity, shading, airflow, relative-humidity limits, and hygiene.',
  },
  {
    id: 'src-eawag-sodis',
    title: 'SODIS Manual: Guidance on Solar Water Disinfection',
    url: 'https://www.eawag.ch',
    kind: 'standard',
    authors: 'Eawag / Sandec (Swiss Federal Institute of Aquatic Science and Technology)',
    locator: 'Eawag/Sandec SODIS Technical Manual (Turbidity <30 NTU & Exposure Guidelines)',
    license: 'Open Institutional Reference; original paraphrase only',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Primary technical manual for UV-A + thermal solar water disinfection in clear PET bottles, including the newspaper turbidity field check and weather exposure rules.',
  },
  {
    id: 'src-who-hwts-2011',
    title: 'Evaluating Household Water Treatment Options: Health-Based Targets and Microbiological Performance Specifications',
    url: 'https://apps.who.int/iris/bitstream/handle/10665/44621/9789241548229_eng.pdf',
    kind: 'standard',
    authors: 'World Health Organization (WHO)',
    locator: 'ISBN 978-92-4-154822-9 (2011), Sections 3-5',
    license: 'WHO Institutional Publication (Reference)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Global public health benchmark evaluating pathogen log-reduction performance and safe-storage requirements for intermittent slow sand filtration (biosand) and solar disinfection.',
  },
  {
    id: 'src-cawst-bsf',
    title: 'Biosand Filter Construction Manual',
    url: 'https://www.cawst.org',
    kind: 'standard',
    authors: 'Centre for Affordable Water and Sanitation Technology (CAWST)',
    locator: 'CAWST BSF Technical Manual (Filter Media Preparation, Diffuser, 5 cm Standing Water)',
    license: 'Open Educational Technical Manual (Reference)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Detailed construction and operation reference for intermittent slow sand filtration, biolayer (schmutzdecke) maturation, standing-water depth control, and swirl-and-dump maintenance.',
  },
  {
    id: 'src-doe-thermosiphon',
    title: 'Solar Water Heaters & Passive Thermosiphon Design Guidance',
    url: 'https://www.energy.gov/energysaver/solar-water-heaters',
    kind: 'standard',
    authors: 'U.S. Department of Energy (DOE) / National Renewable Energy Laboratory (NREL)',
    locator: 'DOE Energy Saver & Building America Solution Center (Passive Thermosiphon Systems)',
    license: 'Public Domain (U.S. Government Work, 17 U.S.C. § 105)',
    rights: 'reuse-permitted',
    accessedAt: GENERATED_AT,
    notes: 'Federal renewable-energy guidance covering collector orientation, elevated insulated storage tank geometry for natural buoyancy circulation, reverse-flow prevention, and freeze limits.',
  },
  {
    id: 'src-openstax-simple-machines',
    title: 'College Physics — Section 9.5: Simple Machines',
    url: 'https://openstax.org/books/college-physics/pages/9-5-simple-machines',
    kind: 'book',
    authors: 'Paul Peter Urone, Roger Hinrichs (OpenStax, Rice University)',
    locator: 'Chapter 9, Section 9.5 (Mechanical Advantage, Levers, Pulleys, Wheel and Axle)',
    license: 'CC BY 4.0',
    rights: 'reuse-permitted',
    accessedAt: GENERATED_AT,
    notes: 'Open-licensed university physics textbook defining static torque equilibrium, ideal vs actual mechanical advantage, and pulley tension distribution.',
  },
  {
    id: 'src-whittaker-flintknapping',
    title: 'Flintknapping: Making and Understanding Stone Tools',
    url: 'https://utpress.utexas.edu',
    kind: 'book',
    authors: 'John C. Whittaker',
    locator: 'ISBN 978-0-292-79083-4 (University of Texas Press, 1994), Ch. 2, 4, 6',
    license: 'All Rights Reserved (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Standard academic and experimental-archaeology textbook on raw lithic material selection, conchoidal fracture mechanics, platform angle preparation, percussion, and pressure flaking.',
  },
  {
    id: 'src-andrefsky-lithics',
    title: 'Lithics: Macroscopic Approaches to Analysis (2nd ed.)',
    url: 'https://www.cambridge.org',
    kind: 'book',
    authors: 'William Andrefsky Jr.',
    locator: 'ISBN 978-0-521-61500-6 (Cambridge University Press, 2005), Ch. 2-3',
    license: 'All Rights Reserved (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Core archaeological reference on lithic raw material properties, cortex, debitage analysis, and fracture termination classifications (feathered, hinged, stepped, overshot).',
  },
  {
    id: 'src-dibble-lithic-mechanics',
    title: 'A Synthesis of the Dibble et al. Controlled Experiments into the Mechanics of Lithic Production',
    url: 'https://doi.org/10.1007/s12520-022-01588-8',
    kind: 'paper',
    authors: 'Sam C. Lin, Zeljko Rezek, Harold L. Dibble et al.',
    locator: 'DOI: 10.1007/s12520-022-01588-8 (Archaeological and Anthropological Sciences, 2022)',
    license: 'Peer-Reviewed Journal Article (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Controlled mechanical synthesis linking exterior platform angle, platform depth, indenter hardness, and flake morphology.',
  },
  {
    id: 'src-conchoidal-framework',
    title: 'A Mechanical Framework of Conchoidal Flaking and Its Place in Lithic Systematics',
    url: 'https://doi.org/10.1007/s12520-021-01332-y',
    kind: 'paper',
    authors: 'Archaeological and Anthropological Sciences Contributors',
    locator: 'DOI: 10.1007/s12520-021-01332-y (2021)',
    license: 'Peer-Reviewed Journal Article (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Peer-reviewed fracture-mechanics analysis of Hertzian cone initiation and bending versus conchoidal crack propagation in brittle isotropic stone.',
  },
  {
    id: 'src-bergfjord-bast-microscopy',
    title: 'A procedure for identifying textile bast fibres using microscopy: flax, nettle/ramie, hemp and jute',
    url: 'https://doi.org/10.1016/j.ultramic.2010.04.014',
    kind: 'paper',
    authors: 'C. Bergfjord, B. Holst',
    locator: 'DOI: 10.1016/j.ultramic.2010.04.014 (Ultramicroscopy 110(9): 1192-1197, 2010)',
    license: 'Peer-Reviewed Journal Article (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Materials-science identification framework for cellulose bast fibers based on fibrillar orientation (S- vs Z-twist drying behavior) and cross-sectional morphology.',
  },
  {
    id: 'src-bergfjord-nettle-2012',
    title: 'Nettle as a distinct Bronze Age textile plant',
    url: 'https://doi.org/10.1038/srep00664',
    kind: 'paper',
    authors: 'C. Bergfjord, U. Mannering, K. M. Frei, M. Gleba, A. B. Scharff, I. Skals, J. Heinemeier, M.-L. Nosch, B. Holst',
    locator: 'DOI: 10.1038/srep00664 (Scientific Reports 2:664, 2012)',
    license: 'CC BY-NC-SA / Open Access Research Article (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Open-access archaeobotanical study demonstrating prehistoric extraction and textile processing of Urtica dioica bast fibers.',
  },
  {
    id: 'src-bodros-nettle-tensile',
    title: 'Study of the tensile properties of stinging nettle fibres (Urtica dioica)',
    url: 'https://doi.org/10.1016/j.matlet.2007.11.047',
    kind: 'paper',
    authors: 'E. Bodros, C. Baley',
    locator: 'DOI: 10.1016/j.matlet.2007.11.047 (Materials Letters 62(14): 2143-2145, 2008)',
    license: 'Peer-Reviewed Journal Article (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Quantitative tensile strength and Young modulus testing of extracted nettle bast fibers and inter-fiber failure mechanisms.',
  },
  {
    id: 'src-rye-pottery-smithsonian',
    title: 'Pottery Technology: Principles and Reconstruction (Manuals on Archeology 4)',
    url: 'https://library.si.edu',
    kind: 'book',
    authors: 'Owen S. Rye (Smithsonian Institution)',
    locator: 'ISBN 978-0-914618-22-5 (Taraxacum / Smithsonian Manuals on Archeology 4, 1981), Ch. 3-5',
    license: 'Reference Only',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Classic ceramic-technology handbook detailing clay plasticity, non-plastic tempers, forming methods, drying shrinkage, quartz inversion at 573°C, and open firing regimes.',
  },
  {
    id: 'src-copper-chalcolithic-tp',
    title: 'The Chalcolithic metallurgical tradition of Northeast Iberia (and crucible copper smelting archaeometallurgy)',
    url: 'https://doi.org/10.3989/tp.2025.1053',
    kind: 'paper',
    authors: 'Trabajos de Prehistoria / CSIC Contributors',
    locator: 'DOI: 10.3989/tp.2025.1053 (Trabajos de Prehistoria, CSIC)',
    license: 'Open Access Journal (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Peer-reviewed archaeometallurgical analysis of carbonate copper ore reduction in ceramic crucibles under CO-rich atmospheres near and above copper melting point (1085°C).',
  },
  {
    id: 'src-haubner-bloomery-2014',
    title: 'Archaeometallurgical Simulations of the Processes in Bloomery Furnaces from the Hallstatt and Medieval Period',
    url: 'https://doi.org/10.4028/www.scientific.net/MSF.782.641',
    kind: 'paper',
    authors: 'R. Haubner, I. Schatz, F. Schatz, W. Scheiblechner, W.-D. Schubert, S. Strobl',
    locator: 'DOI: 10.4028/www.scientific.net/MSF.782.641 (Materials Science Forum 782: 641-644, 2014)',
    license: 'Peer-Reviewed Journal Article (Reference Only)',
    rights: 'reference-only',
    accessedAt: GENERATED_AT,
    notes: 'Experimental bloomery furnace reconstructions documenting internal >1200°C zones, wüstite-fayalite slag separation, and solid-state sponge iron consolidation.',
  },
  {
    id: 'src-stepanov-bloomery-2019',
    title: 'Assessing the Quality of Iron Ores for Bloomery Smelting: Laboratory Experiments',
    url: 'https://doi.org/10.3390/min9120794',
    kind: 'paper',
    authors: 'Ivan Stepanov, Lee Sauder, Michael Charlton, Thilo Rehren et al.',
    locator: 'DOI: 10.3390/min9120794 (Minerals 9(12): 794, 2019)',
    license: 'CC BY 4.0 (MDPI Open Access)',
    rights: 'reuse-permitted',
    accessedAt: GENERATED_AT,
    notes: 'Open-access experimental archaeometallurgy paper examining iron-oxide to silica stoichiometry required for fluid fayalite slag formation and iron bloom yield.',
  },
  {
    id: 'src-wikidata-cc0',
    title: 'Wikidata Structured Knowledge Base (CC0 Controlled Vocabulary)',
    url: 'https://www.wikidata.org',
    kind: 'standard',
    authors: 'Wikidata Contributors',
    locator: 'Wikidata Entity Registry (CC0 1.0 Universal)',
    license: 'CC0 1.0 Universal (Public Domain Dedication)',
    rights: 'reuse-permitted',
    accessedAt: GENERATED_AT,
    notes: 'Primary CC0 structured controlled vocabulary used per FOUNDATION.md §3.9 for canonical glossary terminology, aliases, and cross-identifier alignment.',
  },
];

function makeTerm(serial, name, category, definition, sourceIds, aliases = [], regionalVariants = [], substitutions = []) {
  const id = `G-${String(serial).padStart(5, '0')}`;
  return {
    id,
    revisionId: detUuid(`glossary:${id}:v1`),
    version: 1,
    name,
    category,
    definition: aiClaim(definition, sourceIds, 'high', 'Standard material/tool/process definition aligned with cited institutional reference and Wikidata CC0 terminology.'),
    aliases,
    regionalVariants,
    substitutions,
    state: 'proposed',
    reviewedBy: '',
    archived: false,
    createdAt: GENERATED_AT,
    changeNote: 'Initial reputable-source distilled glossary proposal; awaiting human maintainer acceptance',
  };
}

const GLOSSARY = [
  // Materials (1-25)
  makeTerm(1, 'Chert / Flint Nodule', 'Material', 'Fine-grained microcrystalline or cryptocrystalline silica (SiO2) sedimentary rock exhibiting isotropic conchoidal fracture suitable for sharp-edged stone tools.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics', 'src-wikidata-cc0'], ['Flint', 'Chert', 'Wikidata:Q83087'], ['Silex (FR/ES)', 'Feuerstein (DE)'], [aiClaim('Obsidian (volcanic glass) offers sharper edges with lower impact resistance; fine-grained quartzite or basalt serves where chert is absent.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'], 'high')]),
  makeTerm(2, 'Flaked Stone Blade / Cutting Edge', 'Tool', 'Thin, acute-angled detached stone flake or retouched biface serving as an unhafted or hafted cutting, scraping, or wood-working edge.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'], ['Lithic flake', 'Biface'], ['Éclat (FR)']),
  makeTerm(3, 'Bast Plant Stems (Nettle / Flax)', 'Material', 'Fibrous vascular plant stalks whose inner phloem layer contains long cellulose-rich bast fiber bundles suitable for extraction by stripping or retting.', ['src-bergfjord-bast-microscopy', 'src-bergfjord-nettle-2012'], ['Stinging nettle (Urtica dioica)', 'Flax (Linum usitatissimum)', 'Wikidata:Q146505'], ['Isırgan otu (TR)', 'Brennnessel (DE)'], [aiClaim('Inner bark (bast) of linden/basswood (Tilia spp.), dogbane (Apocynum), or yucca leaf fibers can substitute regionally.', ['src-bergfjord-nettle-2012'], 'medium')]),
  makeTerm(4, 'Extracted Plant Bast Fiber', 'Material', 'Cleaned, separated cellulose fiber strands freed from woody core (hurd) and pectin binders, ready for twisting into cordage.', ['src-bodros-nettle-tensile', 'src-bergfjord-bast-microscopy'], ['Retted bast fiber', 'Tow / line fiber']),
  makeTerm(5, 'Two-Ply Reverse-Wrap Cordage', 'Material', 'Counter-twisted two-strand plant fiber line whose opposing ply and strand twist directions interlock under tension to resist unravelling.', ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'], ['Two-ply twine', 'Natural string']),
  makeTerm(6, 'Structural Timber & Poles', 'Material', 'Straight woody stems or lumber selected for bending stiffness, low defect density, and controlled moisture content for frames, levers, and handles.', ['src-usda-wood-handbook', 'src-wikidata-cc0'], ['Roundwood poles', 'Seasoned timber', 'Wikidata:Q287'], ['Kereste (TR)', 'Bauholz (DE)']),
  makeTerm(7, 'Raw Clay Earth', 'Material', 'Fine-grained natural sediment dominated by hydrous aluminum phyllosilicate minerals (kaolinite, illite, or smectite) that becomes plastic when wetted and hardens permanently when fired.', ['src-usgs-mcs-clays-lime', 'src-rye-pottery-smithsonian', 'src-wikidata-cc0'], ['Earthenware clay', 'Potter clay', 'Wikidata:Q42302'], ['Kil (TR)', 'Ton (DE)']),
  makeTerm(8, 'Non-Plastic Ceramic Temper', 'Material', 'Inert granular inclusions (quartz sand, crushed fired ceramic grog, or organic chaff) mixed into wet clay to open pore structure and reduce drying and thermal-shock shrinkage.', ['src-rye-pottery-smithsonian'], ['Grog (chamotte)', 'Silica sand temper'], ['Şamot (TR)', 'Magerungsmittel (DE)'], [aiClaim('Crushed burned shell or organic straw/dung chaff is used in low-fired earthenwares; shell requires firing below ~750°C to avoid lime spalling.', ['src-rye-pottery-smithsonian'], 'high')]),
  makeTerm(9, 'Tempered Plastic Clay Body', 'Material', 'Homogenized, wedged clay-water-temper paste with balanced workability and controlled linear drying shrinkage.', ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'], ['Ceramic paste', 'Prepared clay']),
  makeTerm(10, 'Bone-Dry Unfired Ceramic Vessel', 'Material', 'Shaped clay vessel slowly air-dried to ambient equilibrium moisture content prior to thermal firing.', ['src-rye-pottery-smithsonian'], ['Greenware']),
  makeTerm(11, 'Fired Earthenware Ceramic', 'Material', 'Clay body irreversibly dehydroxylated and partially sintered by firing above ~650–900°C, yielding rigid, porous terracotta suitable for vessels or evaporative coolers.', ['src-rye-pottery-smithsonian', 'src-mit-dlab-evap'], ['Terracotta', 'Low-fired pottery', 'Wikidata:Q60424'], ['Pişmiş toprak (TR)']),
  makeTerm(12, 'Seasoned Hardwood Fuelwood', 'Material', 'Air-dried dense woody biomass reduced below ~20% moisture content (wet basis) to maximize net calorific output and minimize smoking.', ['src-usda-wood-handbook', 'src-fao-charcoal-41'], ['Firewood', 'Air-dry biomass']),
  makeTerm(13, 'Fine Dry Tinder', 'Material', 'High-surface-area, bone-dry fibrous organic material (shredded inner bark, dry grass, or char) capable of catching and propagating flame from a glowing ember.', ['src-usda-wood-handbook'], ['Tinder nest', 'Kindling fibers']),
  makeTerm(14, 'Wood Charcoal', 'Material', 'Porous high-carbon solid fuel produced by thermal pyrolysis of wood in a restricted-oxygen atmosphere, delivering high radiative hearth temperatures with low flame and smoke.', ['src-fao-charcoal-41', 'src-wikidata-cc0'], ['Lump charcoal', 'Biochar (agricultural grade)', 'Wikidata:Q177463'], ['Odun kömürü (TR)', 'Holzkohle (DE)']),
  makeTerm(15, 'Limestone (Calcium Carbonate)', 'Material', 'Sedimentary carbonate rock predominantly composed of calcium carbonate (CaCO3) used as feedstock for calcination into quicklime.', ['src-usgs-mcs-clays-lime', 'src-wikidata-cc0'], ['Calcite rock', 'CaCO3', 'Wikidata:Q23757'], ['Kireçtaşı (TR)', 'Kalkstein (DE)']),
  makeTerm(16, 'Quicklime (Calcium Oxide)', 'Material', 'Caustic, thermally calcined calcium oxide (CaO) produced by heating limestone near 900–1000°C; reacts exothermically with water.', ['src-usgs-mcs-clays-lime', 'src-wikidata-cc0'], ['Burnt lime', 'CaO', 'Wikidata:Q185006'], ['Sönmemiş kireç (TR)']),
  makeTerm(17, 'Slaked Lime Mortar / Putty', 'Material', 'Calcium hydroxide (Ca(OH)2) paste or aggregate mix formed by hydrating quicklime; sets slowly by atmospheric CO2 carbonation into breathable masonry mortar.', ['src-usgs-mcs-clays-lime'], ['Hydrated lime', 'Lime putty', 'Ca(OH)2'], ['Sönmüş kireç (TR)']),
  makeTerm(18, 'Malachite Copper Ore', 'Material', 'Green basic copper carbonate mineral (Cu2CO3(OH)2) amenable to direct carbon-monoxide reduction smelting at ~1085–1150°C.', ['src-copper-chalcolithic-tp', 'src-wikidata-cc0'], ['Copper carbonate ore', 'Wikidata:Q164411'], ['Malakit (TR)']),
  makeTerm(19, 'Metallic Copper Prills / Ingot', 'Material', 'Ductile, thermally conductive reddish metal (melting point 1085°C) recovered from reduced copper ore.', ['src-copper-chalcolithic-tp', 'src-wikidata-cc0'], ['Smelted copper', 'Cu', 'Wikidata:Q753'], ['Bakır (TR)']),
  makeTerm(20, 'Iron Oxide Ore (Hematite / Magnetite / Bog Ore)', 'Material', 'Iron-rich mineral ore (Fe2O3, Fe3O4, or FeO(OH)) containing controlled silica gangue suitable for solid-state bloomery reduction.', ['src-stepanov-bloomery-2019', 'src-haubner-bloomery-2014', 'src-wikidata-cc0'], ['Iron ore', 'Bog iron', 'Wikidata:Q191552'], ['Demir cevheri (TR)']),
  makeTerm(21, 'Consolidated Wrought Iron Bloom', 'Material', 'Forged low-carbon metallic iron mass produced by hammering liquid fayalite slag out of a freshly smelted bloomery sponge.', ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'], ['Bloomery iron', 'Wrought iron', 'Wikidata:Q860451']),
  makeTerm(22, 'Clean Water', 'Material', 'Liquid water used for clay hydration, lime slaking, evaporative cooling, composting moisture control, or filtration treatment.', ['src-who-hwts-2011', 'src-wikidata-cc0'], ['Potable / process water', 'H2O', 'Wikidata:Q283']),
  makeTerm(23, 'Organic Compost Feedstocks (Carbon & Nitrogen)', 'Material', 'Balanced mixture of carbon-rich dry plant residues ("browns") and nitrogen-rich fresh organic matter ("greens") targeting a 25–30:1 C:N ratio.', ['src-usda-compost-neh637'], ['Compostable biomass']),
  makeTerm(24, 'Finished Aerobic Compost & Biochar Blend', 'Material', 'Stabilized, pathogen-reduced humic soil amendment optionally inoculated with porous crushed charcoal (biochar) to enhance water and nutrient retention.', ['src-usda-compost-neh637', 'src-fao-charcoal-41'], ['Humus', 'Biochar compost']),
  makeTerm(25, 'Washed Graded Filter Sand & Gravel', 'Material', 'Sieved, washed non-calcareous river or crushed rock sand (effective size ~0.15–0.20 mm) and supporting underdrain gravel layers for biosand water filters.', ['src-cawst-bsf', 'src-who-hwts-2011'], ['Silica filter media']),
  makeTerm(26, 'Clear PET Plastic Bottles (1–2 L)', 'Material', 'Transparent, undamaged polyethylene terephthalate bottles transmitting UV-A solar radiation for SODIS water disinfection.', ['src-eawag-sodis', 'src-who-hwts-2011'], ['PET drinking bottle', 'Wikidata:Q145863']),
  makeTerm(27, 'Filtered Low-Turbidity Water (<30 NTU)', 'Material', 'Mechanically and biologically filtered water with low suspended solids suitable for solar UV-A disinfection or safe storage.', ['src-cawst-bsf', 'src-eawag-sodis', 'src-who-hwts-2011'], ['Clarified water']),
  makeTerm(28, 'Solar-Disinfected Drinking Water', 'Material', 'Clarified water exposed to sufficient UV-A radiation and solar heating to inactivate vegetative bacteria and viruses per WHO/Eawag SODIS thresholds.', ['src-eawag-sodis', 'src-who-hwts-2011'], ['SODIS water']),
  makeTerm(29, 'Insulated Solar Collector & Absorber Assembly', 'Material', 'Darkened thermally conductive collector plate/tubing enclosed behind transparent glazing with rear thermal insulation for passive thermosiphon water heating.', ['src-doe-thermosiphon'], ['Flat-plate collector']),
  makeTerm(30, 'Heated Domestic Water (Thermosiphon)', 'Material', 'Potable or utility water warmed passively via buoyancy-driven solar collector circulation into an elevated insulated storage tank.', ['src-doe-thermosiphon'], ['Solar hot water']),

  // Tools (31-43)
  makeTerm(31, 'Hard Hammerstone', 'Tool', 'Dense, tough rounded cobble (e.g., quartzite or granite) used for direct hard-hammer percussion flaking and rock crushing.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics', 'src-wikidata-cc0'], ['Percussor', 'Wikidata:Q1377738']),
  makeTerm(32, 'Soft Percussor / Pressure Flaker (Antler or Hardwood)', 'Tool', 'Yielding organic billet or tine used to detach thin flakes and apply controlled pressure retouch without crushing acute stone platforms.', ['src-whittaker-flintknapping'], ['Antler billet', 'Ishi stick']),
  makeTerm(33, 'Abrader Stone', 'Tool', 'Coarse sandstone or quartzite stone used to grind and strengthen fragile lithic striking platforms before percussion.', ['src-whittaker-flintknapping'], ['Platform grinder']),
  makeTerm(34, 'Bow-Drill Friction Fire Set', 'Tool', 'Mechanical assembly of bow, cord, wooden spindle, notched hearth board, and lubricated bearing block converting reciprocating motion into localized frictional heat.', ['src-usda-wood-handbook'], ['Friction fire drill']),
  makeTerm(35, 'Ceramic Crucible', 'Tool', 'Thick-walled refractory tempered-clay vessel able to withstand >1100°C thermal loading while holding ore and charcoal during copper smelting.', ['src-copper-chalcolithic-tp', 'src-rye-pottery-smithsonian', 'src-wikidata-cc0'], ['Smelting pot', 'Wikidata:Q390417']),
  makeTerm(36, 'Forced-Draft Bellows & Clay Tuyere', 'Tool', 'Air-pumping device coupled to a refractory clay air pipe (tuyere) that injects oxygen into a charcoal bed to reach metallurgical temperatures (>1100–1250°C).', ['src-copper-chalcolithic-tp', 'src-haubner-bloomery-2014'], ['Air blast', 'Blowpipe / bellows']),
  makeTerm(37, 'Clay Shaft Bloomery Furnace', 'Tool', 'Vertical refractory clay shaft furnace designed to maintain reducing CO zones and >1200°C temperatures for solid-state iron ore reduction and slag tapping.', ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'], ['Direct-reduction shaft furnace']),
  makeTerm(38, 'Forging Hammer & Anvil Block', 'Tool', 'Heavy impact hammer paired with a solid stone or iron anvil used to expel liquid slag from hot blooms and shape wrought iron.', ['src-haubner-bloomery-2014', 'src-wikidata-cc0'], ['Smithing hammer and anvil', 'Wikidata:Q104363']),
  makeTerm(39, 'Lever, Fulcrum & Pulley Rigging Set', 'Tool', 'Simple machine assembly of rigid beam, stable fulcrum, grooved sheaves/pulleys, and load-rated rope used to multiply lifting or pulling force.', ['src-openstax-simple-machines'], ['Block and tackle', 'Pry bar / windlass']),
  makeTerm(40, 'Long-Stem Compost Thermometer', 'Tool', 'Dial or digital probe thermometer reaching the thermal core of a compost pile to verify 55°C+ pathogen-reduction temperatures.', ['src-usda-compost-neh637'], ['Core temperature probe']),
  makeTerm(41, 'Filter Sieve Set & Diffuser Plate', 'Tool', 'Graded mesh screens for sizing biosand filter sand/gravel plus a perforated diffuser plate that protects the biological layer from pour turbulence.', ['src-cawst-bsf'], ['Graded screens and diffuser']),
  makeTerm(42, 'Thermocouple / Pyrometer (Optional Measurement)', 'Tool', 'High-temperature sensor (e.g., Type K or Type S thermocouple) used in documented firing and smelting trials to record thermal profiles accurately.', ['src-haubner-bloomery-2014', 'src-rye-pottery-smithsonian'], ['High-temp sensor']),

  // Processes & Concepts (43-46)
  makeTerm(43, 'Conchoidal Fracture', 'Process', 'Curved, shell-like brittle crack propagation driven by Hertzian stress waves in isotropic microcrystalline or amorphous solids.', ['src-conchoidal-framework', 'src-dibble-lithic-mechanics'], ['Hertzian flaking']),
  makeTerm(44, 'Quartz Inversion (573°C)', 'Concept', 'Rapid, reversible crystallographic phase transition between alpha-quartz and beta-quartz at 573°C accompanied by ~0.8–1.5% volume change that can crack ceramics if heated or cooled too fast.', ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'], ['Alpha-beta quartz transition']),
  makeTerm(45, 'Evaporative Latent Cooling', 'Concept', 'Temperature reduction driven by water absorbing latent heat of vaporization as it evaporates from a porous outer clay surface into drier moving air.', ['src-mit-dlab-evap'], ['Adiabatic evaporative cooling']),
  makeTerm(46, 'Schmutzdecke (Filter Biolayer)', 'Concept', 'Active biofilm of beneficial microorganisms and algae forming in the top ~1–2 cm of a slow sand / biosand filter bed that captures and predates waterborne pathogens.', ['src-cawst-bsf', 'src-who-hwts-2011'], ['Biolayer', 'Biological filtration zone']),
];

function makeResource(glossaryId, quantity, unit, specText, sourceIds, confidence = 'medium') {
  return {
    glossaryId,
    quantity,
    unit,
    specification: specText ? aiClaim(specText, sourceIds, confidence) : unknownClaim('Exact quantitative grade depends on local material availability.'),
  };
}

function makeFailure(seed, severity, desc, cause, resolution, sourceIds) {
  return {
    id: `failure-${detUuid(seed)}`,
    severity,
    description: aiClaim(desc, sourceIds, 'medium'),
    cause: aiClaim(cause, sourceIds, 'medium'),
    resolution: aiClaim(resolution, sourceIds, 'medium'),
  };
}

function makeStep(seed, title, instructions, sourceIds, cues, failures, media = []) {
  return {
    id: `step-${detUuid(seed)}`,
    title,
    instructions: aiClaim(instructions, sourceIds, 'medium'),
    cues,
    failures,
    media,
  };
}

function makeNode(config) {
  return {
    id: config.id,
    revisionId: detUuid(`node:${config.id}:v1`),
    version: 1,
    title: config.title,
    epoch: config.epoch,
    tags: config.tags,
    summary: aiClaim(config.summary, config.sources, 'medium', 'Distilled from cited reputable institutional and peer-reviewed sources; awaiting human verification.'),
    inputs: config.inputs,
    outputs: config.outputs,
    tools: config.tools,
    steps: config.steps,
    safety: config.safety.map(text => aiClaim(text, config.sources, 'high', 'Safety constraint derived from primary engineering/archaeological literature; independent human hazard review still required.')),
    successCriteria: config.successCriteria.map(text => aiClaim(text, config.sources, 'medium')),
    outputSpecification: aiClaim(config.outputSpecification, config.sources, 'medium'),
    dependencies: config.dependencies,
    media: config.media ?? [{ type: 'search-query', ref: `${config.title} experimental archaeology engineering`, timestampSeconds: 0 }],
    author: CONTRIBUTOR,
    archived: false,
    createdAt: GENERATED_AT,
    changeNote: 'Initial reputable-source distilled draft (AI-inferred); awaiting human review and acceptance',
  };
}

const NODES = [
  // R01
  makeNode({
    id: 'PA000001',
    title: 'Lithic Raw-Material Identification & Selection',
    epoch: 'Paleolithic',
    tags: ['Materials', 'Tools', 'Survival'],
    sources: ['src-whittaker-flintknapping', 'src-andrefsky-lithics', 'src-conchoidal-framework'],
    summary: 'Identify brittle, isotropic, fine-grained silica-rich stones (chert, flint, obsidian, fine quartzite) capable of predictable conchoidal fracture while screening out internal frost cracks and coarse crystalline flaws.',
    inputs: [makeResource('G-00001', '1-5', 'kg raw cobbles', 'Unweathered nodules free of deep bedding planes or freeze-thaw microfractures.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'])],
    outputs: [makeResource('G-00001', '1-3', 'kg tested toolstone core', 'Cortex-tested raw lithic core confirmed for homogeneous fine texture and predictable fracture.', ['src-whittaker-flintknapping'])],
    tools: ['G-00031'],
    steps: [
      makeStep('PA000001-s1', 'Inspect geological source and surface texture',
        'Examine cobbles from alluvial beds or outcrops for dense, smooth, waxy-to-glassy luster and absence of visible mineral grain boundaries, chalky seams, or parallel cleavage planes.',
        ['src-whittaker-flintknapping', 'src-andrefsky-lithics'],
        {
          visual: aiClaim('Freshly exposed interior appears homogeneous and matte-waxy to glassy rather than sugary or layered.', ['src-andrefsky-lithics'], 'high'),
          tactile: aiClaim('Smooth, dense feel on fresh surfaces with sharp edge feel compared to gritty coarse sandstone.', ['src-whittaker-flintknapping'], 'medium'),
        },
        [makeFailure('PA000001-f1', 'Medium', 'Selecting coarse sedimentary or heavily weathered cobbles that crumble on impact.', 'High porosity, coarse grain boundaries, or deep chemical weathering prevent smooth Hertzian crack propagation.', 'Discard crumbling cobbles and sample fresher exposures or sub-surface nodules.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'])]
      ),
      makeStep('PA000001-s2', 'Perform a test flake strike and acoustic check',
        'Strike an existing natural acute edge (<90°) lightly with a hard hammerstone to remove a small test flake and expose the interior rock quality beneath the outer cortex.',
        ['src-whittaker-flintknapping', 'src-conchoidal-framework'],
        {
          auditory: aiClaim('Sound, unfractured nodules produce a crisp, high-pitched ringing clink when tapped; internally cracked stone sounds dull or flat.', ['src-whittaker-flintknapping'], 'medium'),
          visual: aiClaim('Clean ripple marks and a smooth curved bulb of percussion appear on the detached flake face.', ['src-conchoidal-framework'], 'high'),
          olfactory: unknownClaim('No reliable olfactory cue is documented for distinguishing workable chert or obsidian.'),
        },
        [makeFailure('PA000001-f2', 'High', 'Core shatters into blocky angular chunks along hidden internal seams.', 'Freeze-thaw stress cracks or tectonic micro-fissures deflect the shock wave unpredictably.', 'Reject blocky shattered cores or salvage only intact interior fragments large enough for smaller tools.', ['src-whittaker-flintknapping'])]
      ),
    ],
    safety: ['Wear impact-rated eye protection whenever striking stone; micro-chips of chert and obsidian travel at high velocity and cause severe eye injury.'],
    successCriteria: ['Test flake detaches with a smooth conchoidal fracture surface and sharp edge without shattering into angular fragments.'],
    outputSpecification: 'Homogeneous, flaw-free toolstone core with exposed interior fabric and at least one acute natural or prepared margin.',
    dependencies: [],
  }),

  // R02
  makeNode({
    id: 'PA000002',
    title: 'Stone-Tool Production & Edge Maintenance (Flintknapping)',
    epoch: 'Paleolithic',
    tags: ['Tools', 'Materials', 'Survival'],
    sources: ['src-whittaker-flintknapping', 'src-andrefsky-lithics', 'src-dibble-lithic-mechanics', 'src-conchoidal-framework'],
    summary: 'Produce sharp flakes and bifacial cutting edges from tested toolstone using controlled platform angle preparation (<90°), direct hard/soft percussion, and pressure-flaking maintenance.',
    inputs: [makeResource('G-00001', '0.5-2', 'kg tested core', 'Flaw-free chert, flint, or obsidian core with accessible platform margins.', ['src-whittaker-flintknapping'])],
    outputs: [makeResource('G-00002', '1-10', 'flakes or 1 biface', 'Sharp feathered-termination flakes or shaped cutting tool.', ['src-whittaker-flintknapping', 'src-dibble-lithic-mechanics'])],
    tools: ['G-00031', 'G-00032', 'G-00033'],
    steps: [
      makeStep('PA000002-s1', 'Prepare and abrade the striking platform',
        'Identify or establish an exterior platform angle strictly less than 90° (typically ~65–80°) and lightly scrub the platform edge with a coarse abrader stone so the percussor bites cleanly instead of crushing weak overhangs.',
        ['src-whittaker-flintknapping', 'src-dibble-lithic-mechanics'],
        {
          tactile: aiClaim('Abraded platform margin feels slightly dulled and sturdy rather than paper-thin and crumbly.', ['src-whittaker-flintknapping'], 'high'),
          visual: aiClaim('Target ridge runs down the core face below the striking point to guide flake length.', ['src-dibble-lithic-mechanics'], 'high'),
        },
        [makeFailure('PA000002-f1', 'Medium', 'Platform crushes into powder without detaching a flake.', 'Exterior platform angle is ≥90° or edge was left too thin without abrasion.', 'Re-establish an acute bevel from the opposite face and abrade firmly before striking again.', ['src-whittaker-flintknapping', 'src-dibble-lithic-mechanics'])]
      ),
      makeStep('PA000002-s2', 'Detach flakes by controlled percussion',
        'Support the core firmly against a padded thigh or leather guard and strike inward and downward with a hammerstone or soft billet at a controlled distance back from the platform edge.',
        ['src-whittaker-flintknapping', 'src-conchoidal-framework'],
        {
          kinesthetic: aiClaim('Clean detachment feels crisp with minimal rebound shock into the supporting hand.', ['src-whittaker-flintknapping'], 'medium'),
          visual: aiClaim('Flake terminates cleanly in a razor-thin feathered edge rather than rolling abruptly outward.', ['src-andrefsky-lithics'], 'high'),
        },
        [makeFailure('PA000002-f2', 'High', 'Hinge or step termination leaves an abrupt wall on the core face blocking subsequent thinning.', 'Insufficient striking force, overly obtuse angle, or poor follow-through caused fracture energy to stall.', 'Approach from the opposite edge or an adjacent ridge to undercut and remove the step/hinge mass.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'])]
      ),
      makeStep('PA000002-s3', 'Retouch and resharpen working edge by pressure flaking',
        'Press a pointed antler or hardwood flaker inward and downward against a supported, abraded edge to pop off small shaping flakes and restore dull cutting edges.',
        ['src-whittaker-flintknapping'],
        {
          auditory: aiClaim('Sharp, quiet snap confirms clean pressure-flake detachment.', ['src-whittaker-flintknapping'], 'medium'),
          tactile: unknownClaim('Quantitative force thresholds vary widely by raw stone toughness and flaker tip geometry; exact Newton values are not universally standardized in cited texts.'),
        },
        [makeFailure('PA000002-f3', 'Medium', 'Tool snaps transversely (end shock / bending break) during thinning.', 'Inadequate support beneath the mid-section allowed bending stress to exceed tensile strength.', 'Support the entire length of the blade firmly on a leather pad during both percussion and pressure work.', ['src-whittaker-flintknapping'])]
      ),
    ],
    safety: [
      'Wear safety glasses and work over a drop cloth in a well-ventilated outdoor area to avoid both eye injuries and inhalation of fine crystalline silica dust.',
      'Protect legs and hands with thick leather pads; freshly struck flint and obsidian edges are sharper than steel scalpels.',
    ],
    successCriteria: ['Produces continuous, sharp, feathered flakes or a symmetrical biface capable of clean slicing cuts on woody stems and plant fibers.'],
    outputSpecification: 'Functional flaked stone blade or biface with acute, serviceable edge geometry and minimal step fractures.',
    dependencies: [{ nodeId: 'PA000001', type: 'prerequisite', version: null }],
  }),

  // R03
  makeNode({
    id: 'PB000001',
    title: 'Plant-Fiber Characterization & Bast Harvesting',
    epoch: 'Paleolithic',
    tags: ['Materials', 'Survival'],
    sources: ['src-bergfjord-bast-microscopy', 'src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'],
    summary: 'Harvest, ret or decorticate, and characterize cellulose-rich plant bast fibers (such as stinging nettle or flax) to obtain clean, high-tensile fiber bundles free of woody pith.',
    inputs: [makeResource('G-00003', '20-50', 'mature stalks', 'Mature, straight stalks (e.g., late-summer Urtica dioica or flax) with long internodes and minimal branching.', ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'])],
    outputs: [makeResource('G-00004', '30-100', 'grams dry bast fiber', 'Clean, flexible, separated bast fiber strands with intact tensile strength.', ['src-bodros-nettle-tensile'])],
    tools: [],
    steps: [
      makeStep('PB000001-s1', 'Harvest mature stems and strip leaves',
        'Collect mature, unrotted fibrous stalks near the end of the growing season when bast cell walls are well developed, and strip off leaves and side shoots.',
        ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'],
        {
          visual: aiClaim('Mature stems show firm fibrous outer bark rather than soft watery green shoots.', ['src-bergfjord-nettle-2012'], 'medium'),
          tactile: aiClaim('Outer bark peels in long continuous ribbons when scored rather than snapping short.', ['src-bodros-nettle-tensile'], 'medium'),
        },
        [makeFailure('PB000001-f1', 'Medium', 'Harvested fibers snap easily with low tensile strength.', 'Stems were harvested too young (underdeveloped cellulose walls) or already field-rotted by fungi.', 'Harvest mature standing stems before prolonged winter decay and dry promptly if not retting immediately.', ['src-bodros-nettle-tensile'])]
      ),
      makeStep('PB000001-s2', 'Separate bast layer from woody core (mechanical decortication or controlled retting)',
        'Either split and peel the outer fibrous bark directly from crushed stalks, or subject stalks to monitored dew/water retting to loosen pectin binders, then dry, break, and comb away the brittle inner woody core (hurd).',
        ['src-bergfjord-bast-microscopy', 'src-bergfjord-nettle-2012'],
        {
          tactile: aiClaim('Properly retted bast slips cleanly off the inner woody core without turning mushy.', ['src-bergfjord-nettle-2012'], 'medium'),
          olfactory: aiClaim('Water retting produces a noticeable organic fermentation odor; pungent putrefaction indicates over-retting risk.', ['src-bergfjord-nettle-2012'], 'low'),
        },
        [makeFailure('PB000001-f2', 'High', 'Over-retted fibers weaken and turn brittle or slimy.', 'Microbial breakdown progressed past pectin into the structural cellulose microfibrils.', 'Inspect retted stalks daily; stop retting immediately once bark separates cleanly from the core, rinse, and air-dry.', ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'])]
      ),
    ],
    safety: ['Wear gloves when handling fresh stinging nettle (Urtica dioica) or irritating sap plants; wash hands after water retting due to microbial load in stagnant retting water.'],
    successCriteria: ['Individual extracted fiber strands flex without snapping and resist hand-pull breakage with uniform pale-tan to silvery cellulose strands.'],
    outputSpecification: 'Dry, comb-cleaned cellulose bast fiber bundles with woody hurd removed and natural twist direction noted.',
    dependencies: [],
  }),

  // R04
  makeNode({
    id: 'PB000002',
    title: 'Two-Ply Reverse-Wrap Fiber Cordage',
    epoch: 'Paleolithic',
    tags: ['Materials', 'Tools', 'Survival'],
    sources: ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile', 'src-bergfjord-bast-microscopy'],
    summary: 'Construct load-bearing, non-unravelling two-ply cordage from prepared plant bast fibers using opposing strand and ply twists (reverse-wrap / counter-twist) and staggered splices.',
    inputs: [makeResource('G-00004', '30-100', 'grams bast fiber', 'Long, combed bast fiber bundles lightly dampened for flexibility.', ['src-bodros-nettle-tensile'])],
    outputs: [makeResource('G-00005', '2-5', 'meters 2-ply cordage', 'Balanced 3–5 mm diameter two-ply cordage suitable for bow-drill strings and lashings.', ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'])],
    tools: [],
    steps: [
      makeStep('PB000002-s1', 'Initiate the bight and counter-twist two plies',
        'Fold an unequal bundle of fibers off-center so splice points will be staggered, twist the upper ply tightly away from you (e.g., S-twist), then cross it over the lower ply toward you (opposite Z-ply direction) so internal torque locks the cord.',
        ['src-bergfjord-nettle-2012', 'src-bergfjord-bast-microscopy'],
        {
          tactile: aiClaim('Cord feels firm, springy, and balanced—neither loose and fuzzy nor kinking back on itself excessively.', ['src-bergfjord-nettle-2012'], 'medium'),
          visual: aiClaim('Uniform helical lay angle (~30–45°) along the cord with consistent diameter.', ['src-bergfjord-nettle-2012'], 'medium'),
        },
        [makeFailure('PB000002-f1', 'Medium', 'Cord unravels immediately when released.', 'Strands and plies were twisted in the same rotational direction rather than opposite directions.', 'Ensure individual strands twist opposite to the direction in which the two plies wrap around one another.', ['src-bergfjord-nettle-2012'])]
      ),
      makeStep('PB000002-s2', 'Stagger splices to extend length continuously',
        'Before a ply thins below half its target thickness, lay a fresh tapered fiber bundle alongside it and twist both together for several turns; stagger splices between the two plies so weak points never coincide.',
        ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'],
        {
          visual: aiClaim('Diameter stays even across splices with only short tapered fiber tails protruding.', ['src-bergfjord-nettle-2012'], 'medium'),
          auditory: unknownClaim('No diagnostic auditory cue is documented for manual cordage twisting.'),
        },
        [makeFailure('PB000002-f2', 'High', 'Cord pulls apart under moderate load by fiber slippage at a splice.', 'Insufficient overlap length or both plies spliced at the same point allowed inter-fibrillar slippage.', 'Overlap new fibers by at least 5–8 cm with tight ply twist and stagger splices by at least 10 cm between plies.', ['src-bodros-nettle-tensile'])]
      ),
    ],
    safety: ['Never rely on unrated hand-made natural cordage for human life-support suspension or overhead loads without generous safety margins and destructive sample load testing.'],
    successCriteria: ['Finished cord does not unravel when slack, exhibits uniform diameter, and passes a controlled static tension pull test appropriate to its intended use.'],
    outputSpecification: 'Continuous, twist-balanced two-ply bast cordage with staggered splices and whipped/knotted ends.',
    dependencies: [{ nodeId: 'PB000001', type: 'prerequisite', version: null }],
  }),

  // R05
  makeNode({
    id: 'PC000001',
    title: 'Wood Selection, Joining & Structural Shelter Components',
    epoch: 'Paleolithic',
    tags: ['Infrastructure', 'Materials', 'Tools', 'Survival'],
    sources: ['src-usda-wood-handbook'],
    summary: 'Select straight, defect-free timber poles, account for moisture-driven shrinkage and anisotropic grain strength, and form notched and lashed load-bearing structural joints.',
    inputs: [
      makeResource('G-00006', '4-12', 'structural poles', 'Straight hardwood or softwood poles selected free of severe knots, spiral grain, or decay.', ['src-usda-wood-handbook']),
      makeResource('G-00005', '10-20', 'meters cordage', 'Tightly laid cordage for square, diagonal, and tripod lashings.', ['src-usda-wood-handbook']),
    ],
    outputs: [makeResource('G-00006', '1', 'joined frame assembly', 'Triangulated notched-and-lashed timber joint assembly capable of resisting shear and racking.', ['src-usda-wood-handbook'])],
    tools: ['G-00002'],
    steps: [
      makeStep('PC000001-s1', 'Grade poles for grain alignment, moisture, and defect avoidance',
        'Select structural poles with straight longitudinal grain (parallel to load axis), orient natural sweep upward on horizontal beams, and strip bark to reduce insect/fungal decay during seasoning.',
        ['src-usda-wood-handbook'],
        {
          visual: aiClaim('Bark-stripped wood shows continuous straight grain lines without large dead knots near mid-span tension faces.', ['src-usda-wood-handbook'], 'high'),
          tactile: aiClaim('Seasoned wood feels noticeably lighter and drier than green timber, which shrinks tangentially and radially as it dries below fiber saturation (~30% MC).', ['src-usda-wood-handbook'], 'high'),
        },
        [makeFailure('PC000001-f1', 'High', 'Horizontal beam splits or breaks suddenly under load.', 'Large knot or severe cross-grain located on the lower (tension) side of a bending member greatly reduces modulus of rupture.', 'Keep knot-free straight grain on the tension face, increase pole diameter, or reduce unsupported span.', ['src-usda-wood-handbook'])]
      ),
      makeStep('PC000001-s2', 'Cut interlocking notches and secure with frapped lashings',
        'Cut shallow seating notches (≤1/4 pole depth to avoid weakening the beam) so vertical loads bear directly wood-on-wood, then bind joints with square or diagonal lashings tightened with perpendicular frapping turns.',
        ['src-usda-wood-handbook'],
        {
          kinesthetic: aiClaim('Completed joint shows zero play or rotation when racked by hand.', ['src-usda-wood-handbook'], 'medium'),
          auditory: unknownClaim('No reliable universal auditory cue is established for joint tightness; inspect mechanically by hand loading.'),
        },
        [makeFailure('PC000001-f2', 'Medium', 'Lashings loosen days or weeks after construction.', 'Green poles shrink radially/tangentially during drying below 30% moisture content and wet cordage stretches.', 'Use seasoned poles where possible, pre-stretch cordage, rely on wood-on-wood bearing notches, and re-tension lashings after drying.', ['src-usda-wood-handbook'])]
      ),
    ],
    safety: [
      'Stabilize all workpieces before cutting or notching with stone or metal blades; never cut toward the body.',
      'Individual joint strength does not validate a full occupied building roof; test structural loads incrementally and respect local wind and snow loads.',
    ],
    successCriteria: ['Notched joints transfer vertical load directly through wood-to-wood bearing surfaces and resist lateral racking without cordage slip.'],
    outputSpecification: 'Triangulated, bearing-notched, and frapped timber structural sub-assembly with documented timber species and seasoning state.',
    dependencies: [
      { nodeId: 'PA000002', type: 'prerequisite', version: null },
      { nodeId: 'PB000002', type: 'prerequisite', version: null },
    ],
  }),

  // R06
  makeNode({
    id: 'PD000001',
    title: 'Clay Mineralogy & Temper Characterization',
    epoch: 'Neolithic',
    tags: ['Materials', 'Infrastructure'],
    sources: ['src-usgs-mcs-clays-lime', 'src-rye-pottery-smithsonian'],
    summary: 'Identify wild clay deposits, evaluate plasticity and linear drying shrinkage (kaolinite vs illite vs high-shrink smectite), and formulate tempered ceramic pastes that survive drying and firing.',
    inputs: [
      makeResource('G-00007', '5-10', 'kg raw natural clay', 'Wild alluvial or residual clay cleaned of roots, pebbles, and coarse limestone lumps.', ['src-usgs-mcs-clays-lime', 'src-rye-pottery-smithsonian']),
      makeResource('G-00008', '1-3', 'kg non-plastic temper', 'Sieved quartz sand, crushed fired grog, or organic fiber added at ~15–30% by volume as needed.', ['src-rye-pottery-smithsonian']),
      makeResource('G-00022', '1-2', 'liters water', 'Clean water for levigation/slaking and plasticity adjustment.', ['src-rye-pottery-smithsonian']),
    ],
    outputs: [makeResource('G-00009', '6-12', 'kg tempered clay body', 'Homogeneous, air-free ceramic paste exhibiting controlled plasticity and ≤10% linear drying shrinkage.', ['src-rye-pottery-smithsonian'])],
    tools: [],
    steps: [
      makeStep('PD000001-s1', 'Test raw clay plasticity and shrinkage (coil-bend & shrinkage bar test)',
        'Wet a small sample to workable consistency, roll a pencil-thick coil and bend it around a finger to test plasticity, and dry a measured 100 mm test bar to measure linear shrinkage percentage.',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {
          tactile: aiClaim('Workable plastic clay bends into a tight loop without tearing; overly sticky "fat" smectite-rich clay clings heavily to fingers and shrinks excessively.', ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'], 'high'),
          visual: aiClaim('Excessive drying cracks or >10–12% bar shrinkage indicates high-shrink clay requiring non-plastic temper.', ['src-rye-pottery-smithsonian'], 'high'),
        },
        [makeFailure('PD000001-f1', 'High', 'Pure untempered clay cracks apart while drying.', 'High clay-mineral surface area (especially smectite/montmorillonite) causes steep moisture-gradient shrinkage stresses.', 'Blend 15–30% inert temper (sand or crushed grog) thoroughly into the clay and re-test shrinkage bars.', ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'])]
      ),
      makeStep('PD000001-s2', 'Remove calcareous inclusions, add temper, and wedge thoroughly',
        'Dry, crush, and sieve raw clay (or levigate in water) to remove limestone pebbles (>1 mm), fold in measured non-plastic temper, and knead/wedge repeatedly to equalize moisture and expel trapped air pockets.',
        ['src-rye-pottery-smithsonian'],
        {
          visual: aiClaim('Cross-section sliced with a cord shows uniform temper dispersion with zero air voids or dry streaks.', ['src-rye-pottery-smithsonian'], 'high'),
          olfactory: aiClaim('Damp natural clay has a characteristic earthy geosmin scent; sour sulfurous odor indicates anaerobic bacterial aging (often improving plasticity if free of debris).', ['src-rye-pottery-smithsonian'], 'low'),
        },
        [makeFailure('PD000001-f2', 'High', 'Lime popping (spalling craters) blows out vessel walls days after firing.', 'Unremoved calcium carbonate (limestone) chunks calcined to CaO during firing and later expanded explosively by absorbing ambient humidity.', 'Sieve dry clay finely or levigate to remove all carbonate pebbles prior to tempering.', ['src-rye-pottery-smithsonian'])]
      ),
    ],
    safety: ['Control dry clay and silica sand dust during crushing and sieving by working outdoors upwind or using wet levigation; crystalline silica dust is a serious respiratory hazard.'],
    successCriteria: ['Tempered test bar dries intact without warping or cracking and bends cleanly as a wet coil without surface tearing.'],
    outputSpecification: 'Documented clay-temper paste with measured drying shrinkage rate, temper ratio, and verified absence of coarse limestone inclusions.',
    dependencies: [],
  }),

  // R07
  makeNode({
    id: 'PD000002',
    title: 'Hand-Built Unfired Ceramic Forming & Controlled Drying',
    epoch: 'Neolithic',
    tags: ['Materials', 'Infrastructure'],
    sources: ['src-rye-pottery-smithsonian'],
    summary: 'Form uniform-walled vessels from tempered clay by pinching or coiling, compress coil seams thoroughly, and dry vessels slowly to equilibrium bone-dry state prior to firing.',
    inputs: [makeResource('G-00009', '2-5', 'kg tempered clay body', 'Well-wedged, air-free clay body formulated from characterized clay and temper.', ['src-rye-pottery-smithsonian'])],
    outputs: [makeResource('G-00010', '1-2', 'bone-dry greenware vessels', 'Crack-free unfired ceramic vessels with uniform 6–10 mm wall thickness ready for preheating.', ['src-rye-pottery-smithsonian'])],
    tools: [],
    steps: [
      makeStep('PD000002-s1', 'Build vessel walls by coiling and compress seams',
        'Form a slightly rounded flat base, stack uniform coils slightly overlapping, and smear clay firmly downward across every interior and exterior join while supporting the opposite wall to maintain even thickness (typically 6–10 mm).',
        ['src-rye-pottery-smithsonian'],
        {
          tactile: aiClaim('Wall thickness feels uniform between thumb and fingers from base to rim with no thin pinched rings or heavy thick lumps.', ['src-rye-pottery-smithsonian'], 'high'),
          visual: aiClaim('Surface shows smooth joined contours without horizontal seam grooves.', ['src-rye-pottery-smithsonian'], 'high'),
        },
        [makeFailure('PD000002-f1', 'High', 'Horizontal cracking along coil seams during drying or firing.', 'Incomplete mechanical bonding or overly dry coils prevented clay platelets from interlocking across the join.', 'Score and lightly moisten joins, smear clay firmly across seams on both faces, and avoid joining clay at mismatched moisture states.', ['src-rye-pottery-smithsonian'])]
      ),
      makeStep('PD000002-s2', 'Slow shaded drying to leather-hard and bone-dry stages',
        'Dry vessels slowly out of direct sun and wind (covered loosely at first so rim and base dry at matching rates) until leather-hard for optional smoothing/burnishing, then continue drying until fully bone-dry.',
        ['src-rye-pottery-smithsonian'],
        {
          tactile: aiClaim('Bone-dry greenware feels at room temperature against the cheek or wrist rather than cool and damp.', ['src-rye-pottery-smithsonian'], 'high'),
          visual: aiClaim('Clay color lightens uniformly across the entire base and rim with no dark damp patches remaining.', ['src-rye-pottery-smithsonian'], 'high'),
        },
        [makeFailure('PD000002-f2', 'Medium', 'Vertical rim cracks or warped base during drying.', 'Uneven evaporation caused the thin rim to shrink faster than the thicker damp base.', 'Keep wall thickness uniform, set vessels on porous boards, invert once leather-hard, and dry slowly under loose cloth or shade.', ['src-rye-pottery-smithsonian'])]
      ),
    ],
    safety: ['Bone-dry clay dust should be wiped with a damp sponge rather than dry-sanded indoors to avoid inhaling fine silica and clay particulates.'],
    successCriteria: ['Vessel reaches uniform ambient temperature and lightened dry color with zero visible seam cracks, rim splits, or base warping.'],
    outputSpecification: 'Uniform-walled, crack-free bone-dry greenware ready for slow water-smoking preheat.',
    dependencies: [{ nodeId: 'PD000001', type: 'prerequisite', version: null }],
  }),

  // R08
  makeNode({
    id: 'FA000001',
    title: 'Solid Biomass Fuel Characterization & Seasoning',
    epoch: 'Paleolithic',
    tags: ['Energy', 'Materials', 'Survival'],
    sources: ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
    summary: 'Classify wood fuels by density and species, split and stack fuelwood for air seasoning below ~20% moisture content, and account for moisture penalty on net heating value.',
    inputs: [makeResource('G-00006', '20-100', 'kg green or air-dry wood', 'Harvested hardwood or softwood branches and split logs.', ['src-usda-wood-handbook', 'src-fao-charcoal-41'])],
    outputs: [makeResource('G-00012', '15-80', 'kg seasoned fuelwood', 'Air-seasoned split wood at ~12–20% moisture content ready for clean combustion or carbonization.', ['src-usda-wood-handbook', 'src-fao-charcoal-41'])],
    tools: ['G-00002'],
    steps: [
      makeStep('FA000001-s1', 'Split rounds and stack off-ground with cross-ventilation',
        'Split logs larger than ~8–10 cm diameter to expose porous end-grain and radial surfaces, then stack off damp soil under top cover with open sides so air circulates freely through the pile.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {
          visual: aiClaim('Radial end-grain checking (small radial cracks) develops as wood dries below fiber saturation (~30% MC).', ['src-usda-wood-handbook'], 'high'),
          tactile: aiClaim('Seasoned fuel feels noticeably lighter and warmer to the touch than heavy, cool green wood.', ['src-usda-wood-handbook'], 'medium'),
        },
        [makeFailure('FA000001-f1', 'Medium', 'Stacked wood develops fungal rot or remains too wet (>30% MC) after months.', 'Direct ground contact or airtight plastic wrapping trapped moisture and prevented evaporation.', 'Elevate stacks on skids, leave sides open to prevailing wind, and cover only the top from rain.', ['src-usda-wood-handbook', 'src-fao-charcoal-41'])]
      ),
      makeStep('FA000001-s2', 'Verify seasoning readiness before thermal work',
        'Knock two split billets together and inspect freshly split interior faces (or measure oven-dry weight loss / moisture meter reading) to confirm moisture is below ~20% before firing kilns or hearths.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {
          auditory: aiClaim('Dry seasoned wood billets produce a sharp, hollow resonant clack when struck together; wet wood produces a dull thud.', ['src-usda-wood-handbook'], 'medium'),
          olfactory: unknownClaim('Aromatic volatile loss varies strongly by tree species and is not a reliable quantitative moisture indicator.'),
        },
        [makeFailure('FA000001-f2', 'Medium', 'Fire smokes heavily, hisses, and fails to reach high hearth temperatures.', 'Excess water consumes substantial latent heat of vaporization (~2.26 MJ/kg water) before wood reaches pyrolysis temperature.', 'Replace wet logs with split seasoned fuel below 20% MC; reserve damp wood only for slow pre-drying away from the core.', ['src-usda-wood-handbook', 'src-fao-charcoal-41'])]
      ),
    ],
    safety: ['Keep wood stacks clear of ignition sources and maintain safe footing when splitting billets with wedges or cutting tools.'],
    successCriteria: ['Fuelwood shows end-grain checking, sharp resonant acoustic clack, and burns with minimal white steam hissing at the ends.'],
    outputSpecification: 'Air-seasoned split wood fuel (<20% moisture content) sorted by density (softwood kindling vs dense hardwood coaling fuel).',
    dependencies: [],
  }),

  // R09
  makeNode({
    id: 'FA000002',
    title: 'Friction Fire Ignition & Controlled Thermal Context',
    epoch: 'Paleolithic',
    tags: ['Energy', 'Survival', 'Tools'],
    sources: ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
    summary: 'Generate a self-sustaining glowing wood-char ember (~400–430°C) via bow-drill friction pyrolysis of dry low-to-medium density wood, transfer it to a dry tinder bundle, and document fuel and airflow context.',
    inputs: [
      makeResource('G-00012', '1-3', 'kg dry wood', 'Bone-dry low-to-medium density hearth/spindle wood plus graded kindling.', ['src-usda-wood-handbook']),
      makeResource('G-00013', '1', 'fist-sized tinder bundle', 'Fluffed, bone-dry fibrous tinder nest.', ['src-usda-wood-handbook']),
    ],
    outputs: [makeResource('G-00012', '1', 'active controlled hearth fire', 'Sustained flaming hearth fire with documented fuel type, dryness, and airflow context.', ['src-usda-wood-handbook'])],
    tools: ['G-00034', 'G-00002'],
    steps: [
      makeStep('FA000002-s1', 'Carve bow-drill notch and burn-in spindle socket',
        'Shape a dry spindle and flat hearth board from compatible soft-to-medium wood, burn a shallow mating socket, then carve a ~45° V-shaped notch stopping just short of socket center to collect fine char dust.',
        ['src-usda-wood-handbook'],
        {
          visual: aiClaim('Socket shows a clean dark scorched ring and notch apex reaches near the socket center.', ['src-usda-wood-handbook'], 'medium'),
          tactile: aiClaim('Notched wood feels completely dry and dents slightly with a thumbnail (neither rock-hard nor punky rotten).', ['src-usda-wood-handbook'], 'medium'),
        },
        [makeFailure('FA000002-f1', 'Medium', 'Socket polishes glossy and squeaks without producing dark dust.', 'Excessive resin, overly dense wood, or insufficient downward pressure glazed the interface instead of abrading dust.', 'Roughen the socket with a pinch of dry sand or switch to a less resinous, lower-density wood species.', ['src-usda-wood-handbook'])]
      ),
      makeStep('FA000002-s2', 'Drive pyrolysis to ember ignition (~400–430°C) and blow tinder to flame',
        'Operate smooth full-length bow strokes with steady downward pressure until coarse brown dust shifts to fine black char and dense smoke rises from the notch pile itself; pause, verify self-sustaining glowing ember, transfer to dry tinder nest, and supply gentle steady airflow until flame erupts.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {
          visual: aiClaim('Char dust transitions from tan to fine dark brown/black and emits a persistent thin plume of smoke after drilling stops.', ['src-usda-wood-handbook'], 'high'),
          olfactory: aiClaim('Sharp acrid wood-pyrolysis scent intensifies just as the char pile approaches self-ignition.', ['src-usda-wood-handbook'], 'medium'),
          auditory: aiClaim('Smooth, quiet rhythmic grinding rather than high-pitched squeaking indicates active char production.', ['src-usda-wood-handbook'], 'medium'),
        },
        [makeFailure('FA000002-f2', 'Medium', 'Dust pile smokes while drilling but cools immediately when stopping.', 'Moisture in the wood absorbed thermal energy via evaporation or drilling stopped before the char mass exceeded ~400°C.', 'Pre-dry components, fill the notch completely with fine black dust, and apply a final 10-second burst of higher speed and downward pressure.', ['src-usda-wood-handbook'])]
      ),
    ],
    safety: [
      'Clear at least a 2–3 meter mineral-soil perimeter free of dry brush, obey local fire regulations, and keep water or dirt on hand to extinguish embers completely.',
      'Hold the smoking tinder bundle downwind and away from the face to prevent smoke inhalation and sudden flash burns upon ignition.',
    ],
    successCriteria: ['Glowing ember self-propagates for >30 seconds without drilling and ignites dry tinder and kindling into a controlled hearth fire.'],
    outputSpecification: 'Controlled open hearth fire with recorded wood species, ambient humidity/wind conditions, and ignition duration.',
    dependencies: [
      { nodeId: 'FA000001', type: 'prerequisite', version: null },
      { nodeId: 'PA000002', type: 'prerequisite', version: null },
      { nodeId: 'PB000002', type: 'prerequisite', version: null },
    ],
  }),

  // R10
  makeNode({
    id: 'FB000001',
    title: 'Open-Pit & Clamp Ceramic Firing',
    epoch: 'Neolithic',
    tags: ['Materials', 'Energy', 'Infrastructure'],
    sources: ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
    summary: 'Transform bone-dry unfired clay vessels into permanent earthenware ceramic (~700–900°C) using staged water-smoking preheat, controlled passage through the 573°C quartz inversion, peak soak, and slow cooling.',
    inputs: [
      makeResource('G-00010', '1-6', 'bone-dry vessels', 'Thoroughly air-dried, crack-free tempered greenware.', ['src-rye-pottery-smithsonian']),
      makeResource('G-00012', '20-60', 'kg seasoned fuelwood', 'Dry split wood and bark fuel capable of reaching ~750–900°C in a covered pit or clamp.', ['src-rye-pottery-smithsonian', 'src-fao-charcoal-41']),
    ],
    outputs: [makeResource('G-00011', '1-6', 'fired earthenware vessels', 'Permanent, water-insoluble porous terracotta ceramic.', ['src-rye-pottery-smithsonian'])],
    tools: ['G-00042'],
    steps: [
      makeStep('FB000001-s1', 'Slow water-smoking preheat (<200°C)',
        'Position vessels near a small warming fire and rotate periodically for 1–2 hours so residual atmospheric moisture escapes gently below 100–200°C before vessels touch direct embers.',
        ['src-rye-pottery-smithsonian'],
        {
          tactile: aiClaim('Vessels become too hot to hold comfortably (~60–90°C) evenly all around before entering the main fuel bed.', ['src-rye-pottery-smithsonian'], 'high'),
          auditory: aiClaim('Absence of popping or ticking sounds indicates moisture is escaping without internal steam pressure buildup.', ['src-rye-pottery-smithsonian'], 'high'),
        },
        [makeFailure('FB000001-f1', 'High', 'Explosive spalling (dunting flakes pop off vessel walls) early in firing.', 'Rapid heating above 100°C flashed residual pore water into steam faster than clay permeability could vent it.', 'Ensure vessels are truly bone-dry and extend gentle water-smoking preheat before direct flame contact.', ['src-rye-pottery-smithsonian'])]
      ),
      makeStep('FB000001-s2', 'Ramp through 573°C quartz inversion to ~700–900°C peak and cool slowly',
        'Build dry fuel evenly around and over preheated vessels, raising heat steadily through clay dehydroxylation (~500–650°C) and quartz inversion (573°C) to dull-to-cherry red glow (~700–850°C), then allow ash blanket to insulate slow cooling to ambient temperature.',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Vessels glow dull red (~650–750°C) to bright cherry red (~800–900°C) inside the ember bed.', ['src-rye-pottery-smithsonian'], 'high'),
          auditory: aiClaim('Once completely cool, properly fired earthenware emits a clear metallic-like ring when tapped lightly with a knuckle, whereas underfired clay sounds dull.', ['src-rye-pottery-smithsonian'], 'high'),
        },
        [makeFailure('FB000001-f2', 'High', 'Sharp clean dunting cracks form during rapid heating or sudden cold-air exposure.', 'Steep thermal gradient across the 573°C alpha-beta quartz volume change (~1% expansion/contraction) fractured the vessel.', 'Avoid adding cold fuel drafts directly onto glowing pots and keep vessels buried in warm ash until cool enough to handle.', ['src-rye-pottery-smithsonian'])]
      ),
    ],
    safety: [
      'Maintain safe clearance during heating in case an insufficiently dried vessel spalls hot ceramic fragments; wear eye protection and heat-resistant gloves.',
      'Never uncover glowing pottery into sudden gusts or handle warm vessels bare-handed.',
    ],
    successCriteria: ['Cooled ceramic rings clearly when tapped, does not slake or soften when soaked in water for 24 hours, and has no structural cracks.'],
    outputSpecification: 'Sintered porous earthenware fired to ~700–900°C under recorded fuel, pit geometry, and (if measured) thermocouple profile.',
    dependencies: [
      { nodeId: 'PD000002', type: 'prerequisite', version: null },
      { nodeId: 'FA000002', type: 'prerequisite', version: null },
    ],
  }),

  // Charcoal Production
  makeNode({
    id: 'FC000001',
    title: 'Wood Charcoal Production via Earth-Mound Pyrolysis',
    epoch: 'Bronze Age',
    tags: ['Energy', 'Materials', 'Metallurgy'],
    sources: ['src-fao-charcoal-41', 'src-usda-wood-handbook'],
    summary: 'Convert seasoned hardwood into high-carbon lump charcoal via controlled oxygen-limited pyrolysis in an earth-sealed mound kiln, using smoke transitions to regulate airflow and prevent ash-over.',
    inputs: [makeResource('G-00012', '50-300', 'kg seasoned hardwood', 'Uniform-diameter split hardwood seasoned below 20% moisture content.', ['src-fao-charcoal-41'])],
    outputs: [makeResource('G-00014', '10-65', 'kg lump wood charcoal', 'Dry, brittle, glossy-black carbonized charcoal (~15–25% dry weight yield in traditional earth mounds).', ['src-fao-charcoal-41'])],
    tools: ['G-00042'],
    steps: [
      makeStep('FC000001-s1', 'Stack wood tightly and seal with earth/turf blanket leaving controlled vents',
        'Arrange seasoned logs densely around a central kindling chimney to minimize void spaces, cover with a layer of green brush/leaves and then damp sandy soil (10–20 cm thick), leaving small base air inlets and a top flue.',
        ['src-fao-charcoal-41'],
        {
          visual: aiClaim('Earth cover is continuous and compacted without open cracks that could admit uncontrolled air.', ['src-fao-charcoal-41'], 'high'),
          tactile: aiClaim('Cover soil is slightly damp and sandy-loam enough to seal without baking into wide shrinkage fissures.', ['src-fao-charcoal-41'], 'medium'),
        },
        [makeFailure('FC000001-f1', 'High', 'Air leaks develop in the soil mantle, burning wood completely to white ash.', 'Dry clayey cover cracked under heat or rapid settling collapsed part of the stack.', 'Patrol the mound continuously and immediately patch any glowing cracks or settling depressions with fresh damp earth.', ['src-fao-charcoal-41'])]
      ),
      makeStep('FC000001-s2', 'Monitor drying and exothermic pyrolysis (~280–450°C) by smoke cues',
        'Ignite the central flue, allow moisture to vent as thick white steam-smoke, then progressively throttle base air inlets once heavy yellowish-grey acrid pyrolysis smoke emerges, watching until vent smoke turns thin, crisp, and pale blue.',
        ['src-fao-charcoal-41'],
        {
          visual: aiClaim('Smoke progresses from dense white water vapor → heavy yellow-grey pyrolysis smoke → thin translucent blue haze signaling carbonization completion.', ['src-fao-charcoal-41'], 'high'),
          olfactory: aiClaim('Acrid wood-vinegar and tar smell peaks during active pyrolysis and subsides noticeably as carbonization finishes.', ['src-fao-charcoal-41'], 'medium'),
        },
        [makeFailure('FC000001-f2', 'Medium', 'Yield contains large amounts of uncarbonized brown "brands".', 'Kiln vents were sealed too early or wet logs prevented heat propagation to outer edges.', 'Use uniformly dried wood and wait until thin blue smoke appears across perimeter vents before final sealing.', ['src-fao-charcoal-41'])]
      ),
      makeStep('FC000001-s3', 'Seal completely and cool to ambient before opening',
        'Plug all inlet and exhaust vents tightly with damp soil and allow the mound to cool completely (often 24–72+ hours depending on size) before uncovering and sorting lump charcoal.',
        ['src-fao-charcoal-41'],
        {
          tactile: aiClaim('Soil mantle feels cool to the back of the hand across the entire mound prior to opening.', ['src-fao-charcoal-41'], 'high'),
          auditory: aiClaim('Well-carbonized lump charcoal fractures cleanly with a crisp metallic clink when pieces are tapped together.', ['src-fao-charcoal-41'], 'high'),
        },
        [makeFailure('FC000001-f3', 'High', 'Hot charcoal spontaneously re-ignites upon exposure to air when opened prematurely.', 'Residual core temperatures above ~80–100°C rapidly oxidize fresh atmospheric oxygen.', 'Never open a warm kiln; keep water or dry earth ready when raking out and spread charcoal in a thin layer to monitor for hotspots.', ['src-fao-charcoal-41'])]
      ),
    ],
    safety: [
      'Pyrolysis emits toxic carbon monoxide (CO) and irritating tars; operate strictly outdoors with clear downwind separation and never enclose in a shed.',
      'Freshly unloaded charcoal can self-heat; store away from structures for at least 48 hours after cooling before bagging.',
    ],
    successCriteria: ['Charcoal lumps are uniformly black through their cross-section, break crisply with a conchoidal sheen, ring clearly, and burn nearly smokeless.'],
    outputSpecification: 'Dry, low-volatile lump wood charcoal suitable for metallurgical smelting, forging, or agricultural biochar grinding.',
    dependencies: [
      { nodeId: 'FA000001', type: 'prerequisite', version: null },
      { nodeId: 'FA000002', type: 'prerequisite', version: null },
    ],
  }),

  // Lime Mortar
  makeNode({
    id: 'CA000001',
    title: 'Quicklime Calcination & Slaked Lime Mortar Production',
    epoch: 'Neolithic',
    tags: ['Chemical', 'Materials', 'Infrastructure'],
    sources: ['src-usgs-mcs-clays-lime', 'src-fao-charcoal-41'],
    summary: 'Calcine calcium carbonate limestone near 900–1000°C into reactive quicklime (CaO), safely hydrate (slake) into calcium hydroxide putty (Ca(OH)2), and mix breathable lime mortar that cures by atmospheric CO2 carbonation.',
    inputs: [
      makeResource('G-00015', '20-50', 'kg pure limestone', 'Clean high-calcium limestone (CaCO3) broken to uniform 4–8 cm lumps.', ['src-usgs-mcs-clays-lime']),
      makeResource('G-00014', '20-60', 'kg charcoal or dry wood fuel', 'High-heat fuel sufficient to hold kiln interior at 900–1000°C for several hours.', ['src-usgs-mcs-clays-lime', 'src-fao-charcoal-41']),
      makeResource('G-00022', '15-40', 'liters clean water', 'Excess clean water for controlled wet slaking into putty.', ['src-usgs-mcs-clays-lime']),
    ],
    outputs: [
      makeResource('G-00016', '10-25', 'kg quicklime (CaO)', 'Calcined calcium oxide intermediate (~56% mass of pure dry CaCO3).', ['src-usgs-mcs-clays-lime']),
      makeResource('G-00017', '25-60', 'kg slaked lime putty', 'Matured Ca(OH)2 binder ready to blend ~1:2.5–3 with sharp sand for mortar.', ['src-usgs-mcs-clays-lime']),
    ],
    tools: ['G-00042'],
    steps: [
      makeStep('CA000001-s1', 'Calcine limestone at 900–1000°C',
        'Load uniform limestone lumps into a stone or clay kiln with fuel and maintain ~900–1000°C until thermal decomposition drives off CO2 (CaCO3 → CaO + CO2), then cool dry.',
        ['src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Fully calcined quicklime lumps appear bright matte white/chalky and slightly shrunken compared to raw grey limestone.', ['src-usgs-mcs-clays-lime'], 'high'),
          tactile: aiClaim('Properly burnt quicklime feels dramatically lighter (~40–44% mass loss) than unburnt limestone of the same size.', ['src-usgs-mcs-clays-lime'], 'high'),
        },
        [makeFailure('CA000001-f1', 'Medium', 'Lumps remain dense, heavy, and fail to react with water ("underburnt core").', 'Kiln temperature remained below ~850–900°C or soak time was too short for core calcination.', 'Screen out unslaked core stones after slaking; use smaller, more uniform limestone chunks and maintain >900°C longer.', ['src-usgs-mcs-clays-lime'])]
      ),
      makeStep('CA000001-s2', 'Slake quicklime slowly into excess water (never pour small water onto large quicklime)',
        'Add cooled quicklime gradually into a large heat-resistant vessel of clean water while stirring from arm’s length; allow violent exothermic boiling/steaming (CaO + H2O → Ca(OH)2) to subside, then sieve and mature under a thin water seal.',
        ['src-usgs-mcs-clays-lime'],
        {
          auditory: aiClaim('Vigorous hissing, crackling, and bubbling confirms active exothermic hydration of reactive CaO.', ['src-usgs-mcs-clays-lime'], 'high'),
          visual: aiClaim('Solid white lumps swell, fracture into fine powder, and form a smooth creamy white suspension.', ['src-usgs-mcs-clays-lime'], 'high'),
        },
        [makeFailure('CA000001-f2', 'High', 'Violent steam eruption and caustic splatter ("drowning" or "burning" the lime).', 'Too little water caused localized overheating above 100°C, or quicklime was dumped in all at once.', 'Always add quicklime incrementally into excess water with continuous stirring and full chemical splash PPE.', ['src-usgs-mcs-clays-lime'])]
      ),
    ],
    safety: [
      'CRITICAL HAZARD: Quicklime (CaO) and slaked lime (Ca(OH)2) are strongly alkaline (~pH 12.4) and cause severe chemical eye burns and skin ulceration. Wear sealed chemical splash goggles, alkali-resistant gloves, long sleeves, and dust mask; keep clean eyewash water immediately accessible.',
      'Slaking generates boiling steam (>100°C); perform outdoors in metal or refractory tubs, never in brittle glass or thin plastic containers.',
    ],
    successCriteria: ['Quicklime reacts vigorously in water to yield smooth, grit-free Ca(OH)2 putty that hardens gradually in air when blended with sharp sand.'],
    outputSpecification: 'Matured slaked lime putty stored airtight under water to prevent premature carbonation before mortar mixing.',
    dependencies: [
      { nodeId: 'FC000001', type: 'prerequisite', version: null },
      { nodeId: 'FB000001', type: 'prerequisite', version: null },
    ],
  }),

  // Simple Machines
  makeNode({
    id: 'MA000001',
    title: 'Mechanical Advantage with Levers, Pulleys & Windlass',
    epoch: 'Bronze Age',
    tags: ['Tools', 'Infrastructure', 'Energy'],
    sources: ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
    summary: 'Apply static torque equilibrium (levers/windlass) and multi-strand pulley rigging to multiply human force safely while accounting for friction losses and rope/beam load limits.',
    inputs: [
      makeResource('G-00006', '1-3', 'rigid hardwood beams', 'Straight, knot-free hardwood pry lever or tripod poles sized for expected bending moment.', ['src-usda-wood-handbook', 'src-openstax-simple-machines']),
      makeResource('G-00005', '10-30', 'meters load-tested cordage', 'Clean, unfrayed rope rated with generous safety factor above static tension.', ['src-openstax-simple-machines']),
    ],
    outputs: [makeResource('G-00039', '1', 'rigged mechanical-advantage system', 'Configured Class-1 lever or multi-fall pulley lifting assembly multiplying input force.', ['src-openstax-simple-machines'])],
    tools: ['G-00039'],
    steps: [
      makeStep('MA000001-s1', 'Calculate ideal mechanical advantage and position fulcrum or anchor',
        'For a lever, place a solid non-crushing fulcrum close to the load so input lever arm (l_i) greatly exceeds output arm (l_o) (IMA = l_i / l_o). For pulleys, count supporting rope segments attached to the moving load block to determine ideal mechanical advantage.',
        ['src-openstax-simple-machines'],
        {
          visual: aiClaim('Fulcrum sits squarely on firm ground without tipping; pulley anchor point sits directly above the load center of gravity.', ['src-openstax-simple-machines'], 'high'),
          kinesthetic: aiClaim('Input force drops in proportion to longer pull distance, minus sheave axle friction.', ['src-openstax-simple-machines'], 'high'),
        },
        [makeFailure('MA000001-f1', 'High', 'Fulcrum kicks out sideways or lever slips off load under tension.', 'Rounded unstable fulcrum or angled load contact generated a lateral thrust component.', 'Use a flat-bedded broad fulcrum block, keep force perpendicular to the lever, and crib/chock the load incrementally as it rises.', ['src-openstax-simple-machines'])]
      ),
      makeStep('MA000001-s2', 'Manage friction losses, capture progress, and crib loads incrementally',
        'Lubricate wooden axles or use smooth sheaves to minimize friction loss (actual MA < ideal MA), haul smoothly without shock-loading, and slide solid wooden cribbing blocks beneath lifted loads at every step.',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {
          auditory: aiClaim('Creaking wood fibers or sharp rope-fiber popping warns of approaching overload—stop immediately and lower onto cribbing.', ['src-usda-wood-handbook'], 'high'),
          olfactory: unknownClaim('No olfactory cue applies unless extreme dry-wood axle friction causes scorching.'),
        },
        [makeFailure('MA000001-f2', 'High', 'Rope parts or beam fractures under dynamic shock load.', 'Jerking a suspended mass multiplies peak tension well above static weight; knots also reduce rope breaking strength.', 'Apply smooth steady pull, inspect rope for abrasion, keep everyone clear of snap-back zones, and never stand under suspended loads.', ['src-openstax-simple-machines', 'src-usda-wood-handbook'])]
      ),
    ],
    safety: [
      'Never place hands, feet, or body beneath a load supported solely by levers or ropes; use solid progressive cribbing.',
      'Stand clear of the line of tension in case a rope or anchor snaps back.',
    ],
    successCriteria: ['Load lifts smoothly with measurably reduced input effort matching theoretical torque/pulley ratio minus expected friction (~10–25% per sheave).'],
    outputSpecification: 'Documented lever or pulley-rigging configuration with recorded lever-arm ratio or pulley fall count and verified cribbing support.',
    dependencies: [
      { nodeId: 'PC000001', type: 'prerequisite', version: null },
      { nodeId: 'PB000002', type: 'prerequisite', version: null },
    ],
  }),

  // Copper Smelting
  makeNode({
    id: 'MB000001',
    title: 'Crucible Reduction Smelting of Malachite Copper Ore',
    epoch: 'Bronze Age',
    tags: ['Metallurgy', 'Materials', 'Energy'],
    sources: ['src-copper-chalcolithic-tp', 'src-fao-charcoal-41', 'src-rye-pottery-smithsonian'],
    summary: 'Reduce crushed copper carbonate ore (malachite, Cu2CO3(OH)2) to metallic copper inside a preheated refractory crucible surrounded by burning charcoal and forced air draft above copper’s 1085°C melting point.',
    inputs: [
      makeResource('G-00018', '0.2-1', 'kg crushed malachite ore', 'High-grade malachite crushed to pea-sized (2–5 mm) granules.', ['src-copper-chalcolithic-tp']),
      makeResource('G-00014', '3-8', 'kg lump charcoal', 'Dry hardwood charcoal sized to ~2–4 cm chunks for strong CO reducing atmosphere.', ['src-copper-chalcolithic-tp', 'src-fao-charcoal-41']),
    ],
    outputs: [makeResource('G-00019', '0.08-0.4', 'kg metallic copper prills/ingot', 'Reduced metallic copper beads or coalesced button recovered after cooling and crushing slag.', ['src-copper-chalcolithic-tp'])],
    tools: ['G-00035', 'G-00036', 'G-00042'],
    steps: [
      makeStep('MB000001-s1', 'Preheat refractory crucible and charge ore-charcoal mixture',
        'Pre-warm the tempered ceramic crucible slowly near the hearth to prevent thermal shock, then load alternating layers of crushed malachite and fine charcoal powder covered with a thick glowing charcoal cap to maintain a CO-rich reducing zone.',
        ['src-copper-chalcolithic-tp', 'src-rye-pottery-smithsonian'],
        {
          visual: aiClaim('Crucible reaches uniform dull-red preheat glow before intense air blast is applied.', ['src-copper-chalcolithic-tp'], 'high'),
          auditory: aiClaim('Absence of sharp cracking confirms crucible survived thermal ramp intact.', ['src-rye-pottery-smithsonian'], 'high'),
        },
        [makeFailure('MB000001-f1', 'High', 'Crucible cracks from thermal shock and leaks molten metal into hearth ash.', 'Cold or damp crucible was plunged directly into an intense bellows blast.', 'Dry crucibles thoroughly, use heavily tempered open-textured refractory clay, and ramp heat gradually over 20–30 minutes.', ['src-copper-chalcolithic-tp', 'src-rye-pottery-smithsonian'])]
      ),
      makeStep('MB000001-s2', 'Apply forced air blast to exceed 1085°C and coalesce copper',
        'Direct steady air from bellows through a clay tuyere into the charcoal bed above/around the crucible to sustain >1100°C for 20–40 minutes; malachite decomposes to CuO, CO reduces CuO → Cu, and liquid copper coalesces into prills or a bottom button.',
        ['src-copper-chalcolithic-tp'],
        {
          visual: aiClaim('Charcoal core glows bright yellow-orange (~1100–1200°C) with characteristic pale green-blue copper flame tints flickering above the crucible.', ['src-copper-chalcolithic-tp'], 'high'),
          olfactory: unknownClaim('Carbon monoxide is odorless and lethal—never rely on smell to detect combustion gases.'),
        },
        [makeFailure('MB000001-f2', 'Medium', 'Copper remains trapped as tiny microscopic prills scattered in viscous black slag.', 'Temperature stayed slightly below 1085°C or gangue viscosity prevented droplets from pooling.', 'Maintain higher sustained blast temperature (>1150°C), crush cooled slag to mechanically recover copper prills, and remelt clean prills under charcoal cover.', ['src-copper-chalcolithic-tp'])]
      ),
    ],
    safety: [
      'CRITICAL HAZARD: Molten copper (>1085°C) explodes violently on contact with any moisture; preheat all tools and molds bone-dry, work outdoors over dry sand, and wear leather apron, heat gloves, and face shield.',
      'Carbon monoxide (CO) is an odorless toxic gas produced intentionally by charcoal reduction; smelt exclusively in open outdoor air.',
    ],
    successCriteria: ['Recovered metallic prills or ingot show malleable reddish copper luster when filed or hammered and separate cleanly from glassy/cinder slag.'],
    outputSpecification: 'Reduced metallic copper prills or consolidated ingot with documented ore mass, charcoal mass, and recovery yield.',
    dependencies: [
      { nodeId: 'FC000001', type: 'prerequisite', version: null },
      { nodeId: 'FB000001', type: 'prerequisite', version: null },
    ],
  }),

  // Bloomery Iron
  makeNode({
    id: 'MB000002',
    title: 'Bloomery Direct Iron Reduction & Hearth Forging',
    epoch: 'Iron Age',
    tags: ['Metallurgy', 'Materials', 'Tools', 'Energy'],
    sources: ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019', 'src-fao-charcoal-41'],
    summary: 'Reduce roasted iron oxide ore in the solid state inside a clay shaft bloomery furnace (~1200°C) using charcoal-generated CO gas, drain liquid fayalite slag, and hammer-consolidate the glowing sponge bloom into wrought iron.',
    inputs: [
      makeResource('G-00020', '10-25', 'kg roasted iron ore', 'Roasted, crushed hematite, magnetite, or bog iron ore (5–15 mm) with balanced silica content for fayalite slag.', ['src-stepanov-bloomery-2019', 'src-haubner-bloomery-2014']),
      makeResource('G-00014', '20-50', 'kg hardwood charcoal', 'Dry, uniform 2–5 cm hardwood charcoal maintaining a tall reducing shaft column.', ['src-haubner-bloomery-2014', 'src-fao-charcoal-41']),
    ],
    outputs: [makeResource('G-00021', '1.5-5', 'kg consolidated wrought iron', 'Dense, forge-welded low-carbon iron bar consolidated from the raw bloom.', ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'])],
    tools: ['G-00037', 'G-00036', 'G-00038', 'G-00042'],
    steps: [
      makeStep('MB000002-s1', 'Preheat clay shaft furnace and charge alternating charcoal and ore',
        'Dry and preheat the clay shaft furnace thoroughly, establish a full incandescent charcoal column under steady tuyere air blast, then add measured charges of charcoal and roasted iron ore (~1:1 to 1.5:1 charcoal:ore by weight) as the burden descends.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {
          visual: aiClaim('Internal combustion zone ahead of the tuyere reaches bright yellow-white (>1200°C) while CO flame burns pale blue-orange at the top shaft throat.', ['src-haubner-bloomery-2014'], 'high'),
          auditory: aiClaim('Steady rhythmic bellows roar without choking indicates unobstructed tuyere airflow.', ['src-haubner-bloomery-2014'], 'medium'),
        },
        [makeFailure('MB000002-f1', 'High', 'Viscous slag freezes over the tuyere nozzle, choking airflow and aborting the smelt.', 'Too little silica or temperature drop below ~1150–1200°C prevented fluid fayalite (Fe2SiO4) formation.', 'Maintain steady blast rate, clear slag gently from the tuyere with an iron rod, and tap molten slag periodically through the lower tap arch.', ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'])]
      ),
      makeStep('MB000002-s2', 'Tap liquid fayalite slag, extract bloom, and hammer-consolidate',
        'Open the lower tap hole to drain liquid black fayalite slag, burn down the final charge, open the furnace base to extract the glowing spongy iron bloom with tongs, and compact it immediately with controlled hammer blows on an anvil to expel trapped liquid slag and weld iron grains.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {
          visual: aiClaim('Liquid fayalite slag flows dark orange-red and solidifies black-glassy; raw bloom glows bright yellow-orange and sprays bright slag droplets under initial compression blows.', ['src-haubner-bloomery-2014'], 'high'),
          kinesthetic: aiClaim('Initially spongy bloom resists hammer rebound more firmly as slag drains and metal consolidates into solid iron.', ['src-haubner-bloomery-2014'], 'high'),
        },
        [makeFailure('MB000002-f2', 'High', 'Bloom crumbles into small iron gravel on the anvil instead of welding solid.', 'Bloom cooled below forge-welding temperature (~1100–1200°C) or initial blows were too violent before matrix compaction.', 'Use gentle initial compression blows (often with a wooden mallet or light hammer), reheat to welding yellow in a charcoal hearth, and fold/weld progressively.', ['src-haubner-bloomery-2014'])]
      ),
    ],
    safety: [
      'EXTREME THERMAL & SLAG-SPLASH HAZARD: Extracting and hammering a 1200°C bloom ejects incandescent liquid slag droplets several meters. Require full leather protective gear, face shield, closed leather boots, outdoor clearance, and dry ground.',
      'Operate strictly outdoors due to continuous carbon monoxide (CO) evolution from the shaft top.',
    ],
    successCriteria: ['Consolidated bloom forges into a cohesive malleable iron bar that responds to a magnet, sparks cleanly on grinding, and withstands bending without crumbling.'],
    outputSpecification: 'Forge-consolidated wrought iron billet with recorded ore assay/source, fuel ratio, slag weight, and bloom recovery mass.',
    dependencies: [
      { nodeId: 'MB000001', type: 'prerequisite', version: null },
      { nodeId: 'FC000001', type: 'prerequisite', version: null },
      { nodeId: 'MA000001', type: 'prerequisite', version: null },
      { nodeId: 'PC000001', type: 'improves', version: null },
    ],
  }),

  // Composting & Biochar
  makeNode({
    id: 'AA000001',
    title: 'Thermophilic Aerobic Composting & Biochar Soil Amendment',
    epoch: 'Neolithic',
    tags: ['Agriculture', 'Materials', 'Chemical'],
    sources: ['src-usda-compost-neh637', 'src-fao-charcoal-41'],
    summary: 'Manage aerobic microbial decomposition of organic residues using a 25–30:1 C:N ratio and 40–60% moisture to achieve pathogen-reducing thermophilic core temperatures (≥55°C), optionally co-composting crushed charcoal (biochar).',
    inputs: [
      makeResource('G-00023', '1', 'cubic meter balanced feedstocks', 'Carbon-rich dry leaves/straw/woodchips blended with nitrogen-rich food scraps/manure targeting ~25–30:1 C:N.', ['src-usda-compost-neh637']),
      makeResource('G-00014', '5-10', 'percent by volume crushed charcoal', 'Optional finely crushed wood charcoal (biochar) pre-moistened for nutrient-charging during active composting.', ['src-fao-charcoal-41']),
      makeResource('G-00022', 'as needed', 'to 40-60% moisture', 'Clean water added during pile assembly until damp like a wrung-out sponge.', ['src-usda-compost-neh637']),
    ],
    outputs: [makeResource('G-00024', '0.4-0.6', 'cubic meter stabilized compost', 'Dark, crumbly, earthy-smelling humic soil amendment.', ['src-usda-compost-neh637'])],
    tools: ['G-00040'],
    steps: [
      makeStep('AA000001-s1', 'Build ≥1 m³ pile with balanced C:N (25–30:1), moisture (40–60%), and porosity',
        'Blend coarse carbon bulking material and nitrogen-rich feedstocks into a pile at least 1 m × 1 m × 1 m (to retain metabolic heat), optionally mixing 5–10% crushed charcoal, and moisten evenly to 40–60% moisture.',
        ['src-usda-compost-neh637'],
        {
          tactile: aiClaim('Squeeze test: a tightly gripped handful feels damp and holds shape briefly with at most 1–2 drops of free water expressed.', ['src-usda-compost-neh637'], 'high'),
          visual: aiClaim('Mix contains visible coarse twigs/straw air channels rather than a dense matted paste.', ['src-usda-compost-neh637'], 'high'),
        },
        [makeFailure('AA000001-f1', 'Medium', 'Pile fails to heat above ambient temperature.', 'Pile volume is too small (<0.8 m³), moisture dropped below ~35%, or carbon-to-nitrogen ratio is far above 40:1.', 'Increase pile mass, add nitrogen-rich greens, and water evenly while turning.', ['src-usda-compost-neh637'])]
      ),
      makeStep('AA000001-s2', 'Monitor thermophilic phase (≥55°C) and turn for aeration until cured',
        'Measure core temperature daily with a long-stem thermometer; sustain 55–65°C for at least 3 consecutive days (or 15 days with 5 turns for windrows per USDA NRCS guidelines) to reduce pathogens and weed seeds, turning when core drops or exceeds ~65–70°C, then cure until ambient.',
        ['src-usda-compost-neh637'],
        {
          olfactory: aiClaim('Healthy aerobic compost smells earthy and faintly sweet; foul rotten-egg or sour odors indicate anaerobic oxygen starvation, while sharp ammonia indicates excess nitrogen.', ['src-usda-compost-neh637'], 'high'),
          visual: aiClaim('Warm water vapor rises when turning during peak thermophilic activity; finished cured compost is dark brown and crumbly with unrecognizable original feedstocks.', ['src-usda-compost-neh637'], 'high'),
        },
        [makeFailure('AA000001-f2', 'Medium', 'Foul anaerobic odor and slimy clumps develop inside pile.', 'Excess water (>65%) or fine compacted feedstocks displaced air pores, shifting microbes to anaerobic fermentation.', 'Turn pile immediately while incorporating coarse dry carbon bulking material (straw or woodchips) to restore airflow.', ['src-usda-compost-neh637'])]
      ),
    ],
    safety: [
      'Wash hands thoroughly after handling raw manures or turning active compost; wear a dust mask when turning very dry moldy piles to avoid inhaling Aspergillus spores.',
      'Do not apply immature hot compost directly around tender seedlings; allow curing until pile returns to ambient temperature.',
    ],
    successCriteria: ['Core reaches ≥55°C for ≥3 consecutive days, stays aerobic without putrid odor, and cures to ambient-temperature dark earthy humus.'],
    outputSpecification: 'Stabilized, pathogen-reduced aerobic compost (with optional biochar fraction) suitable for agricultural soil incorporation.',
    dependencies: [
      { nodeId: 'FC000001', type: 'prerequisite', version: null },
      { nodeId: 'FA000001', type: 'prerequisite', version: null },
    ],
  }),

  // Zeer Pot Evaporative Cooler
  makeNode({
    id: 'AB000001',
    title: 'Pot-in-Pot Evaporative Cooling Food Storage (Zeer Pot)',
    epoch: 'Industrial',
    tags: ['Agriculture', 'Energy', 'Materials', 'Infrastructure'],
    sources: ['src-mit-dlab-evap', 'src-rye-pottery-smithsonian'],
    summary: 'Assemble a zero-electricity evaporative cooling food store using two nested unglazed porous clay pots separated by wet sand, leveraging latent heat of water vaporization to lower inner chamber temperature and extend produce shelf life in hot, dry climates.',
    inputs: [
      makeResource('G-00011', '2', 'nested unglazed terracotta pots', 'Two porous, unglazed low-fired earthenware pots with a ~3–6 cm radial gap between outer and inner walls.', ['src-mit-dlab-evap']),
      makeResource('G-00008', '5-15', 'kg clean coarse sand', 'Clean washed sand filling the annular gap and base cushion between the two pots.', ['src-mit-dlab-evap']),
      makeResource('G-00022', '1-3', 'liters water daily', 'Clean water poured into the sand gap to maintain saturation without flooding inside the inner pot.', ['src-mit-dlab-evap']),
    ],
    outputs: [makeResource('G-00011', '1', 'active evaporative clay cooler', 'Passive off-grid food cooler capable of reducing interior temperature significantly below hot, low-humidity ambient air.', ['src-mit-dlab-evap'])],
    tools: [],
    steps: [
      makeStep('AB000001-s1', 'Verify clay porosity, nest pots with sand gap, and seal inner drain hole',
        'Verify that the outer pot is unglazed and moderately porous (water seeps slowly to darken the exterior when filled), plug any bottom drain holes so water cannot seep into the food space, place a 3–5 cm wet sand bed in the outer pot, center the inner pot, and pack clean sand evenly around the gap.',
        ['src-mit-dlab-evap'],
        {
          visual: aiClaim('Outer pot wall visibly darkens with moisture within minutes of saturating the sand gap without free water pooling inside the food chamber.', ['src-mit-dlab-evap'], 'high'),
          tactile: aiClaim('Outer terracotta surface feels noticeably cooler than ambient air when placed in a breeze.', ['src-mit-dlab-evap'], 'high'),
        },
        [makeFailure('AB000001-f1', 'High', 'Inner chamber shows little or no temperature drop.', 'Outer pot was glazed/vitrified (blocking evaporation), placed in direct sunlight, or ambient relative humidity exceeds ~60–70% (limiting evaporative gradient).', 'Use unglazed porous low-fired earthenware, relocate to a shaded well-ventilated spot, and recognize that evaporative cooling physics is inherently limited in humid climates.', ['src-mit-dlab-evap'])]
      ),
      makeStep('AB000001-s2', 'Place in shade with airflow, wet sand regularly, and sanitize inner pot',
        'Position the cooler off the ground in a shaded, breezy location, cover the top with a damp breathable cloth, top up the sand with clean water once or twice daily, and clean the inner pot regularly to prevent mold on stored produce.',
        ['src-mit-dlab-evap'],
        {
          olfactory: aiClaim('Inner food chamber smells clean and earthy; musty odors indicate mold growth requiring washing and drying.', ['src-mit-dlab-evap'], 'medium'),
          auditory: unknownClaim('No auditory indicator applies to passive evaporative cooling operation.'),
        },
        [makeFailure('AB000001-f2', 'Medium', 'Stored vegetables develop surface mold faster than expected.', 'High internal humidity (~85–95% RH) encourages fungal growth on bruised produce or wet inner surfaces (unsuitable for dry onions/garlic).', 'Store only clean, unbruised produce suited to cool-humid storage (e.g., leafy greens, tomatoes, okra) and sanitize the inner pot between batches.', ['src-mit-dlab-evap'])]
      ),
    ],
    safety: [
      'Evaporative coolers do NOT achieve mechanical refrigeration temperatures (<4°C); never use a zeer pot to store raw meat, dairy, or temperature-sensitive vaccines requiring strict cold-chain control.',
      'Use clean water in the sand layer and wash the interior regularly to prevent bacterial or fungal food contamination.',
    ],
    successCriteria: ['In hot, dry shaded airflow (<40% RH), interior temperature stabilizes meaningfully below ambient (typically 5–15°C cooler depending on wet-bulb depression) while keeping produce crisp longer than uncooled controls.'],
    outputSpecification: 'Operational shaded pot-in-pot evaporative cooler with documented ambient temperature, relative humidity, and internal temperature logs.',
    dependencies: [
      { nodeId: 'FB000001', type: 'prerequisite', version: null },
      { nodeId: 'PD000001', type: 'prerequisite', version: null },
    ],
  }),

  // Biosand Water Filter
  makeNode({
    id: 'CB000001',
    title: 'Household Biosand Water Filtration (Intermittent Slow Sand)',
    epoch: 'Industrial',
    tags: ['Chemical', 'Infrastructure', 'Survival'],
    sources: ['src-cawst-bsf', 'src-who-hwts-2011'],
    summary: 'Construct and operate an intermittent household biosand water filter using graded washed sand and gravel media, a perforated diffuser plate, and a controlled 5 cm standing water layer to establish a pathogen-reducing biological layer (schmutzdecke).',
    inputs: [
      makeResource('G-00025', '60-80', 'kg sieved washed sand & gravel', 'Clean non-calcareous filter sand (~0.15–0.20 mm effective size), separating gravel (6 mm), and underdrain gravel (12 mm).', ['src-cawst-bsf']),
      makeResource('G-00017', '1', 'watertight filter housing', 'Concrete, mortar-lined, or food-grade plastic container with elevated outlet spout establishing ~5 cm standing water above the sand bed.', ['src-cawst-bsf']),
      makeResource('G-00022', '12-20', 'liters raw source water per batch', 'Surface or well water preferably <50 NTU turbidity (pre-settled if muddy).', ['src-cawst-bsf', 'src-who-hwts-2011']),
    ],
    outputs: [makeResource('G-00027', '12-20', 'liters filtered water per batch', 'Clarified, pathogen-reduced water suitable for safe storage or secondary disinfection (e.g., SODIS/chlorination).', ['src-cawst-bsf', 'src-who-hwts-2011'])],
    tools: ['G-00041'],
    steps: [
      makeStep('CB000001-s1', 'Sieve, wash, and layer graded underdrain gravel and filtration sand',
        'Sieve quarry/river rock and sand to exact size fractions, wash thoroughly until rinse water runs clear of silt (while keeping fine sand grains needed for filtration), and load underdrain gravel, separating gravel, and ~54 cm filtration sand into water-filled housing to avoid air pockets.',
        ['src-cawst-bsf'],
        {
          visual: aiClaim('Top sand surface is level and sits 5 cm (acceptable range 4–6 cm) below the standing water level fixed by the outlet spout height.', ['src-cawst-bsf'], 'high'),
          tactile: aiClaim('Sand grains feel fine and gritty rather than sticky clay-silt.', ['src-cawst-bsf'], 'high'),
        },
        [makeFailure('CB000001-f1', 'High', 'Outlet flow rate is far too fast (>0.4 L/min) or stalls completely.', 'Sand was too coarse (poor pathogen removal) or contained excessive unwashed silt/clay that clogged pores.', 'Re-sieve sand to CAWST grain-size specification and re-wash until initial filtered turbidity clears.', ['src-cawst-bsf'])]
      ),
      makeStep('CB000001-s2', 'Install diffuser plate, mature biolayer (schmutzdecke), and maintain pause periods',
        'Always pour raw water through the perforated diffuser plate so the sand surface is never disturbed; charge daily and allow 1–48 hour pause periods so the living biolayer matures over ~2–4 weeks; perform gentle "swirl-and-dump" top-sand cleaning only when flow slows significantly.',
        ['src-cawst-bsf', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Filtered effluent emerges visibly clear (<5–10 NTU) in a steady trickle rather than cloudy stream; standing water stays cleanly ~5 cm above sand during pause.', ['src-cawst-bsf'], 'high'),
          olfactory: aiClaim('Effluent is free of stagnant sulfur odor (excess standing water depth >6 cm starves the biolayer of oxygen).', ['src-cawst-bsf'], 'medium'),
        },
        [makeFailure('CB000001-f2', 'High', 'Pathogen removal drops sharply because the biolayer died or was scoured away.', 'Standing water exceeded ~6 cm (oxygen starvation), filter dried out for days, chlorinated water was poured in, or water was poured without the diffuser plate.', 'Maintain 4–6 cm standing water, feed daily with unchlorinated raw water, always use the diffuser, and apply secondary disinfection (such as SODIS or boiling) during the 2–4 week ripening period.', ['src-cawst-bsf', 'src-who-hwts-2011'])]
      ),
    ],
    safety: [
      'A biosand filter does NOT remove dissolved chemical contaminants (such as arsenic, fluoride, heavy metals, or salinity) and does not achieve 100% virus inactivation alone; pair with disinfection (SODIS, boiling, or chlorination) and clean covered safe-storage containers per WHO guidelines.',
      'Do not add chlorine inside the filter itself as it kills the beneficial schmutzdecke microorganisms.',
    ],
    successCriteria: ['Standing water rests at 4–6 cm above level sand, flow rate falls near CAWST design target (~0.4 L/min max), and filtered water is visibly clarified (<5–30 NTU).'],
    outputSpecification: 'Ripened household biosand filter producing clarified water ready for secondary disinfection and safe covered storage.',
    dependencies: [
      { nodeId: 'PD000001', type: 'prerequisite', version: null },
      { nodeId: 'CA000001', type: 'prerequisite', version: null },
    ],
  }),

  // SODIS Solar Water Disinfection
  makeNode({
    id: 'EA000001',
    title: 'Solar Water Disinfection (SODIS)',
    epoch: 'Information',
    tags: ['Energy', 'Chemical', 'Survival'],
    sources: ['src-eawag-sodis', 'src-who-hwts-2011'],
    summary: 'Inactivate waterborne bacteria, viruses, and protozoa in clarified (<30 NTU) water using synergistic solar UV-A radiation and thermal heating inside transparent PET bottles for 6 hours in direct sun or 48 hours under partial cloud cover.',
    inputs: [
      makeResource('G-00027', '1-2', 'liters clarified water (<30 NTU)', 'Pre-filtered or settled water passing the <30 NTU turbidity check.', ['src-eawag-sodis', 'src-who-hwts-2011']),
      makeResource('G-00026', '1', 'clean clear PET bottle (1–2 L)', 'Unscratched, label-removed transparent polyethylene terephthalate (PET) bottle ≤10 cm diameter.', ['src-eawag-sodis']),
    ],
    outputs: [makeResource('G-00028', '1-2', 'liters solar-disinfected water', 'Microbiologically treated drinking water stored directly in the sealed treatment bottle to avoid recontamination.', ['src-eawag-sodis', 'src-who-hwts-2011'])],
    tools: [],
    steps: [
      makeStep('EA000001-s1', 'Verify turbidity (<30 NTU) and bottle optical clarity',
        'Wash a clear, unscratched 1–2 L PET bottle with labels removed, fill it with clarified water, stand it upright on large newspaper headline print, and look straight down through the bottle neck to verify headlines remain readable (<30 NTU). Shake half-full briefly to oxygenate, then fill completely and cap tightly.',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Newspaper headline text is clearly readable looking vertically through the full water column; bottle plastic is clear rather than hazy or deeply scratched.', ['src-eawag-sodis'], 'high'),
          tactile: unknownClaim('Turbidity cannot be judged reliably by touch; always use the optical readability test or a turbidity tube.'),
        },
        [makeFailure('EA000001-f1', 'High', 'Pathogens survive treatment because UV-A failed to penetrate the water column.', 'Water turbidity exceeded 30 NTU, bottle volume was too thick (>2 L), or old scratched/tinted plastic blocked UV-A wavelengths.', 'Pre-filter turbid water (e.g., via biosand filter) until <30 NTU, use clear 1–2 L PET bottles, and replace hazy/scratched bottles every ~6 months.', ['src-eawag-sodis'])]
      ),
      makeStep('EA000001-s2', 'Expose horizontally in full sunlight for 6 hours (or 2 full days if partly cloudy)',
        'Lay capped bottles horizontally on a sun-exposed corrugated metal roof or dark reflective surface for at least 6 continuous hours under bright sky (≥500 W/m²), or 2 consecutive days under ~50% cloud cover; allow to cool and drink directly from the clean bottle.',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Bottles rest fully unshaded horizontally; small dissolved-air microbubbles often form along warm interior walls.', ['src-eawag-sodis'], 'medium'),
          tactile: aiClaim('Exposed bottles feel distinctly warm (reaching 40–50°C+ on dark metal surfaces accelerates UV-A thermal synergy).', ['src-eawag-sodis'], 'medium'),
        },
        [makeFailure('EA000001-f2', 'High', 'Incomplete disinfection during heavy overcast or continuous rain.', 'Insufficient UV-A fluence reaches the bottle during dense overcast weather.', 'During continuous rain or heavy overcast, switch to boiling or approved chemical disinfection instead of SODIS.', ['src-eawag-sodis', 'src-who-hwts-2011'])]
      ),
    ],
    safety: [
      'SODIS does NOT remove chemical pollutants, heavy metals, pesticides, or salinity—only microbiological pathogens in already chemically safe, low-turbidity water.',
      'Do not use green/brown glass, PVC bottles, or heavily clouded containers that block UV-A transmission.',
    ],
    successCriteria: ['Water passes <30 NTU readability test before exposure and completes ≥6 hours bright sun (or 48 hours partial cloud) in undamaged clear PET bottles without recontamination.'],
    outputSpecification: 'Sealed bottle of solar-disinfected drinking water with logged exposure duration and sky condition.',
    dependencies: [{ nodeId: 'CB000001', type: 'prerequisite', version: null }],
  }),

  // Thermosiphon Passive Solar Water Heater
  makeNode({
    id: 'EA000002',
    title: 'Thermosiphon Passive Solar Water Heater',
    epoch: 'Industrial',
    tags: ['Energy', 'Infrastructure', 'Materials'],
    sources: ['src-doe-thermosiphon', 'src-usda-wood-handbook'],
    summary: 'Build a pump-free passive solar water heating system where solar-warmed water rises naturally by buoyancy from an equator-facing insulated flat-plate collector into an elevated insulated storage tank.',
    inputs: [
      makeResource('G-00029', '1', 'flat-plate solar collector (~1.5-2 m²)', 'Darkened conductive absorber tubing/plate in an insulated weatherproof box with UV-stable glazing.', ['src-doe-thermosiphon']),
      makeResource('G-00006', '1', 'structural collector & elevated tank stand', 'Braced timber or metal frame engineered to support full water-tank mass above the collector.', ['src-doe-thermosiphon', 'src-usda-wood-handbook']),
      makeResource('G-00019', '6-12', 'meters copper riser/header tubing', 'Thermally conductive corrosion-resistant absorber tubing bonded to dark absorber fins.', ['src-doe-thermosiphon']),
    ],
    outputs: [makeResource('G-00030', '80-150', 'liters/day solar-heated water', 'Passively heated domestic utility water delivered without electrical pumps.', ['src-doe-thermosiphon'])],
    tools: ['G-00039'],
    steps: [
      makeStep('EA000002-s1', 'Orient collector toward equator and mount insulated storage tank ABOVE collector top',
        'Mount the insulated collector facing true south (northern hemisphere) or true north (southern hemisphere) at a tilt angle near local latitude, and position the insulated storage tank bottom at least 30–60 cm ABOVE the top of the collector to enable passive buoyancy flow and prevent nighttime reverse thermosiphoning.',
        ['src-doe-thermosiphon'],
        {
          visual: aiClaim('All connecting pipes slope continuously upward from collector outlet to tank upper inlet with zero downward dips or air-lock humps.', ['src-doe-thermosiphon'], 'high'),
          tactile: aiClaim('Top hot riser pipe feels distinctly warmer than the lower cold return pipe within 30–60 minutes of bright sunlight.', ['src-doe-thermosiphon'], 'high'),
        },
        [makeFailure('EA000002-f1', 'High', 'Water fails to circulate (air lock) or tank loses all heat overnight (reverse thermosiphoning).', 'High spot in riser pipe trapped air bubbles, or tank was mounted level with/below the collector top allowing cooled night collector water to siphon warm tank water backward.', 'Eliminate pipe humps, install a manual/automatic air vent at the high point, and elevate the tank bottom ≥30 cm above the collector header.', ['src-doe-thermosiphon'])]
      ),
      makeStep('EA000002-s2', 'Insulate tank and lines, install pressure/temperature relief, and plan freeze protection',
        'Wrap storage tank and external piping in weatherproof thermal insulation, fit a proper pressure-and-temperature relief (T&P) valve to prevent steam over-pressurization during stagnation, and use drain-down or indirect glycol heat-exchanger loops in any climate that freezes.',
        ['src-doe-thermosiphon'],
        {
          visual: aiClaim('Zero dripping joints under operating pressure and intact weatherproofing over tank insulation.', ['src-doe-thermosiphon'], 'high'),
          auditory: aiClaim('Boiling/gurgling noises in collector lines indicate airlock or stagnation overheating—vent safely and shade collector before servicing.', ['src-doe-thermosiphon'], 'high'),
        },
        [makeFailure('EA000002-f2', 'High', 'Copper collector pipes burst in freezing weather or scald users on hot summer days.', 'Direct open-loop water froze inside exterior collector risers, or unmixed tank water exceeded 70–80°C.', 'Drain direct systems before frost (or use freeze-tolerant indirect glycol loop) and install an anti-scald thermostatic mixing valve at domestic outlets.', ['src-doe-thermosiphon'])]
      ),
    ],
    safety: [
      'CRITICAL STRUCTURAL & SCALD HAZARD: A 150 L filled water tank weighs >170 kg; verify structural support load capacity rigorously before roof or stand mounting.',
      'Always fit a pressure-and-temperature relief (T&P) valve and anti-scald mixing protection; stagnant solar collectors can exceed 100°C and generate scalding steam.',
    ],
    successCriteria: ['Passive buoyancy circulation establishes measurable tank temperature rise (>20–35°C above cold supply on sunny days) with zero nighttime reverse siphoning or leaks.'],
    outputSpecification: 'Operational passive thermosiphon solar hot-water system with documented collector area, tilt, tank elevation offset, and relief-valve safety equipment.',
    dependencies: [
      { nodeId: 'MA000001', type: 'prerequisite', version: null },
      { nodeId: 'MB000001', type: 'prerequisite', version: null },
      { nodeId: 'PC000001', type: 'prerequisite', version: null },
    ],
  }),
];

// Clean layered topological layout for Graph view
const POSITIONS = {
  // Column 0: Foundational raw-material & fuel characterization
  PA000001: { x: 28, y: 32 },
  PB000001: { x: 28, y: 164 },
  PD000001: { x: 28, y: 296 },
  FA000001: { x: 28, y: 428 },
  // Column 1: Primary crafting & forming
  PA000002: { x: 300, y: 32 },
  PB000002: { x: 300, y: 164 },
  PD000002: { x: 300, y: 296 },
  // Column 2: Structural joinery & controlled ignition
  PC000001: { x: 572, y: 64 },
  FA000002: { x: 572, y: 360 },
  // Column 3: Mechanics, ceramic firing & charcoal pyrolysis
  MA000001: { x: 844, y: 64 },
  FB000001: { x: 844, y: 240 },
  FC000001: { x: 844, y: 420 },
  // Column 4: Appropriate tech, lime, copper, composting
  AB000001: { x: 1116, y: 64 },
  CA000001: { x: 1116, y: 204 },
  MB000001: { x: 1116, y: 344 },
  AA000001: { x: 1116, y: 484 },
  // Column 5: Water filtration, iron bloomery, solar thermal
  CB000001: { x: 1388, y: 140 },
  MB000002: { x: 1388, y: 300 },
  EA000002: { x: 1388, y: 460 },
  // Column 6: Solar water disinfection
  EA000001: { x: 1660, y: 140 },
};

const vault = {
  schemaVersion: SCHEMA_VERSION,
  workspaceId: detUuid('workspace:reputable-knowledge-base'),
  revision: 1,
  updatedAt: GENERATED_AT,
  nodes: NODES,
  glossary: GLOSSARY,
  sources: SOURCES,
  reviews: [],
  positions: POSITIONS,
  taxonomyProposals: [
    {
      id: 'tax-ceramics-tag',
      revisionId: detUuid('tax:ceramics:v1'),
      version: 1,
      kind: 'tag',
      value: 'Ceramics & Earthenware',
      rationale: 'Distinguishes pottery, refractory crucibles, and evaporative clay technologies from general Materials.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
    {
      id: 'tax-wash-tag',
      revisionId: detUuid('tax:wash:v1'),
      version: 1,
      kind: 'tag',
      value: 'Water & Sanitation',
      rationale: 'Groups household water filtration (biosand) and solar disinfection (SODIS) for NGO and field-deployment discovery.',
      proposer: CONTRIBUTOR,
      state: 'proposed',
      reviewedBy: '',
      reviewNote: '',
      createdAt: GENERATED_AT,
    },
  ],
};

const diagnostics = validateVault(vault);
const errors = diagnostics.filter(d => d.severity === 'error');
const warnings = diagnostics.filter(d => d.severity === 'warning');

if (errors.length) {
  console.error('Knowledge base validation FAILED with errors:');
  for (const err of errors) console.error(`  - ${err.path}: ${err.message}`);
  process.exit(1);
}

const serialized = serializeBackup(vault);
const publicDataDir = new URL('../public/data/', import.meta.url);
const localDataDir = new URL('../data/', import.meta.url);
await mkdir(publicDataDir, { recursive: true });
await mkdir(localDataDir, { recursive: true });
await writeFile(new URL('knowledge-base.json', publicDataDir), serialized, 'utf8');
await writeFile(new URL('human-vault-knowledge-base.json', localDataDir), serialized, 'utf8');

console.log(`Generated validated Human Vault knowledge base:`);
console.log(`  Nodes: ${vault.nodes.length} across branches ${[...new Set(vault.nodes.map(n => n.id[0]))].join(', ')}`);
console.log(`  Glossary terms: ${vault.glossary.length}`);
console.log(`  Primary sources: ${vault.sources.length}`);
console.log(`  Taxonomy proposals: ${vault.taxonomyProposals.length}`);
console.log(`  Validation errors: ${errors.length} | Honest review/unknown warnings: ${warnings.length}`);
console.log(`  Output size: ${(Buffer.byteLength(serialized, 'utf8') / 1024).toFixed(1)} KiB`);
