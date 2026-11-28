import { aiClaim, makeFailure, makeNode, makeResource, makeStep, unknownClaim } from './helpers.mjs';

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
      makeResource('G-00096', '1', 'gravity drip manifold, 120-mesh filter & lateral lines', 'Elevated supply header (~1–2 m above field) with shutoff valve, screen filter, and flush end-caps.', ['src-fao-56-irrigation'], 'high'),
      makeResource('G-00022', '20-200', 'liters irrigation water per cycle', 'Clean or filtered water free of heavy algal bloom or silt load.', ['src-fao-56-irrigation'], 'high'),
    ],
    outputs: [makeResource('G-00096', '1', 'commissioned microirrigation zone', 'Uniform root-zone wetting line reducing evaporative water waste compared to overhead or furrow watering.', ['src-fao-56-irrigation'], 'high')],
    tools: [],
    steps: [
      makeStep('AC000001-s1', 'Elevate tank for gravity head and install 120-mesh inline filtration',
        'Mount the supply barrel 1–2 meters above bed level for gentle gravity pressure (~0.1–0.2 bar), fit a screen filter (~120–150 mesh) immediately at the tank outlet ahead of all manifolds, and install flushable end-caps at the tail of every lateral drip line.',
        ['src-fao-56-irrigation'],
        {
          visual: aiClaim('Emitters discharge steady uniform droplets along the entire bed length from near the header to the far tail end.', ['src-fao-56-irrigation'], 'high'),
          tactile: aiClaim('Soil probed 10–15 cm deep at the plant root zone feels moist and cohesive without standing surface puddles.', ['src-fao-56-irrigation'], 'high'),
        },
        [makeFailure('AC000001-f1', 'High', 'Emitters clog rapidly with biofilm, mineral scale, or fine silt.', 'Missing inline 120-mesh screen filter or sunlight entering clear tubing promoting algae growth.', 'Use opaque black tubing, clean the 120-mesh filter screen regularly, and open lateral flush ends periodically to purge sediment.', ['src-fao-56-irrigation'])]
      ),
      makeStep('AC000001-s2', 'Schedule pulse watering by crop evapotranspiration (ETc) and flush salinity rims',
        'Space emitters to overlap wetting bulbs cleanly along the row (closer in sandy soils, wider in loams/clays), irrigate based on root-zone moisture depletion and crop growth stage rather than fixed over-watering, and apply occasional deep leaching pulses if dissolved salts accumulate at wetting-front edges.',
        ['src-fao-56-irrigation'],
        {
          visual: aiClaim('White mineral salt crusting does not build up around crop stems; foliage remains turgid without midday wilt or yellow over-watering chlorosis.', ['src-fao-56-irrigation'], 'high'),
          auditory: unknownClaim('No reliable auditory cue applies to low-pressure gravity drip operation.'),
        },
        [makeFailure('AC000001-f2', 'Medium', 'Salts concentrate at root-zone perimeter or roots rot from constant saturation.', 'Continuous shallow trickling without dry-down intervals or leaching fraction.', 'Pulse irrigation cycles so air re-enters soil pores between waterings and periodically flush deep below the root zone in saline soils.', ['src-fao-56-irrigation'])]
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
      makeResource('G-00097', '1', 'non-toxic roof catchment, gutters, first-flush & opaque cistern', 'Clean metal/tile roof (never lead/asbestos/tar shingles for food use), gutter leaf screens, vertical diverter chamber, and dark food-grade cistern.', ['src-twdb-rainwater'], 'high'),
    ],
    outputs: [makeResource('G-00022', '100-5000', 'liters harvested rainwater (non-potable until treated)', 'Screened, first-flush-diverted stored rainwater ready for irrigation or downstream filtration/disinfection.', ['src-twdb-rainwater'], 'high')],
    tools: [],
    steps: [
      makeStep('AC000002-s1', 'Screen coarse debris and size first-flush diverter (0.5–1 L/m² roof area)',
        'Install angled stainless/polymer gutter leaf screens (≤1 mm mesh) before downspouts, then route flow past a vertical capped first-flush standpipe sized at roughly 0.5–1 liter per square meter of roof area (with a tiny slow-drain weep hole) so dust, bird droppings, and pollen from the opening minutes of rain bypass the main tank.',
        ['src-twdb-rainwater'],
        {
          visual: aiClaim('First-flush standpipe fills with dark initial roof wash while clear later runoff overflows smoothly into the cistern inlet.', ['src-twdb-rainwater'], 'high'),
          auditory: aiClaim('Steady clean cascade inside inlet screen without gutter overflow spills during moderate rain.', ['src-twdb-rainwater'], 'medium'),
        },
        [makeFailure('AC000002-f1', 'Medium', 'Stored tank develops thick bottom sludge and foul septic odor.', 'Missing first-flush diverter or leaf screen admitted decaying leaves and bird droppings directly into the tank.', 'Retrofit both a sloped self-cleaning leaf screen and a cleanable first-flush standpipe, and fit a calming inlet elbow so incoming water does not stir settled tank sediment.', ['src-twdb-rainwater'])]
      ),
      makeStep('AC000002-s2', 'Block sunlight completely and seal all openings against mosquitoes',
        'Keep the cistern strictly opaque (black or buried/shaded) to starve algae of light, place corrosion-resistant <1 mm insect mesh across every vent and overflow pipe, and maintain stable level structural pads beneath full water loads (1,000 L = 1 metric ton).',
        ['src-twdb-rainwater'],
        {
          visual: aiClaim('Tank interior stays dark and water remains clear without green algae bloom or mosquito larvae.', ['src-twdb-rainwater'], 'high'),
          olfactory: aiClaim('Clean stored rainwater smells neutral; musty or sulfur smell indicates organic intrusion requiring tank drain and scrub.', ['src-twdb-rainwater'], 'high'),
        },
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
    sources: ['src-fao-seeds-attra-gh'],
    summary: 'Harvest, clean, and preserve open-pollinated seed stocks by drying seeds cleanly to ~6–8% equilibrium moisture and sealing them in cool, dark, moisture-proof hermetic jars to retain high germination viability per FAO Seeds in Emergencies technical standards.',
    inputs: [
      makeResource('G-00098', '0.1-2', 'kg mature open-pollinated seed crop', 'Fully physiologically mature seeds from healthy disease-free parent plants grown with adequate pollination isolation.', ['src-fao-seeds-attra-gh'], 'high'),
    ],
    outputs: [makeResource('G-00098', '0.1-2', 'kg dry hermetically stored seed', 'Cleaned, low-moisture (~6–8% MC) seed stock packaged with germination test baseline.', ['src-fao-seeds-attra-gh'], 'high')],
    tools: [],
    steps: [
      makeStep('AC000003-s1', 'Select healthy open-pollinated parents and thresh/ferment cleanly at maturity',
        'Harvest seeds only from true-to-type open-pollinated plants (never F1 hybrids if faithful traits are desired) once pods/fruits reach full physiological maturity; dry-winnow chaff from dry-seeded crops (beans, brassicas, grains) or water-ferment wet pulp crops (tomatoes, cucumbers) for 2–3 days before rinsing sound sunken seeds.',
        ['src-fao-seeds-attra-gh'],
        {
          visual: aiClaim('Sound mature seeds sink cleanly in water during decanting while hollow/immature seeds float away with pulp.', ['src-fao-seeds-attra-gh'], 'high'),
          tactile: aiClaim('Dry seed pods shatter crisply without bending rubbery.', ['src-fao-seeds-attra-gh'], 'high'),
        },
        [makeFailure('AC000003-f1', 'Medium', 'Off-type hybrid offspring or poor germination.', 'Inadequate isolation distance allowed cross-pollination between related varieties, or seeds were harvested immature.', 'Maintain species-specific isolation distances/cages and wait until pods rattle or fruits fully ripen before extraction.', ['src-fao-seeds-attra-gh'])]
      ),
      makeStep('AC000003-s2', 'Dry gently below ~8% moisture without heat damage and seal hermetically cool/dark',
        'Spread cleaned seeds in a thin shaded layer with gentle airflow (never exceed ~35–40°C artificial heat, which kills seed embryos), finish drying over regenerated silica gel or toasted dry wood ash inside a sealed jar until large seeds snap cleanly instead of denting, then store airtight in cool, dark conditions and run a damp-towel 100-seed germination test.',
        ['src-fao-seeds-attra-gh'],
        {
          auditory: aiClaim('Properly dried beans or squash seeds snap crisply under pressure or hammer tap rather than squashing flat.', ['src-fao-seeds-attra-gh'], 'high'),
          olfactory: aiClaim('Clean dry seeds smell faintly nutty/grassy; musty mold smell signals unsafe moisture requiring immediate re-drying.', ['src-fao-seeds-attra-gh'], 'high'),
        },
        [makeFailure('AC000003-f2', 'High', 'Entire seed jar loses viability or molds within months.', 'Seeds were sealed hermetically while still >12% moisture or stored in a hot sunlit room (Harrington rule: every 5°C rise or 1% moisture rise halves storage life).', 'Only seal hermetically AFTER verifying low seed moisture (~6–8%), include dry desiccant if needed, and keep jars cool and dark.', ['src-fao-seeds-attra-gh'])]
      ),
    ],
    safety: [
      'Never consume seeds treated with agricultural fungicides or store food alongside non-edible desiccants/toxic ornamental seeds; label every jar clearly with species, variety, harvest year, and germination %.',
    ],
    successCriteria: ['Dry seeds resist fingernail denting, remain mold-free in sealed storage, and achieve ≥80% germination in a 20–50 seed damp-paper-towel test.'],
    outputSpecification: 'Labeled, hermetically sealed low-moisture seed stock with recorded harvest date and baseline germination percentage.',
    dependencies: [],
  }),

  makeNode({
    id: 'AC000004',
    title: 'Passive Solar Greenhouse Envelope & Thermal Mass Buffering',
    epoch: 'Industrial',
    tags: ['Agriculture', 'Energy', 'Infrastructure'],
    sources: ['src-fao-seeds-attra-gh', 'src-doe-thermosiphon'],
    summary: 'Design an off-grid passive solar greenhouse oriented toward the equator with insulated opaque north walls, tilted UV-transmitting south glazing, high-capacity dark water/masonry thermal mass to buffer night frost, and passive ridge/base venting to prevent summer overheating.',
    inputs: [
      makeResource('G-00099', '1', 'solar greenhouse glazing & water/masonry mass', 'UV-rated polycarbonate/glass on equator wall, insulated north roof/wall, dark water barrels (~80–150 L per m² glazing), and hinged low/high vents.', ['src-fao-seeds-attra-gh'], 'high'),
      makeResource('G-00006', '1', 'braced structural timber/metal frame', 'Engineered frame resisting local wind and snow loads.', ['src-usda-wood-handbook'], 'high'),
    ],
    outputs: [makeResource('G-00099', '1', 'season-extending passive solar greenhouse', 'Thermally buffered growing enclosure maintaining frost-free nighttime microclimates passively.', ['src-fao-seeds-attra-gh'], 'medium')],
    tools: ['G-00085'],
    steps: [
      makeStep('AC000004-s1', 'Orient glazing toward winter sun and insulate non-solar north wall',
        'Align the long glazed axis east-west facing the equator (south in northern hemisphere) tilted steeply (~local latitude + 15°) to maximize low winter sun capture while shedding snow, and heavily insulate the north wall and perimeter foundation skirt (≥30–60 cm frost-depth insulation) instead of glazing all four sides.',
        ['src-fao-seeds-attra-gh'],
        {
          visual: aiClaim('Low winter sunlight enters cleanly across the entire interior floor and falls directly onto the dark thermal mass wall.', ['src-fao-seeds-attra-gh'], 'high'),
          tactile: aiClaim('Interior air remains noticeably warmer than outdoor ambient on sunny winter afternoons without drafts at glazing seams.', ['src-fao-seeds-attra-gh'], 'high'),
        },
        [makeFailure('AC000004-f1', 'Medium', 'Greenhouse freezes every clear winter night despite sunny afternoons.', 'All-glass 360° design radiated heat out rapidly through uninsulated north/roof surfaces and lacked ground perimeter insulation.', 'Insulate opaque north wall and perimeter foundation thoroughly and cover glazing gaps tightly.', ['src-fao-seeds-attra-gh'])]
      ),
      makeStep('AC000004-s2', 'Position dark water-drum thermal mass and size high/low passive convection vents',
        'Line the sunlit north wall with sealed dark-painted water barrels (high specific heat ~4.18 kJ/kg·K) receiving direct winter sun to absorb daytime heat and radiate it slowly at night; install generous low intake and high ridge exhaust vents (totaling ≥15–20% of floor area) to exhaust excess summer heat passively.',
        ['src-fao-seeds-attra-gh'],
        {
          tactile: aiClaim('Dark water barrels feel distinctly warm at sunset and remain above freezing while releasing heat overnight.', ['src-fao-seeds-attra-gh'], 'high'),
          olfactory: unknownClaim('No normal odor cue; stagnant musty air indicates insufficient daytime ventilation driving fungal leaf disease.'),
        },
        [makeFailure('AC000004-f2', 'High', 'Plants scorch (>40°C) on clear spring/summer afternoons.', 'Insufficient exhaust vent area or missing shade cloth caused trapped solar overheating.', 'Size ridge and low intake vents generously (or use wax-cylinder automatic vent openers) and add seasonal shade netting in summer.', ['src-fao-seeds-attra-gh'])]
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
    sources: ['src-usda-nrcs-soil', 'src-usgs-mcs-clays-lime'],
    summary: 'Classify field soil texture via USDA NRCS ribbon-by-feel testing, adjust overly acidic soils toward pH 6.0–7.0 with ground agricultural limestone, and establish Rhizobium-inoculated legume cover crops to fix atmospheric nitrogen (N2) biologically.',
    inputs: [
      makeResource('G-00125', '1-5', 'kg ground limestone & inoculated legume seed', 'Finely ground CaCO3/dolomite (as indicated by pH test) plus legume seed matched with live species-specific Rhizobium inoculant.', ['src-usda-nrcs-soil', 'src-usgs-mcs-clays-lime'], 'high'),
      makeResource('G-00022', '0.2', 'liter water (for texture test)', 'Clean water to moisten soil bolus for ribbon testing.', ['src-usda-nrcs-soil'], 'high'),
    ],
    outputs: [makeResource('G-00126', '1', 'characterized, N-enriched topsoil plot', 'Classified loam/clay/sand topsoil with adjusted pH and active root-nodule nitrogen fixation.', ['src-usda-nrcs-soil'], 'high')],
    tools: ['G-00120'],
    steps: [
      makeStep('AD000001-s1', 'Perform USDA NRCS texture-by-feel ribbon test and check soil pH',
        'Moisten a golf-ball-sized stone-free soil sample to putty consistency, squeeze out a flat ribbon between thumb and forefinger until it breaks under its own weight (measuring ribbon length: <2.5 cm loamy sand/sandy loam, 2.5–5 cm clay loam, >5 cm clay), rub wet soil in palm to gauge sand grittiness vs silt smoothness, and test soil-water suspension pH before applying agricultural lime.',
        ['src-usda-nrcs-soil'],
        {
          tactile: aiClaim('Sand feels sharply gritty, silt feels floury-smooth, and clay forms cohesive shiny ribbons when sheared.', ['src-usda-nrcs-soil'], 'high'),
          visual: aiClaim('Measured ribbon break length classifies soil cleanly on the USDA texture flow chart.', ['src-usda-nrcs-soil'], 'high'),
        },
        [makeFailure('AD000001-f1', 'Medium', 'Over-liming pushes soil pH >7.5, locking out iron, phosphorus, and micronutrients.', 'Adding agricultural lime blindly without testing baseline soil pH and buffer capacity (sandy soils swing pH far faster than clay/organic soils).', 'Test baseline soil pH first and apply ground CaCO3 incrementally based on soil texture and target pH.', ['src-usda-nrcs-soil'])]
      ),
      makeStep('AD000001-s2', 'Inoculate legume cover-crop seeds and terminate near early bloom',
        'Coat legume seeds (clover, vetch, cowpea, field pea) with fresh species-specific Rhizobium bacterial inoculant immediately before planting out of direct UV sunlight, confirm pink/red active nitrogen-fixing root nodules during growth, and crimp/incorporate biomass around early flowering before seeds set.',
        ['src-usda-nrcs-soil'],
        {
          visual: aiClaim('Sliced legume root nodules show healthy pink-red leghemoglobin interior rather than pale white/green inactive nodules.', ['src-usda-nrcs-soil'], 'high'),
          olfactory: unknownClaim('No reliable olfactory indicator distinguishes active vs inactive root nodules; inspect nodule color visually.'),
        },
        [makeFailure('AD000001-f2', 'Medium', 'Cover crop turns into an invasive weed or locks up soil nitrogen during breakdown.', 'Terminated too late after viable seed set, or allowed high-C:N mature woody straw to dominate.', 'Terminate legume cover crops at ~10–30% bloom while C:N remains low and succulent so soil microbes release nitrogen rapidly.', ['src-usda-nrcs-soil'])]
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
    sources: ['src-fao-solar-drying', 'src-usda-canning-fao-ferment'],
    summary: 'Build and operate an indirect natural-convection solar food dryer that warms air in a blackened glazed collector before passing it upward through shaded slatted food trays, lowering produce water activity (a_w < 0.60) to prevent mold and bacterial spoilage while preserving nutrients per FAO guidelines.',
    inputs: [
      makeResource('G-00127', '1', 'indirect solar collector & multi-tray drying cabinet', 'Glazed dark solar air-heating ramp feeding rising warm airflow (~45–65°C) into an opaque shaded drying box with food-safe mesh trays.', ['src-fao-solar-drying'], 'high'),
      makeResource('G-00094', '2-10', 'kg clean sliced fruits, herbs, or vegetables', 'Uniformly thin-sliced (3–6 mm) fresh produce optionally blanched or citric-dipped.', ['src-fao-solar-drying'], 'high'),
    ],
    outputs: [makeResource('G-00128', '0.3-1.5', 'kg shelf-stable solar-dried food (a_w < 0.60)', 'Leathery-to-crisp dehydrated food sealed airtight in glass/barrier containers with zero condensation.', ['src-fao-solar-drying'], 'high')],
    tools: [],
    steps: [
      makeStep('AD000002-s1', 'Slice uniformly and maintain indirect warm airflow (45–65°C) out of direct UV',
        'Slice clean produce to uniform 3–6 mm thickness so moisture diffuses evenly, arrange in single non-overlapping layers on food-grade stainless or polypropylene mesh trays (never galvanized zinc or copper screens for acidic foods), and circulate warm air from the glazed collector up through the shaded cabinet with insect-screened vents.',
        ['src-fao-solar-drying'],
        {
          tactile: aiClaim('Exhaust air feels warm and dry while fruit slices shrink uniformly without baking a hard glazed outer shell ("case hardening").', ['src-fao-solar-drying'], 'high'),
          visual: aiClaim('Slices retain bright natural color because indirect drying shields pigments and vitamins from direct solar UV.', ['src-fao-solar-drying'], 'high'),
        },
        [makeFailure('AD000002-f1', 'High', 'Case hardening traps wet core inside crispy outer crust, causing hidden mold in storage.', 'Air temperature rose too rapidly (>70°C) on thick slices, sealing outer pores before interior water diffused out.', 'Slice thinly (≤5 mm), keep drying air temperature moderate (~50–60°C), and increase airflow across trays.', ['src-fao-solar-drying'])]
      ),
      makeStep('AD000002-s2', 'Condition dried batch in sealed jars to verify a_w safety before long storage',
        'Cool dried pieces completely to ambient temperature, pack ~2/3 full into clean airtight glass jars for 3–7 days ("conditioning") shaking daily to equalize residual moisture; if ANY fogging/condensation appears on glass walls or pieces soften, return immediately to the dryer before final airtight dark storage.',
        ['src-fao-solar-drying'],
        {
          tactile: aiClaim('Dried vegetables feel brittle/crisp and dried fruits feel pliable-leathery with zero sticky wet core when torn in half.', ['src-fao-solar-drying'], 'high'),
          visual: aiClaim('Zero moisture condensation droplets form inside cooled sealed conditioning jars after 48–72 hours.', ['src-fao-solar-drying'], 'high'),
        },
        [makeFailure('AD000002-f2', 'High', 'Mold colonies grow inside sealed storage jars weeks later.', 'Residual water activity stayed above ~0.65–0.70 due to skipped conditioning or overnight moisture reabsorption on open trays.', 'Always bring trays indoors or close intake vents at dusk, run multi-day jar conditioning checks, and re-dry if any condensation forms.', ['src-fao-solar-drying'])]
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
    sources: ['src-mit-ocw-6004-arrl', 'src-nasa-workmanship-solder'],
    summary: 'Construct universal NAND/NOR Boolean logic gates from discrete transistors or relays, verify static voltage noise margins, combine gates into half/full binary adders, and implement a cross-coupled clocked D/SR flip-flop for 1-bit sequential memory per MIT 6.004 Computation Structures.',
    inputs: [
      makeResource('G-00103', '1', 'kit discrete MOSFETs/BJTs, resistors & breadboard', 'Matched switching transistors, 10 kOhm pull-up/down resistors, decoupling capacitors, and LED logic probes.', ['src-mit-ocw-6004-arrl'], 'high'),
      makeResource('G-00068', '5.0', 'V regulated DC logic supply', 'Clean current-limited 5 V or 3.3 V DC power rail.', ['src-mit-ocw-6004-arrl'], 'high'),
    ],
    outputs: [makeResource('G-00104', '1', 'verified binary adder & 1-bit memory circuit', 'Tested combinational logic + sequential flip-flop module demonstrating universal NAND computation.', ['src-mit-ocw-6004-arrl'], 'high')],
    tools: ['G-00067', 'G-00130'],
    steps: [
      makeStep('SA000001-s1', 'Build universal NAND gate and verify static digital voltage discipline',
        'Wire two series switching transistors with a pull-up resistor (or complementary CMOS pair) to implement a 2-input NAND gate, tie all unused inputs via pull resistors (never floating), place 0.1 µF decoupling capacitors across Vcc-GND, and verify all 4 truth-table combinations satisfy valid high (VOH) and low (VOL) voltage thresholds.',
        ['src-mit-ocw-6004-arrl'],
        {
          visual: aiClaim('Output LED/probe extinguishes sharply ONLY when both inputs A and B are driven cleanly high.', ['src-mit-ocw-6004-arrl'], 'high'),
          tactile: aiClaim('Transistors and pull-up resistors stay cold; warm components indicate direct Vcc-to-GND shoot-through short.', ['src-mit-ocw-6004-arrl'], 'high'),
        },
        [makeFailure('SA000001-f1', 'Medium', 'Logic output flickers erratically when a hand approaches the board.', 'Floating CMOS/MOSFET gate input picked up ambient 50/60 Hz electrostatic noise.', 'Tie every digital input cleanly to Vcc or GND through a pull-up/pull-down resistor or switch—never leave high-impedance inputs floating.', ['src-mit-ocw-6004-arrl'])]
      ),
      makeStep('SA000001-s2', 'Compose XOR + AND half/full adder and cross-coupled clocked latch',
        'Synthesize NOT, AND, OR, and XOR functions exclusively from NAND building blocks to assemble a 1-bit Full Adder (Sum = A ⊕ B ⊕ Cin; Cout = AB + Cin(A ⊕ B)), then cross-couple two NAND gates with a clean debounced clock enable to store 1 bit stably across clock cycles.',
        ['src-mit-ocw-6004-arrl'],
        {
          visual: aiClaim('All 8 input combinations of the Full Adder match the binary sum/carry truth table, and latched bit holds steady after removing data input.', ['src-mit-ocw-6004-arrl'], 'high'),
          auditory: unknownClaim('Solid-state transistor logic is silent; mechanical relay logic produces crisp relay clicks matching clock transitions.'),
        },
        [makeFailure('SA000001-f2', 'Medium', 'Flip-flop toggles unpredictably multiple times on one push-button press.', 'Mechanical switch contact bounce produced dozens of rapid voltage edges in a few milliseconds.', 'Add an RC Schmitt-trigger or cross-coupled SR debounce circuit on manual clock buttons.', ['src-mit-ocw-6004-arrl'])]
      ),
    ],
    safety: [
      'Use a current-limited bench or fused 5 V supply during prototyping so wiring mistakes cannot overheat breadboard tracks or burst electrolytic capacitors.',
    ],
    successCriteria: ['NAND gate truth table and voltage margins verified; Full Adder matches all 8 binary truth states; clocked flip-flop retains 0 and 1 states stably without bounce glitches.'],
    outputSpecification: 'Documented breadboard/PCB digital logic module implementing universal NAND, 1-bit Full Adder, and debounced 1-bit register.',
    dependencies: [],
  }),

  makeNode({
    id: 'SA000002',
    title: 'Emergency HF/VHF Radio & Resonant Half-Wave Dipole Tuning',
    epoch: 'Information',
    tags: ['Computing', 'Energy', 'Survival'],
    sources: ['src-mit-ocw-6004-arrl', 'src-osha-electrical'],
    summary: 'Construct and tune a field-expedient resonant half-wave wire dipole antenna (total length in feet ≈ 468 / f_MHz) fed with 50-ohm coaxial cable, verify Standing Wave Ratio (SWR < 2.0:1) at low power, and integrate battery power and lightning-arrestor safety per ARRL emergency practices.',
    inputs: [
      makeResource('G-00058', '1', '12V DC battery supply (13.8V nominal)', 'Clean high-current DC battery bank capable of supplying transceiver transmit peaks without voltage sag.', ['src-mit-ocw-6004-arrl'], 'high'),
    ],
    outputs: [makeResource('G-00105', '1', 'tuned HF/VHF field radio station', 'Resonant dipole antenna (<2:1 SWR) and battery-powered transceiver station.', ['src-mit-ocw-6004-arrl'], 'high')],
    tools: ['G-00105', 'G-00106', 'G-00067'],
    steps: [
      makeStep('SA000002-s1', 'Calculate and cut resonant half-wave dipole legs slightly long for trimming',
        'Calculate overall resonant half-wave length L_total (ft) = 468 / f_MHz (each leg L_leg = 234 / f_MHz, or ~71.3 / f_MHz meters per leg), cut two equal copper wire legs ~3–5% longer for tuning margin, solder cleanly to a center insulator/balun, and hoist ≥1/4–1/2 wavelength above ground clear of metal roofs and power lines.',
        ['src-mit-ocw-6004-arrl'],
        {
          visual: aiClaim('Both dipole legs hang symmetrically taut with weatherproof center feed and zero contact against conductive gutters or utility lines.', ['src-mit-ocw-6004-arrl'], 'high'),
          tactile: aiClaim('Coaxial PL-259/BNC connectors thread firmly tight without center-pin-to-shield whiskers.', ['src-mit-ocw-6004-arrl'], 'high'),
        },
        [makeFailure('SA000002-f1', 'High', 'High reflected power (>3:1 SWR) causes transmitter power foldback or final-amplifier damage.', 'Dipole legs are resonant far off-frequency, feedline shorted, or metal roof detuned the antenna severely.', 'Check coax center-to-shield open circuit with DMM, measure minimum SWR frequency with an analyzer/low-power SWR meter, and fold/trim both legs symmetrically.', ['src-mit-ocw-6004-arrl'])]
      ),
      makeStep('SA000002-s2', 'Sweep low-power SWR (<2:1), ground coax arrestor, and match propagation mode',
        'Transmit brief low-power test carriers into the SWR meter across the band edge-to-edge to confirm SWR ≤1.5:1–2.0:1 at target frequency, bond an inline coaxial lightning arrestor to an earth rod before indoor entry, and choose VHF line-of-sight elevated positioning vs HF NVIS (~1/4 wavelength height for regional skywave).',
        ['src-mit-ocw-6004-arrl', 'src-osha-electrical'],
        {
          auditory: aiClaim('Clean voice/CW audio modulation without RF hum or squealing feedback on monitor.', ['src-mit-ocw-6004-arrl'], 'medium'),
          olfactory: unknownClaim('No normal odor cue; burnt coax or choke core smell indicates excessive reflected power or faulty feedline.'),
        },
        [makeFailure('SA000002-f2', 'Medium', 'Transceiver shuts down mid-transmission even though battery reads 12.6 V at rest.', 'Thin or oxidized power leads dropped voltage below ~11 V under 10–20 A transmit draw.', 'Use heavy fused DC power leads directly to the battery terminals and clean all crimp lugs.', ['src-mit-ocw-6004-arrl'])]
      ),
    ],
    safety: [
      'CRITICAL ELECTROCUTION HAZARD: NEVER throw or erect wire antennas anywhere near overhead AC utility power lines—maintain clearance ≥2× maximum wire/mast height.',
      'Disconnect exterior coax feedlines and earth-ground equipment before approaching thunderstorms; do not touch bare antenna tips while transmitting (RF burns). Operate only on authorized frequencies/licenses or true life-safety emergencies per local law.',
    ],
    successCriteria: ['Coax shows zero shorts, antenna achieves ≤2.0:1 SWR across target operating channel, station transmits cleanly on battery power without voltage sag, and arrestor is earth-bonded.'],
    outputSpecification: 'Field-tuned dipole antenna and battery radio station with logged resonant frequency, leg lengths, height, and measured SWR.',
    dependencies: [{ nodeId: 'EB000002', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'SA000003',
    title: 'Microcontroller Environmental Sensing & NIST Two-Point Calibration',
    epoch: 'Information',
    tags: ['Computing', 'Tools', 'Energy'],
    sources: ['src-nist-fips180-tn1297-loc', 'src-mit-ocw-6004-arrl', 'src-nasa-workmanship-solder'],
    summary: 'Instrument physical engineering and replication trials using a low-power microcontroller, stable sensor interfaces, two-point physical reference calibration (0.0°C ice bath & boiling point / known masses), and explicit NIST TN 1297 uncertainty bounds logged cleanly to non-volatile storage.',
    inputs: [
      makeResource('G-00068', '3.3-5.0', 'V regulated DC logic power', 'Clean regulated supply powering MCU, ADC reference, and sensors.', ['src-doe-solar-pv'], 'high'),
    ],
    outputs: [makeResource('G-00107', '1', 'calibrated environmental data logger', 'Timestamped CSV/JSON measurement logger with verified calibration offset/slope and uncertainty budget.', ['src-nist-fips180-tn1297-loc'], 'high')],
    tools: ['G-00107', 'G-00108', 'G-00067'],
    steps: [
      makeStep('SA000003-s1', 'Perform two-point physical calibration (0.0°C ice slurry & ambient/boiling check)',
        'Submerge waterproof temperature probes in a well-stirred crushed-ice + distilled-water slurry (0.0°C reference) until readings stabilize, then measure an upper reference (altitude-corrected boiling water or calibrated reference thermometer), fitting linear offset/gain correction and recording both Type A repeatability variance and Type B sensor tolerance per NIST TN 1297.',
        ['src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Logged ice-bath time series settles flat within sensor resolution (±0.1–0.5°C) with no single-sample outlier spikes.', ['src-nist-fips180-tn1297-loc'], 'high'),
          tactile: aiClaim('Crushed ice slurry feels uniformly slushy with excess water drained just below ice tops so sensor touches 0.0°C equilibrium zone.', ['src-nist-fips180-tn1297-loc'], 'high'),
        },
        [makeFailure('SA000003-f1', 'Medium', 'Thermocouple readings drift by 5–15°C when ambient room temperature shifts.', 'Cold-junction compensation sensor was heated by nearby voltage regulators or lacked thermal coupling to thermocouple terminal block.', 'Mount cold-junction reference directly on the isothermal terminal block away from heat-dissipating power regulators.', ['src-nist-fips180-tn1297-loc'])]
      ),
      makeStep('SA000003-s2', 'Implement hardware watchdog, brownout protection, and flush-safe CSV/JSON logging',
        'Enable MCU brownout reset and watchdog timer so power glitches never freeze logging silently, sample and average oversampled readings with timestamps and ISO units, and flush/close SD or FRAM log files cleanly after each write.',
        ['src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Status LED heartbeat confirms periodic write-and-flush cycles without SD filesystem corruption across power-cycle tests.', ['src-nist-fips180-tn1297-loc'], 'high'),
          auditory: unknownClaim('Solid-state loggers operate silently unless an optional piezo error buzzer is attached.'),
        },
        [makeFailure('SA000003-f2', 'High', 'Log file appears 0 bytes or corrupted after sudden battery loss.', 'Buffered SD file handle was left open without periodic sync/flush or power failed mid-FAT write.', 'Buffer short blocks, flush/close files atomically per interval, and add a small supercapacitor or brownout interrupt to halt writes cleanly.', ['src-nist-fips180-tn1297-loc'])]
      ),
    ],
    safety: [
      'Ensure electrical isolation between high-temperature kiln/boiler probes or mains-powered heaters and low-voltage microcontroller ground planes; use sealed probes when calibrating in boiling water.',
    ],
    successCriteria: ['Two-point calibration curve lowers residual error within stated combined uncertainty (k=2), and power-loss cycling preserves prior flushed log records cleanly.'],
    outputSpecification: 'Calibrated microcontroller logger with documented offset/gain table, combined NIST TN 1297 uncertainty (±), and clean sample dataset.',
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
    sources: ['src-nist-fips180-tn1297-loc'],
    summary: 'Preserve human knowledge archives across decades and disconnected environments using Library of Congress open plain-text UTF-8/JSON formats, NIST FIPS 180-4 SHA-256 integrity manifests, 3-2-1 independent media diversity, and offline peer-to-peer mesh distribution.',
    inputs: [
      makeResource('G-00110', '1', 'plain-text UTF-8/JSON knowledge export & linked media', 'Unencrypted, self-describing UTF-8 JSON/Markdown/CSV/PNG archival bundle without proprietary binary lock-in.', ['src-nist-fips180-tn1297-loc'], 'high'),
    ],
    outputs: [makeResource('G-00110', '3', '3-2-1 SHA-256 verified archival replicas', 'Three independent copies across at least two distinct physical media types with verified FIPS 180-4 checksums.', ['src-nist-fips180-tn1297-loc'], 'high')],
    tools: ['G-00109'],
    steps: [
      makeStep('SB000001-s1', 'Normalize to open self-describing formats and generate FIPS 180-4 SHA-256 manifests',
        'Export knowledge records into open, documented, unencrypted UTF-8 JSON/Markdown/CSV alongside formal JSON Schema definitions (following Library of Congress format sustainability factors: disclosure, adoption, transparency, self-documentation), and compute cryptographic SHA-256 digests (FIPS 180-4) for every file in a signed/retained manifest.',
        ['src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Checksum verification tool outputs 100% OK match across every file in the manifest with zero unreadable filenames.', ['src-nist-fips180-tn1297-loc'], 'high'),
          tactile: unknownClaim('Silent digital bit-rot cannot be detected by human senses; always verify via cryptographic hash comparison.'),
        },
        [makeFailure('SB000001-f1', 'High', 'Archive becomes unreadable 10 years later due to proprietary app retirement or silent flash bit-rot.', 'Files relied on proprietary binary databases or sat unpowered on degrading flash NAND cells without checksums.', 'Store canonical knowledge in plain UTF-8 text + open standard schemas and periodically scrub SHA-256 hashes against independent replicas.', ['src-nist-fips180-tn1297-loc'])]
      ),
      makeStep('SB000001-s2', 'Replicate on 3-2-1 diverse media and serve over offline mesh / local Wi-Fi',
        'Maintain at least 3 copies on 2 distinct media types (e.g., mirrored SSD/HDD plus write-once archival inorganic optical M-DISC) with 1 off-site copy; deploy an offline peer-to-peer local Wi-Fi portal or LoRa/802.11s mesh node verifying SHA-256 manifests automatically on transfer.',
        ['src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Offline client devices resolve the local archive portal and complete SHA-256 verified sync with zero internet uplink.', ['src-nist-fips180-tn1297-loc'], 'high'),
          auditory: unknownClaim('No auditory cue indicates archival bit integrity; rely strictly on automated read-back and SHA-256 verification.'),
        },
        [makeFailure('SB000001-f2', 'Medium', 'Two backup drives fail simultaneously from one surge or local disaster.', 'All copies sat on the same desk or plugged into the same ungrounded USB/power hub.', 'Keep at least one archival replica physically detached off-site in a cool, dry, ESD/magnetic-safe container and run periodic restore drills.', ['src-nist-fips180-tn1297-loc'])]
      ),
    ],
    safety: [
      'Never encrypt long-term public-interest archives with single-person keys lacking documented key escrow/recovery—lost keys equal permanent data loss.',
      'Do not treat cloud-sync folders (such as OneDrive) or single flash drives as complete archival backups.',
    ],
    successCriteria: ['Archive passes full SHA-256 verification across 3-2-1 media copies and restores cleanly onto an air-gapped offline client machine.'],
    outputSpecification: 'Self-documented UTF-8 archive + JSON Schema + SHA256SUMS manifest replicated across diverse offline media.',
    dependencies: [],
  }),

  makeNode({
    id: 'SC000001',
    title: 'Von Neumann CPU Architecture: ALU, Registers & Fetch-Decode-Execute Cycle',
    epoch: 'Information',
    tags: ['Computing'],
    sources: ['src-mit-ocw-6004-arrl'],
    summary: 'Organize digital logic blocks into a stored-program Von Neumann processor comprising an Arithmetic Logic Unit (ALU), multi-bit register file, Program Counter (PC), instruction decoder, and finite-state control executing sequential Fetch-Decode-Execute cycles per MIT 6.004 Computation Structures.',
    inputs: [
      makeResource('G-00104', '1', 'set binary adders & clocked registers', 'Verified combinational logic and edge-triggered D-register modules.', ['src-mit-ocw-6004-arrl'], 'high'),
      makeResource('G-00068', '5.0', 'V regulated DC logic supply', 'Decoupled digital power rail with steppable manual/oscillator clock.', ['src-mit-ocw-6004-arrl'], 'high'),
    ],
    outputs: [makeResource('G-00129', '1', '4- or 8-bit educational CPU datapath', 'Single-stepped stored-program processor executing arithmetic, memory load/store, and conditional branch instructions.', ['src-mit-ocw-6004-arrl'], 'high')],
    tools: ['G-00130', 'G-00067'],
    steps: [
      makeStep('SC000001-s1', 'Connect ALU, register file, and Program Counter to shared tri-state/MUX buses',
        'Assemble an ALU capable of ADD, SUB (via two’s-complement inversion + carry-in), AND, and comparison flags (Zero/Carry/Negative); connect register outputs through multiplexers to ALU inputs and wire the Program Counter (PC) to increment (+1) or load a branch target address cleanly on rising clock edges.',
        ['src-mit-ocw-6004-arrl'],
        {
          visual: aiClaim('LED bus indicators show clean binary opcode, PC address, and ALU result updating strictly on clock edges without bus-contention dim LEDs.', ['src-mit-ocw-6004-arrl'], 'high'),
          tactile: aiClaim('IC packages or discrete stages stay cool; hot chips indicate two outputs fighting each other on a shared bus.', ['src-mit-ocw-6004-arrl'], 'high'),
        },
        [makeFailure('SC000001-f1', 'High', 'Bus contention overheats outputs and produces mid-voltage garbage logic levels.', 'Two tri-state drivers or register outputs enabled onto the shared data bus simultaneously.', 'Use strict one-hot control decode or multiplexer trees (preferred over tri-state buses) so at most one source ever drives a bus.', ['src-mit-ocw-6004-arrl'])]
      ),
      makeStep('SC000001-s2', 'Single-step Fetch-Decode-Execute cycles and verify setup/hold timing',
        'Load a minimal test program (e.g. counter loop with conditional branch) into ROM/RAM, step the clock manually while checking control signals across Fetch (IR ← Mem[PC]), Decode (control MUX select), and Execute/Writeback phases, and ensure combinational propagation delay settles safely before the next clock edge (setup-time discipline).',
        ['src-mit-ocw-6004-arrl'],
        {
          visual: aiClaim('Logic analyzer traces show stable data lines prior to every rising clock edge and deterministic branch loop execution.', ['src-mit-ocw-6004-arrl'], 'high'),
          auditory: unknownClaim('Electronic CPU stepping is silent unless relay-based or hooked to an audio clock monitor.'),
        },
        [makeFailure('SC000001-f2', 'Medium', 'Processor executes incorrect instruction after conditional jump or high clock frequency.', 'Combinational ALU/RAM path exceeded clock period (setup violation) or PC incremented mid-branch.', 'Lower clock speed while single-stepping with a logic analyzer and latch instruction/address registers strictly on verified clock edges.', ['src-mit-ocw-6004-arrl'])]
      ),
    ],
    safety: [
      'Ensure current limiting on the DC logic bench supply before powering multi-chip datapath builds to prevent bus-contention damage.',
    ],
    successCriteria: ['Processor reliably executes arithmetic, memory read/write, and conditional branch test loops across single-stepped and continuous clock runs.'],
    outputSpecification: 'Documented educational CPU ISA table, datapath schematic, and verified test-program execution trace.',
    dependencies: [{ nodeId: 'SA000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'SC000002',
    title: 'Embedded Serial Buses: UART, SPI, I2C Pull-Ups & CRC Integrity',
    epoch: 'Information',
    tags: ['Computing', 'Energy'],
    sources: ['src-mit-ocw-6004-arrl', 'src-nasa-workmanship-solder', 'src-nist-fips180-tn1297-loc'],
    summary: 'Interface sensors, displays, and microcontrollers reliably over UART, SPI, and I2C serial buses by matching logic voltage levels, sizing open-drain I2C pull-up resistors, keeping common ground references intact, and validating frames with CRC checksums.',
    inputs: [
      makeResource('G-00131', '1', 'matched serial interconnect & 2.2-10 kOhm pull-ups', 'Short shielded or twisted-pair bus wires with shared GND and voltage-level shifters when mixing 3.3 V and 5 V devices.', ['src-mit-ocw-6004-arrl'], 'high'),
      makeResource('G-00068', '3.3-5.0', 'V regulated logic supply', 'Clean decoupled supply shared or level-translated between controller and peripheral.', ['src-mit-ocw-6004-arrl'], 'high'),
    ],
    outputs: [makeResource('G-00131', '1', 'verified serial sensor/MCU link', 'Oscilloscope/logic-analyzer validated serial communication bus with CRC frame verification.', ['src-mit-ocw-6004-arrl'], 'high')],
    tools: ['G-00130', 'G-00115'],
    steps: [
      makeStep('SC000002-s1', 'Match voltage domains, verify TX-RX crossover, and size I2C pull-ups',
        'Confirm TX connects to RX (UART), MOSI→MOSI / MISO→MISO / SCLK→SCLK / unique CS per peripheral (SPI), and SDA/SCL share common pull-up resistors to Vcc (typically 2.2–4.7 kΩ at 400 kHz fast mode, 4.7–10 kΩ at 100 kHz standard mode) with a mandatory common GND wire and level shifter if mixing 3.3 V and 5 V logic.',
        ['src-mit-ocw-6004-arrl'],
        {
          visual: aiClaim('Oscilloscope shows crisp square rising edges on I2C SDA/SCL (rise time <300 ns for 400 kHz) and clean full-swing 3.3 V / 5 V pulses.', ['src-mit-ocw-6004-arrl'], 'high'),
          tactile: aiClaim('MCU GPIO pins remain cold; warm I/O pins warn of 5 V driving unprotected 3.3 V silicon or TX-to-TX contention.', ['src-mit-ocw-6004-arrl'], 'medium'),
        },
        [makeFailure('SC000002-f1', 'Medium', 'I2C bus hangs permanently or drops ACK bytes on longer wires.', 'Missing pull-up resistors, excessive wire capacitance (>400 pF) rounding clock edges, or slave holding SDA low after interrupted reset.', 'Install proper 2.2–4.7 kΩ pull-ups, keep I2C bus runs short (<0.5–1 m), and clock 9 SCL pulses on boot to release stuck slaves.', ['src-mit-ocw-6004-arrl'])]
      ),
      makeStep('SC000002-s2', 'Verify baud/clock mode and append CRC error-detection frames',
        'Match UART baud rate, parity, and stop bits (e.g., 115200 8N1) or SPI clock polarity/phase (CPOL/CPHA), capture sample transactions on a logic analyzer, and append CRC-8/CRC-16 frame checksums on multi-byte telemetry links so corrupted packets are rejected deterministically.',
        ['src-mit-ocw-6004-arrl', 'src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Protocol decoder parses valid device IDs, sensor payloads, and passing CRC checks continuously without framing errors.', ['src-mit-ocw-6004-arrl'], 'high'),
          auditory: unknownClaim('Serial data buses emit no audible cues during normal operation.'),
        },
        [makeFailure('SC000002-f2', 'Medium', 'UART prints garbled symbols or SPI returns bit-shifted values.', 'Baud rate clock mismatch (>2% drift) or wrong SPI CPOL/CPHA clock-edge sampling mode.', 'Inspect exact bit timing on an oscilloscope/logic analyzer and match crystal/baud divisor and SPI mode to datasheet.', ['src-mit-ocw-6004-arrl'])]
      ),
    ],
    safety: [
      'NEVER share unprotected serial wires directly with mains-referenced equipment; use optocouplers or galvanic digital isolators whenever bridging different power grounds.',
    ],
    successCriteria: ['Clean square-wave edges verified on oscilloscope/logic analyzer, zero voltage-domain violations, and 100% packet CRC validation across stress tests.'],
    outputSpecification: 'Verified embedded serial link specification documenting bus type, pull-up value, voltage level, baud/clock rate, and CRC polynomial.',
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
    sources: ['src-nist-fips186-5', 'src-nist-fips180-tn1297-loc'],
    summary: 'Generate Ed25519 asymmetric signing keypairs per NIST FIPS 186-5 to attach compact, deterministic 64-byte digital signatures to canonical knowledge revisions and SHA-256 manifests, proving cryptographic integrity without requiring central online servers.',
    inputs: [
      makeResource('G-00110', '1', 'canonical serialized record or SHA-256 manifest', 'Deterministic canonical UTF-8 payload or revision hash ready to sign.', ['src-nist-fips180-tn1297-loc', 'src-nist-fips186-5'], 'high'),
    ],
    outputs: [makeResource('G-00132', '1', 'Ed25519 public key & 64-byte detached signature', 'FIPS 186-5 verifiable signature bundle binding a canonical record revision to a cryptographic public key.', ['src-nist-fips186-5'], 'high')],
    tools: ['G-00109'],
    steps: [
      makeStep('SC000003-s1', 'Generate Ed25519 keypair from CSPRNG and canonicalize payload before signing',
        'Generate a 32-byte private seed from a hardware/OS cryptographically secure random number generator (CSPRNG), derive the corresponding 32-byte Ed25519 public key, and serialize the target knowledge record deterministically (sorted keys, UTF-8, or SHA-256 digest) so formatting whitespace changes never break signature verification.',
        ['src-nist-fips186-5', 'src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Public key fingerprint and deterministic signature verify identically across independent offline CLI implementations.', ['src-nist-fips186-5'], 'high'),
          tactile: unknownClaim('Cryptographic key strength and signature validity cannot be perceived physically; verify strictly via standards-compliant verification software.'),
        },
        [makeFailure('SC000003-f1', 'High', 'Valid signatures fail verification after JSON export/import roundtrip.', 'Object property order changed during serialization or line endings shifted between LF and CRLF.', 'Always canonicalize JSON (recursive sorted keys) or sign the exact immutable file bytes/SHA-256 digest.', ['src-nist-fips186-5', 'src-nist-fips180-tn1297-loc'])]
      ),
      makeStep('SC000003-s2', 'Verify detached signature independently and separate identity from authority',
        'Distribute the detached 64-byte Ed25519 signature alongside the public key and canonical payload; verify deterministically using any FIPS 186-5 compliant verifier, while clearly recording human qualification and authorization separately (a valid key proves key continuity, not scientific expertise).',
        ['src-nist-fips186-5'],
        {
          visual: aiClaim('Independent verifier returns valid signature confirmation; flipping even a single bit in the payload causes immediate rejection.', ['src-nist-fips186-5'], 'high'),
          auditory: unknownClaim('No auditory cue applies to digital signature verification.'),
        },
        [makeFailure('SC000003-f2', 'High', 'Private signing key lost permanently or compromised on shared device.', 'No encrypted offline key backup kept, or private key copied into public repository.', 'Store private keys solely in encrypted local keyrings/hardware tokens, keep an offline recovery sheet, and NEVER commit private keys to Git or JSON backups.', ['src-nist-fips186-5'])]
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
