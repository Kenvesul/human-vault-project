import { aiClaim, atomicStep, makeFailure, makeNode, makeResource, makeStep, plainUnknownClaim, revisedUnknownClaim, unknownClaim } from './helpers.mjs';

export const AG_COMPUTING_NODES = [
  // Agriculture & Resilient Food/Water (6 nodes)
  makeNode({
    id: 'AC000001',
    title: 'Gravity-Fed Drip Irrigation & Root-Zone Soil Moisture Management',
    epoch: 'Industrial',
    tags: ['Agriculture', 'Infrastructure'],
    sources: ['src-fao-56-irrigation'],
    summary: 'Deliver water slowly and directly to crop root zones from a slightly elevated tank through a 120-mesh inline filter, low-pressure header manifold, and calibrated emitters to minimize evaporation losses and prevent waterlogging or salt buildup per FAO 56 and USDA NEH 623.',
    inputs: [
      makeResource('G-00096', '1', 'gravity drip manifold, 120-mesh filter & lateral lines', 'Elevated supply header (~1–2 m above field) with shutoff valve, screen filter, and flush end-caps.', ['src-fao-56-irrigation']),
      makeResource('G-00022', '20-200', 'liters irrigation water per cycle', 'Clean or filtered water free of heavy algal bloom or silt load.', ['src-fao-56-irrigation']),
    ],
    outputs: [makeResource('G-00153', '1', 'commissioned microirrigation zone', 'Uniform root-zone wetting line reducing evaporative water waste compared to overhead or furrow watering.', ['src-fao-56-irrigation'])],
    tools: [],
    steps: [
      atomicStep('AC000001-s1', 'Raise the supply barrel',
        'Mount the supply barrel 1–2 meters above bed level for gentle gravity pressure (~0.1–0.2 bar).',
        ['src-fao-56-irrigation'],
        {},
        []
      ),
      atomicStep('AC000001-s1b', 'Fit a screen filter at the outlet',
        'Fit a screen filter (~120–150 mesh) immediately at the tank outlet ahead of all manifolds.',
        ['src-fao-56-irrigation'],
        {},
        [makeFailure('AC000001-f1', 'High', 'Emitters clog rapidly with biofilm, mineral scale, or fine silt.', 'Missing inline 120-mesh screen filter or sunlight entering clear tubing promoting algae growth.', 'Use opaque black tubing, clean the 120-mesh filter screen regularly, and open lateral flush ends periodically to purge sediment.', ['src-fao-56-irrigation'])]
      ),
      atomicStep('AC000001-s1c', 'Fit flushable end-caps',
        'Install flushable end-caps at the tail of every lateral drip line.',
        ['src-fao-56-irrigation'],
        {
          visual: aiClaim('Emitters discharge steady uniform droplets along the entire bed length from near the header to the far tail end.', ['src-fao-56-irrigation']),
          tactile: aiClaim('Soil probed 10–15 cm deep at the plant root zone feels moist and cohesive without standing surface puddles.', ['src-fao-56-irrigation']),
        },
        []
      ),
      atomicStep('AC000001-s2', 'Space the emitters',
        'Space the emitters to overlap wetting bulbs cleanly along the row (closer in sandy soils, wider in loams and clays).',
        ['src-fao-56-irrigation'],
        {},
        []
      ),
      atomicStep('AC000001-s2b', 'Water by soil moisture and growth stage',
        'Irrigate based on root-zone moisture depletion and crop growth stage rather than fixed over-watering.',
        ['src-fao-56-irrigation'],
        {
          auditory: unknownClaim('No reliable auditory cue applies to low-pressure gravity drip operation.'),
        },
        [makeFailure('AC000001-f2', 'Medium', 'Salts concentrate at root-zone perimeter or roots rot from constant saturation.', 'Continuous shallow trickling without dry-down intervals or leaching fraction.', 'Pulse irrigation cycles so air re-enters soil pores between waterings and periodically flush deep below the root zone in saline soils.', ['src-fao-56-irrigation'])]
      ),
      atomicStep('AC000001-s2c', 'Leach salts occasionally',
        'Apply occasional deep leaching pulses if dissolved salts accumulate at wetting-front edges.',
        ['src-fao-56-irrigation'],
        {
          visual: aiClaim('White mineral salt crusting does not build up around crop stems; foliage remains turgid without midday wilt or yellow over-watering chlorosis.', ['src-fao-56-irrigation']),
        },
        []
      ),
    ],
    safety: [
      'Install backflow/air-gap separation if connecting any irrigation manifold to a potable water supply so soil chemicals or bacteria cannot siphon backward.',
      'Do not irrigate raw edible leafy crops with untreated wastewater.',
    ],
    successCriteria: ['Catch-can measurements across the first and last emitters show ≥85% emission uniformity and soil moisture stays within root-zone target without runoff.'],
    outputSpecification: 'Filtered, flushable gravity drip system with documented emitter flow rate, spacing, and irrigation schedule.',
    dependencies: [],
  }),

  makeNode({
    id: 'AC000002',
    title: 'Rooftop Rainwater Harvesting, First-Flush Diversion & Cistern Storage',
    epoch: 'Industrial',
    tags: ['Agriculture', 'Infrastructure', 'Survival'],
    sources: ['src-twdb-rainwater'],
    summary: 'Capture, screen, and store roof rainwater runoff (V = Area × Rainfall × Runoff Coefficient) using leaf screens, a 0.5–1.0 L/m² first-flush diverter pipe, insect-proof overflow screening, and an opaque UV-shielded cistern per the Texas Manual on Rainwater Harvesting.',
    inputs: [
      makeResource('G-00097', '1', 'non-toxic roof catchment, gutters, first-flush & opaque cistern', 'Clean metal/tile roof (never lead/asbestos/tar shingles for food use), gutter leaf screens, vertical diverter chamber, and dark food-grade cistern.', ['src-twdb-rainwater']),
    ],
    outputs: [makeResource('G-00022', '100-5000', 'liters harvested rainwater (non-potable until treated)', 'Screened, first-flush-diverted stored rainwater ready for irrigation or downstream filtration/disinfection.', ['src-twdb-rainwater'])],
    tools: [],
    steps: [
      atomicStep('AC000002-s1', 'Screen the gutters',
        'Install angled stainless or polymer gutter leaf screens (≤1 mm mesh) before downspouts.',
        ['src-twdb-rainwater'],
        {
          auditory: aiClaim('Steady clean cascade inside inlet screen without gutter overflow spills during moderate rain.', ['src-twdb-rainwater']),
        },
        []
      ),
      atomicStep('AC000002-s1b', 'Divert the first flush',
        'Route the flow past a vertical capped first-flush standpipe sized at roughly 0.5–1 liter per square meter of roof area (with a tiny slow-drain weep hole) so dust, bird droppings, and pollen from the opening minutes of rain bypass the main tank.',
        ['src-twdb-rainwater'],
        {
          visual: aiClaim('First-flush standpipe fills with dark initial roof wash while clear later runoff overflows smoothly into the cistern inlet.', ['src-twdb-rainwater']),
        },
        [makeFailure('AC000002-f1', 'Medium', 'Stored tank develops thick bottom sludge and foul septic odor.', 'Missing first-flush diverter or leaf screen admitted decaying leaves and bird droppings directly into the tank.', 'Retrofit both a sloped self-cleaning leaf screen and a cleanable first-flush standpipe, and fit a calming inlet elbow so incoming water does not stir settled tank sediment.', ['src-twdb-rainwater'])]
      ),
      atomicStep('AC000002-s2', 'Keep the cistern dark',
        'Keep the cistern strictly opaque (black, buried, or shaded) to starve algae of light.',
        ['src-twdb-rainwater'],
        {
          visual: aiClaim('Tank interior stays dark and water remains clear without green algae bloom or mosquito larvae.', ['src-twdb-rainwater']),
        },
        []
      ),
      atomicStep('AC000002-s2b', 'Screen every vent and overflow',
        'Place corrosion-resistant <1 mm insect mesh across every vent and overflow pipe.',
        ['src-twdb-rainwater'],
        {
          olfactory: aiClaim('Clean stored rainwater smells neutral; musty or sulfur smell indicates organic intrusion requiring tank drain and scrub.', ['src-twdb-rainwater']),
        },
        []
      ),
      atomicStep('AC000002-s2c', 'Support the tank evenly',
        'Maintain stable, level structural pads beneath full water loads (1,000 L = 1 metric ton).',
        ['src-twdb-rainwater'],
        {},
        [makeFailure('AC000002-f2', 'High', 'Tank foundation settles unevenly and cracks cistern wall, or cistern breeds mosquitoes.', 'Soft uncompacted soil sank under full water load (1 kg/L) or an unscreened overflow allowed insect entry.', 'Support cisterns on engineered compacted gravel/concrete pads and inspect overflow insect screens after every major storm.', ['src-twdb-rainwater'])]
      ),
    ],
    safety: [
      'CRITICAL POTABILITY WARNING: Raw harvested rainwater carries airborne dust, roof-wash contaminants, and bird/rodent pathogens. NEVER drink harvested rainwater without validated treatment (e.g., filtration + boiling, chlorination, or SODIS).',
      'Never collect water from lead-soldered flashing, asbestos cement, copper-treated wood shakes, or deteriorated bitumen roofs.',
    ],
    successCriteria: ['First-flush diverter captures initial wash, leaf and mosquito screens are intact, tank excludes 100% of sunlight, and cistern foundation sits level under full load.'],
    outputSpecification: 'Complete rainwater catchment, first-flush, and dark screened cistern installation with logged roof area and runoff yield.',
    dependencies: [],
  }),

  makeNode({
    id: 'AC000003',
    title: 'Open-Pollinated Seed Saving, Drying & Hermetic Viability Storage',
    epoch: 'Neolithic',
    tags: ['Agriculture', 'Survival'],
    sources: ['src-fao-seeds-in-emergencies'],
    summary: 'Harvest, clean and dry open-pollinated seed, then seal it in cool, dark, moisture-proof jars so that it can still germinate. The FAO handbook sets upper limits of 13% moisture for cereals, 10% for legumes and 8% for vegetable seed.',
    inputs: [
      makeResource('G-00154', '0.1-2', 'kg mature open-pollinated seed crop', 'Fully physiologically mature seeds from healthy disease-free parent plants grown with adequate pollination isolation.', ['src-fao-seeds-in-emergencies']),
    ],
    outputs: [makeResource('G-00098', '0.1-2', 'kg dry hermetically stored seed', 'Clean seed, dried to the storage limit for its type or below, packed with the result of a germination test.', ['src-fao-seeds-in-emergencies'])],
    tools: [],
    steps: [
      atomicStep('AC000003-s1', 'Choose open-pollinated parents',
        'Choose only true-to-type open-pollinated plants (never F1 hybrids if faithful traits are desired).',
        ['src-fao-seeds-in-emergencies'],
        {},
        [makeFailure('AC000003-f1', 'Medium', 'Off-type hybrid offspring or poor germination.', 'Inadequate isolation distance allowed cross-pollination between related varieties, or seeds were harvested immature.', 'Maintain species-specific isolation distances/cages and wait until pods rattle or fruits fully ripen before extraction.', ['src-fao-seeds-in-emergencies'])]
      ),
      atomicStep('AC000003-s1b', 'Harvest at full maturity',
        'Harvest the seeds once pods or fruits reach full physiological maturity.',
        ['src-fao-seeds-in-emergencies'],
        {
          tactile: aiClaim('Dry seed pods shatter crisply without bending rubbery.', ['src-fao-seeds-in-emergencies']),
        },
        []
      ),
      atomicStep('AC000003-s1c', 'Clean the seeds',
        'Dry-winnow chaff from dry-seeded crops (beans, brassicas, grains), or water-ferment wet pulp crops (tomatoes, cucumbers) for 2–3 days and rinse out the sound sunken seeds.',
        ['src-fao-seeds-in-emergencies'],
        {
          visual: aiClaim('Sound mature seeds sink cleanly in water during decanting while hollow/immature seeds float away with pulp.', ['src-fao-seeds-in-emergencies']),
        },
        []
      ),
      atomicStep('AC000003-s2', 'Dry in thin, shaded layers',
        'Spread the cleaned seeds in a thin shaded layer with gentle airflow (never exceed ~35–40°C artificial heat, which kills seed embryos).',
        ['src-fao-seeds-in-emergencies'],
        {
          olfactory: aiClaim('Clean dry seeds smell faintly nutty/grassy; musty mold smell signals unsafe moisture requiring immediate re-drying.', ['src-fao-seeds-in-emergencies']),
        },
        []
      ),
      atomicStep('AC000003-s2b', 'Finish drying over a desiccant',
        'Finish drying over regenerated silica gel or toasted dry wood ash inside a sealed jar until large seeds snap cleanly instead of denting. The FAO handbook sets upper limits for storage: 13% moisture for cereals, 10% for legumes and 8% for vegetable seed.',
        ['src-fao-seeds-in-emergencies'],
        {
          auditory: aiClaim('Properly dried beans or squash seeds snap crisply under pressure or hammer tap rather than squashing flat.', ['src-fao-seeds-in-emergencies']),
        },
        [makeFailure('AC000003-f2', 'High', 'Entire seed jar loses viability or molds within months.', 'Seeds were sealed while too moist or stored in a hot sunlit room (rule of thumb: every 5°C rise or 1% moisture rise halves the storage life).', 'Seal the jar only after checking that the seed is at or below the storage limit for its type (13% cereals, 10% legumes, 8% vegetable seed), add dry desiccant if needed, and keep jars cool and dark.', ['src-fao-seeds-in-emergencies'])]
      ),
      atomicStep('AC000003-s2c', 'Seal and store cool and dark',
        'Store the seeds airtight in cool, dark conditions.',
        ['src-fao-seeds-in-emergencies'],
        {},
        []
      ),
      atomicStep('AC000003-s2d', 'Test the germination',
        'Run a damp-towel 100-seed germination test.',
        ['src-fao-seeds-in-emergencies'],
        {},
        []
      ),
    ],
    safety: [
      'Never consume seeds treated with agricultural fungicides or store food alongside non-edible desiccants/toxic ornamental seeds; label every jar clearly with species, variety, harvest year, and germination %.',
    ],
    successCriteria: ['Dry seeds resist fingernail denting, remain mold-free in sealed storage, and achieve ≥80% germination in a 100-seed damp-paper-towel test.'],
    outputSpecification: 'Labeled, hermetically sealed low-moisture seed stock with recorded harvest date and baseline germination percentage.',
    dependencies: [],
  }),

  makeNode({
    id: 'AC000004',
    title: 'Passive Solar Greenhouse Envelope & Thermal Mass Buffering',
    epoch: 'Industrial',
    tags: ['Agriculture', 'Energy', 'Infrastructure'],
    sources: ['src-attra-solar-greenhouses', 'src-doe-thermosiphon'],
    summary: 'Design an off-grid passive solar greenhouse oriented toward the equator with insulated opaque north walls, tilted UV-transmitting south glazing, high-capacity dark water/masonry thermal mass to buffer night frost, and passive ridge/base venting to prevent summer overheating.',
    inputs: [
      makeResource('G-00099', '1', 'solar greenhouse glazing & water/masonry mass', 'UV-rated polycarbonate/glass on equator wall, insulated north roof/wall, dark water barrels (~80–150 L per m² glazing), and hinged low/high vents.', ['src-attra-solar-greenhouses']),
      makeResource('G-00006', '1', 'braced structural timber/metal frame', 'Engineered frame resisting local wind and snow loads.', ['src-usda-wood-handbook']),
    ],
    outputs: [makeResource('G-00155', '1', 'season-extending passive solar greenhouse', 'Thermally buffered growing enclosure maintaining frost-free nighttime microclimates passively.', ['src-attra-solar-greenhouses'])],
    tools: ['G-00085'],
    steps: [
      atomicStep('AC000004-s1', 'Face the glazing to the winter sun',
        'Align the long glazed axis east-west facing the equator (south in the northern hemisphere), tilted steeply (~local latitude + 15°) to maximize low winter sun capture while shedding snow.',
        ['src-attra-solar-greenhouses'],
        {
          visual: aiClaim('Low winter sunlight enters cleanly across the entire interior floor and falls directly onto the dark thermal mass wall.', ['src-attra-solar-greenhouses']),
        },
        []
      ),
      atomicStep('AC000004-s1b', 'Insulate the north wall and foundation',
        'Heavily insulate the north wall and the perimeter foundation skirt (≥30–60 cm frost-depth insulation) instead of glazing all four sides.',
        ['src-attra-solar-greenhouses'],
        {
          tactile: aiClaim('Interior air remains noticeably warmer than outdoor ambient on sunny winter afternoons without drafts at glazing seams.', ['src-attra-solar-greenhouses']),
        },
        [makeFailure('AC000004-f1', 'Medium', 'Greenhouse freezes every clear winter night despite sunny afternoons.', 'All-glass 360° design radiated heat out rapidly through uninsulated north/roof surfaces and lacked ground perimeter insulation.', 'Insulate opaque north wall and perimeter foundation thoroughly and cover glazing gaps tightly.', ['src-attra-solar-greenhouses'])]
      ),
      atomicStep('AC000004-s2', 'Line the north wall with water barrels',
        'Line the sunlit north wall with sealed dark-painted water barrels (high specific heat ~4.18 kJ/kg·K) receiving direct winter sun, to absorb daytime heat and radiate it slowly at night.',
        ['src-attra-solar-greenhouses'],
        {
          tactile: aiClaim('Dark water barrels feel distinctly warm at sunset and remain above freezing while releasing heat overnight.', ['src-attra-solar-greenhouses']),
        },
        []
      ),
      atomicStep('AC000004-s2b', 'Install low and high vents',
        'Install generous low intake and high ridge exhaust vents (totaling ≥15–20% of floor area) to exhaust excess summer heat passively.',
        ['src-attra-solar-greenhouses'],
        {
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
        },
        [makeFailure('AC000004-f2', 'High', 'Plants scorch (>40°C) on clear spring/summer afternoons.', 'Insufficient exhaust vent area or missing shade cloth caused trapped solar overheating.', 'Size ridge and low intake vents generously (or use wax-cylinder automatic vent openers) and add seasonal shade netting in summer.', ['src-attra-solar-greenhouses'])]
      ),
    ],
    safety: [
      'Secure tall stacked water drums firmly against tipping (each 200 L drum weighs >200 kg), and engineer roof rafters for worst-case local snow and wind uplift loads.',
    ],
    successCriteria: ['Maintains measurable positive night temperature buffer above outside freezing minima while venting below ~32°C on sunny spring days.'],
    outputSpecification: 'Passive solar greenhouse with documented glazing angle, north R-value insulation, water thermal-mass volume, and vent-to-floor ratio.',
    dependencies: [],
  }),

  makeNode({
    id: 'AD000001',
    title: 'Soil Texture Assessment, pH Liming & Legume Cover-Crop Nitrogen Fixation',
    epoch: 'Neolithic',
    tags: ['Agriculture', 'Materials', 'Chemical'],
    sources: ['src-ksu-texture-by-feel', 'src-ncsu-soil-acidity', 'src-sare-cover-crops', 'src-usgs-mcs-clays-lime'],
    summary: 'Classify field soil texture with the ribbon test, raise the pH of overly acidic soils to the target for the crop with ground agricultural limestone (6.0 for most field crops on the mineral soils of North Carolina), and establish Rhizobium-inoculated legume cover crops to fix atmospheric nitrogen (N2) biologically.',
    inputs: [
      makeResource('G-00125', '1-5', 'kg ground limestone & inoculated legume seed', 'Finely ground CaCO3/dolomite (as indicated by pH test) plus legume seed matched with live species-specific Rhizobium inoculant.', ['src-ncsu-soil-acidity', 'src-sare-cover-crops', 'src-usgs-mcs-clays-lime']),
      makeResource('G-00022', '0.2', 'liter water (for texture test)', 'Clean water to moisten soil bolus for ribbon testing.', ['src-ksu-texture-by-feel']),
    ],
    outputs: [makeResource('G-00126', '1', 'characterized, N-enriched topsoil plot', 'Classified loam/clay/sand topsoil with adjusted pH and active root-nodule nitrogen fixation.', ['src-ksu-texture-by-feel', 'src-ncsu-soil-acidity', 'src-sare-cover-crops'])],
    tools: ['G-00120'],
    steps: [
      atomicStep('AD000001-s1', 'Moisten a soil sample',
        'Moisten a golf-ball-sized stone-free soil sample to putty consistency.',
        ['src-ksu-texture-by-feel'],
        {},
        []
      ),
      atomicStep('AD000001-s1b', 'Squeeze out a ribbon',
        'Squeeze out a flat ribbon between thumb and forefinger until it breaks under its own weight, and measure its length: no ribbon means loamy sand or silt, up to 2.5 cm a loam, 2.5–5 cm a clay loam, and 5 cm or longer a clay.',
        ['src-ksu-texture-by-feel'],
        {
          visual: aiClaim('Measured ribbon break length classifies soil cleanly on the texture-by-feel flow chart.', ['src-ksu-texture-by-feel']),
        },
        []
      ),
      atomicStep('AD000001-s1c', 'Rub wet soil in the palm',
        'Rub wet soil in the palm to gauge sand grittiness against silt smoothness.',
        ['src-ksu-texture-by-feel'],
        {
          tactile: aiClaim('Sand feels sharply gritty, silt feels floury-smooth, and clay forms cohesive shiny ribbons when sheared.', ['src-ksu-texture-by-feel']),
        },
        []
      ),
      atomicStep('AD000001-s1d', 'Test the pH before liming',
        'Test the soil-water suspension pH before applying agricultural lime.',
        ['src-ncsu-soil-acidity'],
        {},
        [makeFailure('AD000001-f1', 'Medium', 'Too much lime raises the pH so far that crops lack micronutrients such as manganese.', 'Lime was added without first testing the soil pH and the buffer capacity, which is lower in sandy soils than in clay or organic soils.', 'Test the soil pH first, and add ground limestone according to the soil type and the target pH.', ['src-ncsu-soil-acidity'])]
      ),
      atomicStep('AD000001-s2', 'Inoculate the seeds',
        'Coat legume seeds (clover, vetch, cowpea, field pea) with fresh species-specific Rhizobium bacterial inoculant immediately before planting, out of direct UV sunlight.',
        ['src-sare-cover-crops'],
        {
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('AD000001-s2b', 'Check the root nodules',
        'Confirm pink or red active nitrogen-fixing root nodules during growth.',
        ['src-sare-cover-crops'],
        {
          visual: aiClaim('Sliced legume root nodules show healthy pink-red leghemoglobin interior rather than pale white/green inactive nodules.', ['src-sare-cover-crops']),
        },
        []
      ),
      atomicStep('AD000001-s2c', 'Terminate near early flowering',
        'Crimp or incorporate the biomass around early flowering, before seeds set.',
        ['src-sare-cover-crops'],
        {},
        [makeFailure('AD000001-f2', 'Medium', 'Cover crop turns into an invasive weed or locks up soil nitrogen during breakdown.', 'Terminated too late after viable seed set, or allowed high-C:N mature woody straw to dominate.', 'Terminate legume cover crops at ~10–30% bloom while C:N remains low and succulent so soil microbes release nitrogen rapidly.', ['src-sare-cover-crops'])]
      ),
    ],
    safety: [
      'Wear a dust mask when spreading fine agricultural limestone powder outdoors, and wash hands after handling microbial inoculants.',
    ],
    successCriteria: ['Soil textural class and pH are recorded, inoculated legumes form pink interior root nodules, and cover crop is terminated prior to viable weed-seed drop.'],
    outputSpecification: 'Classified soil profile with pH reading, lime application rate (if needed), and active Rhizobium-nodulated cover crop cycle.',
    dependencies: [],
  }),

  makeNode({
    id: 'AD000002',
    title: 'Indirect Solar Food Dehydrator & Water Activity (a_w < 0.60) Preservation',
    epoch: 'Industrial',
    tags: ['Agriculture', 'Energy', 'Survival'],
    sources: ['src-fao-solar-drying', 'src-nchfp-safe-canning'],
    summary: 'Build and operate an indirect natural-convection solar food dryer that warms air in a blackened glazed collector before passing it upward through shaded slatted food trays, lowering produce water activity (a_w < 0.60) to prevent mold and bacterial spoilage while preserving nutrients per FAO guidelines.',
    inputs: [
      makeResource('G-00127', '1', 'indirect solar collector & multi-tray drying cabinet', 'Glazed dark solar air-heating ramp feeding rising warm airflow (~45–65°C) into an opaque shaded drying box with food-safe mesh trays.', ['src-fao-solar-drying']),
      makeResource('G-00094', '2-10', 'kg clean sliced fruits, herbs, or vegetables', 'Uniformly thin-sliced (3–6 mm) fresh produce optionally blanched or citric-dipped.', ['src-fao-solar-drying']),
    ],
    outputs: [makeResource('G-00128', '0.3-1.5', 'kg shelf-stable solar-dried food (a_w < 0.60)', 'Leathery-to-crisp dehydrated food sealed airtight in glass/barrier containers with zero condensation.', ['src-fao-solar-drying'])],
    tools: [],
    steps: [
      atomicStep('AD000002-s1', 'Slice evenly',
        'Slice clean produce to a uniform 3–6 mm thickness so moisture diffuses evenly.',
        ['src-fao-solar-drying'],
        {},
        []
      ),
      atomicStep('AD000002-s1b', 'Lay out single layers',
        'Arrange the slices in single non-overlapping layers on food-grade stainless or polypropylene mesh trays (never galvanized zinc or copper screens for acidic foods).',
        ['src-fao-solar-drying'],
        {},
        []
      ),
      atomicStep('AD000002-s1c', 'Circulate warm air out of the sun',
        'Circulate warm air (45–65°C) from the glazed collector up through the shaded cabinet with insect-screened vents.',
        ['src-fao-solar-drying'],
        {
          tactile: aiClaim('Exhaust air feels warm and dry while fruit slices shrink uniformly without baking a hard glazed outer shell ("case hardening").', ['src-fao-solar-drying']),
          visual: aiClaim('Slices retain bright natural color because indirect drying shields pigments and vitamins from direct solar UV.', ['src-fao-solar-drying']),
        },
        [makeFailure('AD000002-f1', 'High', 'Case hardening traps wet core inside crispy outer crust, causing hidden mold in storage.', 'Air temperature rose too rapidly (>70°C) on thick slices, sealing outer pores before interior water diffused out.', 'Slice thinly (≤5 mm), keep drying air temperature moderate (~50–60°C), and increase airflow across trays.', ['src-fao-solar-drying'])]
      ),
      atomicStep('AD000002-s2', 'Cool the pieces',
        'Cool the dried pieces completely to ambient temperature.',
        ['src-fao-solar-drying'],
        {},
        []
      ),
      atomicStep('AD000002-s2b', 'Condition in jars',
        'Pack the pieces ~2/3 full into clean airtight glass jars for 3–7 days ("conditioning"), shaking daily to equalize residual moisture.',
        ['src-fao-solar-drying'],
        {
          tactile: aiClaim('Dried vegetables feel brittle/crisp and dried fruits feel pliable-leathery with zero sticky wet core when torn in half.', ['src-fao-solar-drying']),
        },
        []
      ),
      atomicStep('AD000002-s2c', 'Return damp batches to the dryer',
        'If ANY fogging or condensation appears on the glass walls or pieces soften, return them immediately to the dryer.',
        ['src-fao-solar-drying'],
        {
          visual: aiClaim('Zero moisture condensation droplets form inside cooled sealed conditioning jars after 48–72 hours.', ['src-fao-solar-drying']),
        },
        [makeFailure('AD000002-f2', 'High', 'Mold colonies grow inside sealed storage jars weeks later.', 'Residual water activity stayed above ~0.65–0.70 due to skipped conditioning or overnight moisture reabsorption on open trays.', 'Always bring trays indoors or close intake vents at dusk, run multi-day jar conditioning checks, and re-dry if any condensation forms.', ['src-fao-solar-drying'])]
      ),
      atomicStep('AD000002-s2d', 'Store dark and airtight',
        'Put the conditioned pieces into final airtight dark storage.',
        ['src-fao-solar-drying'],
        {},
        []
      ),
    ],
    safety: [
      'CRITICAL TOXICITY & BOTULISM CAUTION: Never use galvanized zinc wire mesh, cadmium-plated racks, or treated scrap wood inside food dryers; discard any batch showing visible mold immediately.',
      'For low-acid high-protein foods (meat/fish), solar drying alone carries severe microbial spoilage risk unless combined with validated salting/curing and controlled temperatures.',
    ],
    successCriteria: ['Produces uniformly dehydrated slices passing multi-day jar conditioning with zero condensation (target a_w < 0.60) and zero insect intrusion.'],
    outputSpecification: 'Shaded indirect solar food dryer and conditioned low-moisture dried food stock with logged slice thickness and drying hours.',
    dependencies: [],
  }),

  // Computing, Radio, Instrumentation, Protocols & Cryptography — Branch S (7 nodes)
  makeNode({
    id: 'SA000001',
    title: 'Boolean Logic Gates, Binary Adders & Flip-Flops from Discrete Switches',
    epoch: 'Information',
    tags: ['Computing', 'Energy'],
    sources: ['src-mit-6004-notes', 'src-mit-6004-ocw', 'src-ti-floating-inputs', 'src-adafruit-debounce', 'src-sparkfun-capacitors'],
    summary: 'Build NAND gates from transistors, combine gates into a full adder, and make a one-bit memory that stores its input on a clock edge. Two-input NAND gates alone are enough to build any logic function.',
    inputs: [
      makeResource('G-00103', '1', 'kit discrete MOSFETs/BJTs, resistors & breadboard', 'Switching transistors, resistors that hold unused inputs at a fixed level, and decoupling capacitors for the supply.', ['src-mit-6004-notes', 'src-ti-floating-inputs', 'src-sparkfun-capacitors']),
      makeResource('G-00144', '5.0', 'V regulated DC logic supply', 'Steady DC supply, with decoupling capacitors that suppress noise and cover brief dips.', ['src-sparkfun-capacitors']),
    ],
    outputs: [makeResource('G-00104', '1', 'verified binary adder & 1-bit memory circuit', 'A full adder checked against its truth table, and a one-bit memory that holds its value between clock edges.', ['src-mit-6004-notes', 'src-mit-6004-ocw'])],
    tools: ['G-00067', 'G-00130'],
    steps: [
      atomicStep('SA000001-s1', 'Build the two transistor networks',
        'Build a two-input CMOS NAND gate from two networks of transistors: one connects the output to the supply, the other connects it to ground. For every input combination, exactly one network must conduct. If neither does, the output floats. If both do, they form a low-resistance path that wastes power and can damage the circuit.',
        ['src-mit-6004-notes', 'src-ti-floating-inputs', 'src-sparkfun-capacitors'],
        {},
        []
      ),
      atomicStep('SA000001-s1b', 'Tie unused inputs',
        'Hold every unused input at a valid level.',
        ['src-mit-6004-notes', 'src-ti-floating-inputs', 'src-sparkfun-capacitors'],
        {
          tactile: aiClaim('A part that gets hot may have an input floating between valid levels.', ['src-ti-floating-inputs']),
        },
        [makeFailure('SA000001-f1', 'Medium', 'The output changes or oscillates although nobody changed the inputs.', 'An input was left floating. A CMOS input that is not held at a valid level can make the output oscillate and raise the supply current.', 'Hold every input, including unused ones, at a valid level, for example with a pull-up or pull-down resistor.', ['src-ti-floating-inputs'])]
      ),
      atomicStep('SA000001-s1c', 'Add decoupling capacitors',
        'Place decoupling capacitors across the supply.',
        ['src-mit-6004-notes', 'src-ti-floating-inputs', 'src-sparkfun-capacitors'],
        {},
        []
      ),
      atomicStep('SA000001-s1d', 'Check all four input combinations',
        'Check the output for all four input combinations.',
        ['src-mit-6004-notes', 'src-ti-floating-inputs', 'src-sparkfun-capacitors'],
        {
          visual: aiClaim('The output is low only when both inputs are high.', ['src-mit-6004-notes']),
        },
        []
      ),
      atomicStep('SA000001-s2', 'Make a half adder',
        'Make a half adder from an XOR gate, which gives the sum bit, and an AND gate, which gives the carry.',
        ['src-mit-6004-notes', 'src-mit-6004-ocw'],
        {},
        []
      ),
      atomicStep('SA000001-s2b', 'Combine two into a full adder',
        'Combine two half adders into a full adder, which adds three bits: two inputs and the carry from the position below.',
        ['src-mit-6004-notes', 'src-mit-6004-ocw'],
        {
          visual: aiClaim('All eight input combinations give the right sum and carry, and the stored bit stays the same when the input changes between clock edges.', ['src-mit-6004-notes', 'src-mit-6004-ocw']),
        },
        []
      ),
      atomicStep('SA000001-s2c', 'Build a latch',
        'Build a latch: its output feeds back to its own input, so it holds its value while its gate signal is low.',
        ['src-mit-6004-notes', 'src-mit-6004-ocw'],
        {},
        []
      ),
      atomicStep('SA000001-s2d', 'Chain two latches into a register',
        'Put two latches in a row to make a register, which stores its input on the rising clock edge. Keep the input stable for the setup time before the edge and the hold time after it.',
        ['src-mit-6004-notes', 'src-mit-6004-ocw'],
        {
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        [makeFailure('SA000001-f2', 'Medium', 'The memory changes several times when the clock button is pressed once.', 'The button bounced: a mechanical switch can make and break contact for a few milliseconds before it settles.', 'Debounce the button, so that one press gives one clock edge.', ['src-adafruit-debounce'])]
      ),
    ],
    safety: [
      'Check the wiring before the first power-up. If a mistake lets the path to the supply and the path to ground conduct at the same time, the circuit wastes power and is likely to be damaged.',
    ],
    successCriteria: ['The NAND gate passes its four input combinations, the full adder passes all eight, and the one-bit memory holds both 0 and 1 until the next clock edge.'],
    outputSpecification: 'A documented logic module with a NAND gate, a one-bit full adder and a one-bit clocked memory, with the truth tables that were measured.',
    dependencies: [],
  }),

  makeNode({
    id: 'SA000002',
    title: 'Emergency HF/VHF Radio & Resonant Half-Wave Dipole Tuning',
    epoch: 'Information',
    tags: ['Computing', 'Energy', 'Survival'],
    sources: ['src-arrl-dipole', 'src-ncvec-question-pools', 'src-rsgb-antenna-safety', 'src-nws-lightning-indoors', 'src-cfr-47-97-403'],
    summary: 'Build a half-wave wire dipole antenna for one band and trim it with a standing wave ratio (SWR) meter. The starting length in feet is 468 divided by the frequency in MHz, plus about six inches for trimming.',
    inputs: [
      {
        ...makeResource('G-00058', '1', '12 V DC battery supply', '', []),
        specification: revisedUnknownClaim('No source has been read yet on the battery capacity and cable size that a transceiver needs. Follow the manual of the transceiver.'),
      },
    ],
    outputs: [makeResource('G-00105', '1', 'tuned HF/VHF field radio station', 'A dipole trimmed to the wanted frequency, with an SWR of 1.5:1 or less at the centre of the band.', ['src-arrl-dipole'])],
    tools: ['G-00105', 'G-00106', 'G-00067'],
    steps: [
      atomicStep('SA000002-s1', 'Work out the length',
        'Work out the full length in feet as 468 divided by the frequency in MHz, and add about six inches for trimming.',
        ['src-arrl-dipole', 'src-rsgb-antenna-safety'],
        {},
        [makeFailure('SA000002-f1', 'High', 'The SWR is too high at the wanted frequency.', 'The dipole has the wrong length. If the SWR falls as you go lower in frequency, the dipole is too long. If it rises, the dipole is too short.', 'If it is too long, trim a couple of inches from each end and measure again. If it is too short, add wire to both ends.', ['src-arrl-dipole'])]
      ),
      atomicStep('SA000002-s1b', 'Cut two equal halves',
        'Cut the wire into two equal halves, join them at a centre insulator and fit an insulator at each end.',
        ['src-arrl-dipole', 'src-rsgb-antenna-safety'],
        {},
        []
      ),
      atomicStep('SA000002-s1c', 'Solder the coaxial cable',
        'Solder the centre conductor of the coaxial cable to one half and the braid to the other.',
        ['src-arrl-dipole', 'src-rsgb-antenna-safety'],
        {
          tactile: revisedUnknownClaim('The sources read for this step give no touch cue.'),
        },
        []
      ),
      atomicStep('SA000002-s1d', 'Hang it clear of power lines',
        'Hang the dipole as high and as straight as you can. Keep it at least twice its height away from power lines.',
        ['src-arrl-dipole', 'src-rsgb-antenna-safety'],
        {
          visual: aiClaim('The wire hangs nearly straight, and no part of it could come within 10 feet (3 m) of a power line if it fell.', ['src-arrl-dipole', 'src-ncvec-question-pools']),
        },
        []
      ),
      atomicStep('SA000002-s2', 'Fit the lightning arrester',
        'Fit a lightning arrester in the coaxial cable, on a grounded panel near the place where the cable enters the building.',
        ['src-arrl-dipole', 'src-ncvec-question-pools'],
        {
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('SA000002-s2b', 'Choose the height',
        'For short-distance contacts on 40 metres by day, hang the dipole between 1/10 and 1/4 wavelength above the ground.',
        ['src-arrl-dipole', 'src-ncvec-question-pools'],
        {},
        [makeFailure('SA000002-f2', 'High', 'Someone is burned by the antenna.', 'They touched the antenna during a transmission, which can cause a radio-frequency burn to the skin.', 'Put the antenna where nobody can touch it, and do not transmit while someone works on it.', ['src-ncvec-question-pools'])]
      ),
      atomicStep('SA000002-s2c', 'Measure the SWR across the band',
        'Check the SWR at many points across the band. Expect 1.5:1 or less at the centre, and 2:1 or somewhat more at the ends.',
        ['src-arrl-dipole', 'src-ncvec-question-pools'],
        {
          auditory: revisedUnknownClaim('The sources read for this step give no sound cue.'),
        },
        []
      ),
    ],
    safety: [
      'ELECTROCUTION HAZARD: never put up an antenna near power lines, and treat every overhead line as lethal. Keep a distance of at least twice the height of the antenna or pole, and make sure that no part could come within 10 feet (3 m) of the wires if it fell.',
      'Lightning can enter a building through wires that run outside, and it can travel through radio equipment. Do not touch the radio or its cables during a thunderstorm.',
      'Transmit only as your licence and local law allow. US rules let an amateur station use any means of radio when human life is in immediate danger and normal systems are not available. Other countries have their own rules.',
    ],
    successCriteria: ['The SWR is 1.5:1 or less at the centre of the wanted band, the lightning arrester is on a grounded panel near the cable entry, and no part of the antenna could reach a power line if it fell.'],
    outputSpecification: 'A trimmed dipole antenna and radio station, with a record of the frequency, wire length, height and measured SWR.',
    dependencies: [{ nodeId: 'EB000002', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'SA000003',
    title: 'Microcontroller Environmental Sensing & Two-Point Calibration',
    epoch: 'Information',
    tags: ['Computing', 'Tools', 'Energy'],
    sources: ['src-adafruit-two-point', 'src-nist-tn-1297', 'src-ti-thermocouple', 'src-arduino-sd', 'src-esp-idf-recovery'],
    summary: 'Record temperature or other measurements with a microcontroller: correct the sensor against two known points, state the uncertainty of the result, and save each reading so that a power cut does not lose it.',
    inputs: [
      makeResource('G-00144', '3.3-5.0', 'V regulated DC logic power', 'Steady supply within the range that the microcontroller and the sensors accept. If it falls too low, a brownout detector can reset the microcontroller.', ['src-esp-idf-recovery']),
    ],
    outputs: [makeResource('G-00107', '1', 'calibrated environmental data logger', 'A logger with its offset and slope corrections and a stated uncertainty.', ['src-adafruit-two-point', 'src-nist-tn-1297'])],
    tools: ['G-00107', 'G-00108', 'G-00067'],
    steps: [
      atomicStep('SA000003-s1', 'Check that the sensor is linear',
        'Check that the sensor is reasonably linear over the range you need.',
        ['src-adafruit-two-point', 'src-nist-tn-1297'],
        {},
        []
      ),
      atomicStep('SA000003-s1b', 'Measure two known points',
        'Measure two known points, one near each end of that range. For temperature, use an ice-water bath (about 0°C) and boiling water (100°C, but only at normal sea-level pressure).',
        ['src-adafruit-two-point', 'src-nist-tn-1297'],
        {
          tactile: revisedUnknownClaim('The sources read for this step give no touch cue.'),
        },
        [makeFailure('SA000003-f1', 'Medium', 'Thermocouple readings drift when the room temperature changes.', 'The cold-junction sensor did not measure the block that joins the thermocouple leads, or air currents changed the temperature of that block.', 'Measure the temperature of the block itself and keep both leads at the same temperature. Put an enclosure around the block if air currents reach it.', ['src-ti-thermocouple'])]
      ),
      atomicStep('SA000003-s1c', 'Correct each reading',
        'Correct each reading: corrected = (raw − raw low) × reference range ÷ raw range + reference low.',
        ['src-adafruit-two-point', 'src-nist-tn-1297'],
        {
          visual: aiClaim('After the correction, the readings at both reference points match the known values.', ['src-adafruit-two-point']),
        },
        []
      ),
      atomicStep('SA000003-s1d', 'Estimate the uncertainty',
        'Estimate the uncertainty from the scatter of repeated readings (Type A) and from other information, such as the specifications of the maker (Type B).',
        ['src-adafruit-two-point', 'src-nist-tn-1297'],
        {},
        []
      ),
      atomicStep('SA000003-s2', 'Write and flush each reading',
        'Write each reading to the SD card, then call flush() or close the file, so that the data is physically saved.',
        ['src-arduino-sd', 'src-esp-idf-recovery'],
        {
          visual: aiClaim('After the power is cut and restored, every reading that was flushed is still in the file.', ['src-arduino-sd']),
        },
        [makeFailure('SA000003-f2', 'High', 'The last readings are missing from the file after a sudden loss of power.', 'The readings were written but not yet flushed, so they were not physically saved to the card.', 'Call flush() after each reading or short group of readings, or close the file each time.', ['src-arduino-sd'])]
      ),
      atomicStep('SA000003-s2b', 'Turn on the watchdog timer',
        'Turn on the watchdog timer, which restarts the microcontroller if it stops responding.',
        ['src-arduino-sd', 'src-esp-idf-recovery'],
        {
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('SA000003-s2c', 'Turn on the brownout detector',
        'Turn on the brownout detector, which can reset the microcontroller when the supply voltage falls too low. The ESP32 has its brownout detector on by default. Check the documentation of other microcontrollers.',
        ['src-arduino-sd', 'src-esp-idf-recovery'],
        {},
        []
      ),
    ],
    safety: [
      revisedUnknownClaim('No source has been read yet on isolating a low-voltage logger from mains-powered heaters, or on handling probes in boiling water. Ask a qualified person before you connect a logger to mains equipment.'),
    ],
    successCriteria: ['The corrected readings at both reference points agree with the known values within the stated uncertainty, and the readings that were flushed before a power cut are still in the file.'],
    outputSpecification: 'A calibrated logger with its offset and slope, its combined uncertainty and coverage factor, and a sample data file.',
    dependencies: [
      { nodeId: 'EB000001', type: 'prerequisite', version: null },
      { nodeId: 'EE000002', type: 'prerequisite', version: null },
    ],
  }),

  makeNode({
    id: 'SB000001',
    title: 'Offline Mesh Networking, SHA-256 Checksums & Long-Term Digital Preservation',
    epoch: 'Information',
    tags: ['Computing', 'Infrastructure'],
    sources: ['src-loc-sustainability-factors', 'src-nist-fips-180-4', 'src-uscert-backup-2012', 'src-cci-note-19-1', 'src-linux-wireless-80211s', 'src-kiwix-hotspot'],
    summary: 'Keep a knowledge archive readable and intact for decades: store it in openly documented text formats, record a SHA-256 checksum for every file, keep three copies on two kinds of media with one off-site, and share it over local Wi-Fi where there is no internet.',
    inputs: [
      makeResource('G-00156', '1', 'plain-text UTF-8/JSON knowledge export & linked media', 'Unencrypted, self-describing archive in openly documented formats that people and programs can read directly.', ['src-loc-sustainability-factors']),
    ],
    outputs: [makeResource('G-00110', '3', '3-2-1 SHA-256 verified archival replicas', 'Three copies on at least two kinds of storage media, one of them off-site, each compared with its SHA-256 checksums.', ['src-uscert-backup-2012', 'src-cci-note-19-1', 'src-nist-fips-180-4'])],
    tools: ['G-00109'],
    steps: [
      atomicStep('SB000001-s1', 'Export to open text formats',
        'Export the records to openly documented, unencrypted text formats such as UTF-8 JSON. The Library of Congress judges formats by seven factors, among them disclosure, adoption, transparency and self-documentation.',
        ['src-loc-sustainability-factors', 'src-nist-fips-180-4'],
        {},
        [makeFailure('SB000001-f1', 'High', 'Years later the archive cannot be read, or files have changed without anyone noticing.', 'The files needed one undocumented program, or nobody compared them with stored checksums.', 'Keep the master copy in openly documented text formats, and compare every copy with its SHA-256 checksums at regular intervals.', ['src-loc-sustainability-factors', 'src-nist-fips-180-4'])]
      ),
      atomicStep('SB000001-s1b', 'Describe the structure',
        'Store a description of the structure of the records together with them.',
        ['src-loc-sustainability-factors', 'src-nist-fips-180-4'],
        {
          tactile: plainUnknownClaim('No sourced touch cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('SB000001-s1c', 'Compute SHA-256 digests',
        'Compute a SHA-256 digest (FIPS 180-4) for every file and keep the list with the archive.',
        ['src-loc-sustainability-factors', 'src-nist-fips-180-4'],
        {
          visual: aiClaim('The checksum tool reports a match for every file in the list.', ['src-nist-fips-180-4']),
        },
        []
      ),
      atomicStep('SB000001-s2', 'Keep three copies on two media',
        'Keep three copies on two kinds of media, with one copy off-site. Recordable discs differ widely: the Canadian Conservation Institute gives an average life of more than 100 years for CD-Rs with phthalocyanine dye and a gold layer, but 5 to 10 years for recordable Blu-ray discs.',
        ['src-uscert-backup-2012', 'src-cci-note-19-1', 'src-kiwix-hotspot', 'src-linux-wireless-80211s', 'src-nist-fips-180-4'],
        {},
        [makeFailure('SB000001-f2', 'Medium', 'One event, such as a power surge or a fire, destroys every copy.', 'All copies were kept in the same place or on the same kind of media.', 'Keep at least one copy off-site and use two kinds of media. Store discs at 20–50% relative humidity and no warmer than 23°C.', ['src-uscert-backup-2012', 'src-cci-note-19-1'])]
      ),
      atomicStep('SB000001-s2b', 'Serve the archive without the internet',
        'To share the archive without the internet, run a Wi-Fi hotspot that serves it to a web browser, or join several nodes in an 802.11s mesh, which needs no access point or cables.',
        ['src-uscert-backup-2012', 'src-cci-note-19-1', 'src-kiwix-hotspot', 'src-linux-wireless-80211s', 'src-nist-fips-180-4'],
        {
          visual: aiClaim('A phone or laptop opens the archive in its web browser over the local Wi-Fi, with no internet connection.', ['src-kiwix-hotspot']),
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('SB000001-s2c', 'Compare checksums after every transfer',
        'Compare checksums after every transfer.',
        ['src-uscert-backup-2012', 'src-cci-note-19-1', 'src-kiwix-hotspot', 'src-linux-wireless-80211s', 'src-nist-fips-180-4'],
        {},
        []
      ),
    ],
    safety: [
      'Never encrypt long-term public-interest archives with single-person keys lacking documented key escrow/recovery—lost keys equal permanent data loss.',
      'Do not treat cloud-sync folders (such as OneDrive) or single flash drives as complete archival backups.',
    ],
    successCriteria: ['Archive passes full SHA-256 verification across 3-2-1 media copies and restores cleanly onto an offline client machine.'],
    outputSpecification: 'Self-documented text archive with a description of its structure and a SHA-256 checksum list, copied to different kinds of offline media.',
    dependencies: [],
  }),

  makeNode({
    id: 'SC000001',
    title: 'Von Neumann CPU Architecture: ALU, Registers & Fetch-Decode-Execute Cycle',
    epoch: 'Information',
    tags: ['Computing'],
    sources: ['src-mit-6004-ocw', 'src-mit-6004-notes'],
    summary: 'Connect logic blocks into a simple stored-program processor. One memory holds both the program and the data, the program counter points to the next instruction, and each instruction is fetched, decoded and executed in turn.',
    inputs: [
      makeResource('G-00104', '1', 'set binary adders & clocked registers', 'Adders and clocked registers that already work on their own.', ['src-mit-6004-notes', 'src-mit-6004-ocw']),
      makeResource('G-00144', '5.0', 'V regulated DC logic supply', 'Logic supply, and a clock with a period long enough for the slowest path through the logic.', ['src-mit-6004-ocw']),
    ],
    outputs: [makeResource('G-00129', '1', '4- or 8-bit educational CPU datapath', 'A processor that runs arithmetic, memory and branch instructions from a stored program.', ['src-mit-6004-ocw'])],
    tools: ['G-00130', 'G-00067'],
    steps: [
      atomicStep('SC000001-s1', 'Connect the registers and the ALU',
        'Feed two operands from the register file to the arithmetic logic unit (ALU), and write its result back to the register file. Use multiplexers wherever a value can come from more than one place.',
        ['src-mit-6004-ocw'],
        {},
        []
      ),
      atomicStep('SC000001-s1b', 'Connect the program counter',
        'Make the program counter take the address of the next instruction at each clock edge, or a new address for a branch.',
        ['src-mit-6004-ocw'],
        {
          visual: aiClaim('The registers and the program counter change only at the rising clock edge.', ['src-mit-6004-ocw']),
        },
        []
      ),
      atomicStep('SC000001-s1c', 'Connect one clock to every register',
        'Connect the same clock to every register. To keep a value, use the enable input of the register. Never put logic in the clock line, because a glitch there can load a register at the wrong time.',
        ['src-mit-6004-ocw'],
        {
          tactile: revisedUnknownClaim('The sources read for this step give no touch cue.'),
        },
        [makeFailure('SC000001-f1', 'High', 'A register loads a new value at the wrong time.', 'Logic was added to the clock line, and a glitch there made a false clock edge.', 'Connect the clock directly. Use an enable input, so that the register reloads its own value until a new one is wanted.', ['src-mit-6004-ocw'])]
      ),
      atomicStep('SC000001-s2', 'Load a test program',
        'Load a short test program that has a loop with a conditional branch.',
        ['src-mit-6004-ocw', 'src-mit-6004-notes'],
        {},
        []
      ),
      atomicStep('SC000001-s2b', 'Step the clock through each instruction',
        'Step the clock and follow each instruction: fetch it from the address in the program counter, decode it, read the registers, execute the operation, and write the result back.',
        ['src-mit-6004-ocw', 'src-mit-6004-notes'],
        {
          visual: aiClaim('The program counter moves to the next instruction at each step, and takes the branch address when a branch is taken.', ['src-mit-6004-ocw']),
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('SC000001-s2c', 'Check the clock period',
        'Check that the clock period is longer than the register delay, the delay through the logic and the setup time added together.',
        ['src-mit-6004-ocw', 'src-mit-6004-notes'],
        {},
        [makeFailure('SC000001-f2', 'Medium', 'The processor works when it is stepped slowly but gives wrong results at a higher clock speed.', 'The clock period is shorter than the slowest path: register delay, logic delay and setup time together.', 'Lower the clock speed, or shorten the slowest path through the logic.', ['src-mit-6004-notes'])]
      ),
    ],
    safety: [
      'Check the wiring before the first power-up. If the path to the supply and the path to ground conduct at the same time, the circuit wastes power and is likely to be damaged.',
    ],
    successCriteria: ['The test program gives the right results, both when it is stepped by hand and at the planned clock speed.'],
    outputSpecification: 'A table of the instructions, a drawing of the datapath, and a record of the test program running step by step.',
    dependencies: [{ nodeId: 'SA000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'SC000002',
    title: 'Embedded Serial Buses: UART, SPI, I2C Pull-Ups & CRC Integrity',
    epoch: 'Information',
    tags: ['Computing', 'Energy'],
    sources: ['src-sparkfun-serial', 'src-sparkfun-spi', 'src-sparkfun-i2c', 'src-nxp-um10204', 'src-ti-i2c-pullup', 'src-linux-crc'],
    summary: 'Connect sensors, displays and microcontrollers over UART, SPI or I2C. Match the settings and voltage levels at both ends, calculate the I2C pull-up resistors, and add a cyclic redundancy check (CRC) so that damaged messages are detected.',
    inputs: [
      makeResource('G-00131', '1', 'serial bus wiring & pull-up resistors', 'Short wires, and one pull-up resistor on each of the two I2C lines. I2C is usually used with runs of up to 2 to 3 m.', ['src-sparkfun-i2c']),
      makeResource('G-00144', '3.3-5.0', 'V regulated logic supply', 'A supply that suits every device on the bus. If the devices use different voltages, use a level shifter unless each one accepts the signals of the others.', ['src-sparkfun-i2c']),
    ],
    outputs: [makeResource('G-00157', '1', 'verified serial sensor/MCU link', 'A link with the same settings at both ends, whose messages pass their CRC check.', ['src-sparkfun-serial', 'src-linux-crc'])],
    tools: ['G-00130', 'G-00115'],
    steps: [
      atomicStep('SC000002-s1', 'UART: cross transmit and receive',
        'For UART, connect the transmit pin (TX) of each device to the receive pin (RX) of the other.',
        ['src-sparkfun-serial', 'src-sparkfun-spi', 'src-sparkfun-i2c', 'src-ti-i2c-pullup'],
        {},
        []
      ),
      atomicStep('SC000002-s1b', 'SPI: give each device its own select line',
        'For SPI, share the clock and data lines, and give each device its own chip-select line.',
        ['src-sparkfun-serial', 'src-sparkfun-spi', 'src-sparkfun-i2c', 'src-ti-i2c-pullup'],
        {},
        []
      ),
      atomicStep('SC000002-s1c', 'I2C: fit one pull-up per line',
        'For I2C, put one pull-up resistor on each line. For supplies above 2 V, the smallest value is (supply voltage − 0.4 V) ÷ 3 mA. The largest value is the longest allowed rise time ÷ (0.8473 × bus capacitance). At 3.3 V in Fast-mode with 200 pF, this gives about 970 Ω to 1.77 kΩ.',
        ['src-sparkfun-serial', 'src-sparkfun-spi', 'src-sparkfun-i2c', 'src-ti-i2c-pullup'],
        {
          visual: aiClaim('On an oscilloscope, each I2C line rises within 1000 ns in Standard-mode (100 kHz) or 300 ns in Fast-mode (400 kHz).', ['src-nxp-um10204']),
          tactile: revisedUnknownClaim('The sources read for this step give no touch cue.'),
        },
        [makeFailure('SC000002-f1', 'Medium', 'The I2C bus hangs, or devices stop answering.', 'A device is holding the data line low, or the pull-up resistors are missing or too large for the capacitance of the wires.', 'If the data line is stuck low, send nine clock pulses. If that does not free it, reset the device or switch its power off and on. Otherwise, calculate the pull-up resistors again and keep each line at or below 400 pF.', ['src-nxp-um10204', 'src-ti-i2c-pullup'])]
      ),
      atomicStep('SC000002-s2', 'UART: match the settings',
        'For UART, set the same baud rate, data bits, parity and stop bits at both ends, for example 9600 8N1.',
        ['src-sparkfun-serial', 'src-sparkfun-spi', 'src-linux-crc'],
        {},
        [makeFailure('SC000002-f2', 'Medium', 'UART prints garbled characters, or SPI returns wrong values.', 'The two ends use different baud rates, or the SPI settings do not match the device.', 'Set the same baud rate at both ends, and take the SPI clock edge and bit order from the datasheet.', ['src-sparkfun-serial', 'src-sparkfun-spi'])]
      ),
      atomicStep('SC000002-s2b', 'SPI: take the mode from the datasheet',
        'For SPI, take the clock edge and the bit order from the datasheet of the device.',
        ['src-sparkfun-serial', 'src-sparkfun-spi', 'src-linux-crc'],
        {},
        []
      ),
      atomicStep('SC000002-s2c', 'Add a CRC to longer messages',
        'For longer messages, add a CRC, which is the remainder of a long division of the message. The receiver calculates it again and rejects the message if the two do not match.',
        ['src-sparkfun-serial', 'src-sparkfun-spi', 'src-linux-crc'],
        {
          visual: aiClaim('Received text is readable, and the CRC that the receiver calculates matches the one that was sent.', ['src-sparkfun-serial', 'src-linux-crc']),
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        []
      ),
    ],
    safety: [
      revisedUnknownClaim('No source has been read yet on isolating a serial link from mains-powered equipment. Do not connect the two until a qualified person has checked the isolation.'),
    ],
    successCriteria: ['Both ends use the same settings, each I2C line rises within the allowed time, and every test message passes its CRC check.'],
    outputSpecification: 'A record of the bus type, wiring, pull-up value, supply voltage, speed, settings and CRC polynomial.',
    dependencies: [
      { nodeId: 'SA000001', type: 'prerequisite', version: null },
      { nodeId: 'EE000002', type: 'prerequisite', version: null },
    ],
  }),

  makeNode({
    id: 'SC000003',
    title: 'Public-Key Cryptography: Ed25519 Digital Signatures & Provenance Attestation',
    epoch: 'Information',
    tags: ['Computing'],
    sources: ['src-nist-fips186-5', 'src-nist-fips-180-4', 'src-rfc-8785'],
    summary: 'Generate Ed25519 asymmetric signing keypairs per NIST FIPS 186-5 to attach compact, deterministic 64-byte digital signatures to canonical knowledge revisions and SHA-256 manifests, proving cryptographic integrity without requiring central online servers.',
    inputs: [
      makeResource('G-00110', '1', 'canonical serialized record or SHA-256 manifest', 'The exact bytes to sign: a record in canonical JSON, or the SHA-256 digest of a file.', ['src-rfc-8785', 'src-nist-fips-180-4']),
    ],
    outputs: [makeResource('G-00132', '1', 'Ed25519 public key & 64-byte detached signature', 'FIPS 186-5 verifiable signature bundle binding a canonical record revision to a cryptographic public key.', ['src-nist-fips186-5'])],
    tools: ['G-00109'],
    steps: [
      atomicStep('SC000003-s1', 'Generate the key pair',
        'Generate a 32-byte private key with a cryptographically secure random number generator, and derive the 32-byte Ed25519 public key from it.',
        ['src-nist-fips186-5', 'src-rfc-8785', 'src-nist-fips-180-4'],
        {
          tactile: plainUnknownClaim('No sourced touch cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('SC000003-s1b', 'Write the record in one fixed form',
        'Before signing, write the record in one fixed form, so that a change of spacing or property order cannot break the signature. The JSON Canonicalization Scheme (RFC 8785) defines such a form: no spaces between tokens, properties sorted at every level, and UTF-8.',
        ['src-nist-fips186-5', 'src-rfc-8785', 'src-nist-fips-180-4'],
        {},
        [makeFailure('SC000003-f1', 'High', 'Valid signatures fail verification after JSON export/import roundtrip.', 'The JSON was written again with other spacing or another property order, so the signed bytes changed.', 'Put the JSON in the same canonical form before signing and before checking, or sign the SHA-256 digest of the exact file.', ['src-rfc-8785', 'src-nist-fips-180-4'])]
      ),
      atomicStep('SC000003-s1c', 'Sign it',
        'Sign the canonical form, or sign the SHA-256 digest of the exact file.',
        ['src-nist-fips186-5', 'src-rfc-8785', 'src-nist-fips-180-4'],
        {
          visual: aiClaim('Public key fingerprint and deterministic signature verify identically across independent offline CLI implementations.', ['src-nist-fips186-5']),
        },
        []
      ),
      atomicStep('SC000003-s2', 'Publish the signature with the key and payload',
        'Distribute the detached 64-byte Ed25519 signature alongside the public key and canonical payload.',
        ['src-nist-fips186-5'],
        {},
        [makeFailure('SC000003-f2', 'High', 'Private signing key lost permanently or compromised on shared device.', 'No encrypted offline key backup kept, or private key copied into public repository.', 'Store private keys solely in encrypted local keyrings/hardware tokens, keep an offline recovery sheet, and NEVER commit private keys to Git or JSON backups.', ['src-nist-fips186-5'])]
      ),
      atomicStep('SC000003-s2b', 'Verify the signature independently',
        'Verify it deterministically using any FIPS 186-5 compliant verifier.',
        ['src-nist-fips186-5'],
        {
          visual: aiClaim('Independent verifier returns valid signature confirmation; flipping even a single bit in the payload causes immediate rejection.', ['src-nist-fips186-5']),
          auditory: unknownClaim('No auditory cue applies to digital signature verification.'),
        },
        []
      ),
      atomicStep('SC000003-s2c', 'Record qualifications separately',
        'Record human qualification and authorization separately: a valid key proves key continuity, not scientific expertise.',
        ['src-nist-fips186-5'],
        {},
        []
      ),
    ],
    safety: [
      'NEVER store private signing keys inside exported backups or public repositories. Cryptographic key continuity proves only possession of a key, NOT real-world identity, medical/engineering qualification, or safety clearance.',
    ],
    successCriteria: ['Independent offline verifier confirms valid 64-byte Ed25519 signature over canonical bytes and rejects any 1-byte tamper test.'],
    outputSpecification: 'Public key fingerprint, canonical payload digest, and verified FIPS 186-5 Ed25519 detached signature.',
    dependencies: [{ nodeId: 'SB000001', type: 'prerequisite', version: null }],
  }),
];
