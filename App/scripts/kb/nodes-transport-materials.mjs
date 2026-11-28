import { aiClaim, makeFailure, makeNode, makeResource, makeStep, unknownClaim } from './helpers.mjs';

export const TRANSPORT_MATERIALS_NODES = [
  // Transportation & Propulsion (4 nodes)
  makeNode({
    id: 'MC000001',
    title: 'Wheel, Axle, Plain Bearing & Low-Friction Cart Construction',
    epoch: 'Bronze Age',
    tags: ['Tools', 'Infrastructure', 'Materials'],
    sources: ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
    summary: 'Construct a load-bearing wheel-and-axle assembly replacing sliding ground drag with rolling wheel motion, sizing wheel diameter for terrain roughness, lubricating hub-journal plain bearings, and locking axial linchpins securely.',
    inputs: [
      makeResource('G-00070', '2-4', 'hardwood or steel-tired wheels & axle', 'Seasoned dense hardwood hubs/spokes (or solid laminated disks) paired with straight cylindrical axle journals.', ['src-usda-wood-handbook', 'src-openstax-simple-machines'], 'high'),
      makeResource('G-00071', '50-150', 'grams bearing grease or tallow', 'Viscous boundary lubricant applied to hub bore and axle journal before assembly.', ['src-openstax-simple-machines'], 'medium'),
    ],
    outputs: [makeResource('G-00070', '1', 'commissioned wheeled transport axle', 'Balanced, lubricated low-rolling-resistance cart chassis ready for freight hauling.', ['src-openstax-simple-machines'], 'high')],
    tools: ['G-00085', 'G-00118'],
    steps: [
      makeStep('MC000001-s1', 'Fit hub-to-axle clearance, bevel spoke shoulders, and apply bearing grease',
        'Machine or turn the wheel hub bore slightly larger than the axle journal (~0.5–1.5 mm radial clearance for wooden/plain-iron bushings so swelling never binds), pack the bore groove with tallow or mineral grease, and fit a flat iron/hardwood thrust washer against the inner shoulder.',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {
          tactile: aiClaim('Wheel spins smoothly by hand with zero binding or gritty dry scraping at the journal.', ['src-openstax-simple-machines'], 'high'),
          visual: aiClaim('Hub runs concentric to the axle without wobble ("dish" alignment) and grease film coats the full bearing contact zone.', ['src-usda-wood-handbook'], 'medium'),
        },
        [makeFailure('MC000001-f1', 'High', 'Wooden hub seizes or chars the axle during sustained hauling.', 'Insufficient hub clearance swelled tight from moisture or dry wood-on-wood friction overheated the journal.', 'Provide adequate clearance, line hubs with replaceable hardwood/bronze sleeves, and re-grease bearings periodically.', ['src-usda-wood-handbook'])]
      ),
      makeStep('MC000001-s2', 'Secure outer linchpins and balance payload directly over axle centerline',
        'Insert a split pin or tapered linchpin with flat outer thrust washer outside each hub so wheels cannot walk off on side-slopes, and position the cargo bed center of gravity slightly forward of a 2-wheel cart axle so tongue weight remains light and controllable without flipping backward.',
        ['src-openstax-simple-machines'],
        {
          kinesthetic: aiClaim('Loaded 2-wheel cart balances easily at the handles without lifting upward violently or crushing downward.', ['src-openstax-simple-machines'], 'high'),
          auditory: aiClaim('Quiet steady wheel rolling free of sharp metallic knocking at the hub pins.', ['src-openstax-simple-machines'], 'medium'),
        },
        [makeFailure('MC000001-f2', 'High', 'Wheel walks off axle mid-turn or axle snaps in bending.', 'Missing outer thrust washer/linchpin retention or excessive overhang between wheel hub and frame support bearing.', 'Keep chassis bearings close to wheel hubs to minimize axle bending moment and inspect linchpins before every trip.', ['src-openstax-simple-machines', 'src-usda-wood-handbook'])]
      ),
    ],
    safety: [
      'Chock wheels firmly whenever loading or unhitching carts on slopes; keep hands and feet clear of pinch points beneath heavy axles.',
    ],
    successCriteria: ['Wheels spin freely with minimal drag, axle deflection stays within elastic timber/steel limits under rated load, and linchpins remain locked across test turns.'],
    outputSpecification: 'Lubricated, retained wheel-and-axle cart chassis with documented axle span, wheel diameter, and static load rating.',
    dependencies: [{ nodeId: 'PC000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'MC000002',
    title: 'Timber Watercraft Hull Framing, Caulking & Hydrostatic Stability',
    epoch: 'Bronze Age',
    tags: ['Infrastructure', 'Materials', 'Tools'],
    sources: ['src-uscg-stability', 'src-usda-wood-handbook'],
    summary: 'Frame and plank a displacement small craft, caulk hull seams watertight with spun oakum and pine pitch, and evaluate Archimedes buoyancy, freeboard, and positive transverse metacentric height (GM > 0) per USCG vessel stability principles.',
    inputs: [
      makeResource('G-00072', '1', 'lot rot-resistant marine planking, oakum & pitch', 'Quarter-sawn white oak/cedar/larch planking, spun hemp/jute oakum caulking, and flexible pine pitch/tar.', ['src-usda-wood-handbook', 'src-uscg-stability'], 'high'),
      makeResource('G-00006', '1', 'keel & steam-bent/sawn hull ribs', 'Sound structural framing timber forming rigid transverse ribs and longitudinal keel.', ['src-usda-wood-handbook'], 'high'),
    ],
    outputs: [makeResource('G-00073', '1', 'watertight displacement timber boat hull', 'Caulked, floated displacement craft verified for watertight integrity and positive initial transverse stability.', ['src-uscg-stability'], 'high')],
    tools: ['G-00085', 'G-00038'],
    steps: [
      makeStep('MC000002-s1', 'Bevel hull seams, drive spun oakum, and seal with warm pitch',
        'Leave a slight V-shaped outer seam bevel between hull planks, drive twisted strands of oakum firmly into the seam with a caulking iron and mallet until springy-tight (without splitting plank edges), and pay warm flexible pine pitch over the oakum to seal against rot and water washout.',
        ['src-usda-wood-handbook', 'src-uscg-stability'],
        {
          auditory: aiClaim('Caulking iron emits a crisp, solid bounce sound when oakum is packed firmly rather than mushy bottoming out.', ['src-usda-wood-handbook'], 'medium'),
          visual: aiClaim('Continuous flush pitch bead fills every plank seam and garboard-keel joint smoothly without pinholes.', ['src-uscg-stability'], 'high'),
        },
        [makeFailure('MC000002-f1', 'High', 'Seams split planks or leak severely upon launching.', 'Dry timber planks swelled excessively after over-tight caulking or oakum was omitted/under-driven.', 'Allow moderate plank-swelling margin in dry wood, drive oakum evenly, and float-soak hull in shallow water before loading.', ['src-usda-wood-handbook'])]
      ),
      makeStep('MC000002-s2', 'Conduct shallow-water incline/freeboard test for positive Metacentric Height (GM)',
        'Float the unloaded and ballasted hull in calm waist-deep water; keep heavy ballast, cargo, and passengers low near the keel (lowering center of gravity G safely below transverse metacenter M so GM > 0), pump bilge water dry to eliminate destabilizing free-surface slosh, and confirm adequate remaining freeboard.',
        ['src-uscg-stability'],
        {
          kinesthetic: aiClaim('When gently heeled to one side and released in calm water, a stable hull springs back briskly upright (positive righting moment).', ['src-uscg-stability'], 'high'),
          visual: aiClaim('Adequate reserve freeboard remains above waterline along the full gunwale and interior bilge stays dry.', ['src-uscg-stability'], 'high'),
        },
        [makeFailure('MC000002-f2', 'High', 'Vessel rolls sluggishly or capsizes unexpectedly when passengers shift weight.', 'High cargo/passenger center of gravity eroded GM, narrow beam reduced metacentric radius, or sloshing bilge water created large free-surface effect.', 'Lower all weights onto floor timbers, install longitudinal bilge baffles/pumps, and never exceed safe freeboard load marks.', ['src-uscg-stability'])]
      ),
    ],
    safety: [
      'CRITICAL DROWNING HAZARD: Always conduct initial float and stability trials in calm shallow water with personal flotation devices (PFDs) worn by every person aboard, and add sealed positive-flotation chambers under seats so swamped hulls cannot sink.',
    ],
    successCriteria: ['Hull floats dry after plank swell-in, maintains positive righting arm when heeled in calm water, and preserves safe freeboard at rated payload.'],
    outputSpecification: 'Seaworthy displacement hull with documented beam, length, empty freeboard, and rated payload.',
    dependencies: [{ nodeId: 'PC000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'MC000003',
    title: 'Bicycle Mechanical Drivetrain, Gear Ratios & Spoked Wheel Truing',
    epoch: 'Industrial',
    tags: ['Tools', 'Infrastructure'],
    sources: ['src-openstax-simple-machines', 'src-army-tm9-243'],
    summary: 'Service and calibrate high-efficiency (~95%+) human-powered bicycle roller-chain drivetrains and tensioned wire-spoked wheels: check chain pitch elongation, calculate gear ratios, true lateral/radial rim runout symmetrically, and verify dual-brake stopping integrity.',
    inputs: [
      makeResource('G-00074', '1', 'bicycle roller-chain drivetrain & spoked wheelset', 'Clean roller chain (1/2" pitch), matched chainrings/cogs, brake cables/pads, and tensioned wire-spoked rim.', ['src-openstax-simple-machines'], 'high'),
      makeResource('G-00071', '10-20', 'mL light chain lubricant', 'Clean light machine or dry wax-based chain lubricant wiped free of excess surface grime.', ['src-openstax-simple-machines'], 'medium'),
    ],
    outputs: [makeResource('G-00074', '1', 'trued, tuned human-powered bicycle drivetrain', 'Efficient, non-skipping chain transmission and concentrically trued wheelset.', ['src-openstax-simple-machines'], 'high')],
    tools: ['G-00075', 'G-00118'],
    steps: [
      makeStep('MC000003-s1', 'Measure chain pitch elongation (<0.5–0.75%), clean, and align derailleur stops',
        'Measure 12 full chain links (nominal 12.00 inches / 304.8 mm) with a steel rule or gauge; replace chains before elongation exceeds 0.5–0.75% so worn rollers do not grind sprocket teeth into hooked profiles, set high/low derailleur limit screws so the chain cannot derail into spokes, and lubricate rollers lightly.',
        ['src-openstax-simple-machines', 'src-army-tm9-243'],
        {
          visual: aiClaim('Chain links seat smoothly into sprocket valleys without riding high on tooth tips; derailleur cage aligns squarely under smallest and largest cogs.', ['src-openstax-simple-machines'], 'high'),
          auditory: aiClaim('Pedaling produces a quiet whisper rather than rhythmic clicking or grinding against cage plates.', ['src-openstax-simple-machines'], 'high'),
        },
        [makeFailure('MC000003-f1', 'Medium', 'New chain skips violently under heavy pedal torque on middle rear cogs.', 'Previous chain was run past 1% elongation, wearing sprocket teeth into sloped ramps.', 'Replace worn rear cassette/freewheel alongside the new chain and check chain elongation regularly.', ['src-openstax-simple-machines'])]
      ),
      makeStep('MC000003-s2', 'True spoked rim incrementally with balanced spoke tension',
        'Mount wheel in a truing frame or inverted fork with rim feeler gauge, adjust spoke nipples in small quarter-turn increments across a 4–6 spoke fan (tightening opposite-side spokes while slightly loosening near-side spokes to correct lateral wobble without upsetting radial roundness), and stress-relieve spokes by squeezing parallel pairs firmly.',
        ['src-openstax-simple-machines'],
        {
          auditory: aiClaim('Plucking adjacent spokes on the same flange yields relatively uniform musical pitch (even tension), preventing fatigue snapping.', ['src-openstax-simple-machines'], 'high'),
          visual: aiClaim('Rim braking track clears feeler gauge within ~0.5 mm lateral and radial runout with zero pad rubbing.', ['src-openstax-simple-machines'], 'high'),
        },
        [makeFailure('MC000003-f2', 'High', 'Spokes snap repeatedly at hub J-bends or rim cracks at eyelets.', 'Grossly uneven spoke tension, overly loose spokes fatiguing under load cycles, or over-tensioned spokes exceeding rim rating.', 'Balance spoke tension evenly around each side, stress-relieve after truing, and verify rim brake clearances and pad toe-in.', ['src-openstax-simple-machines'])]
      ),
    ],
    safety: [
      'Test both front and rear brakes thoroughly at walking speed before riding in traffic; verify quick-release skewers or axle nuts are fully tightened and check tire sidewalls for bulges or dry rot.',
    ],
    successCriteria: ['Chain measures <0.5% elongation, shifts cleanly without dropping into spokes, rim runs true within ±0.5 mm with balanced spoke pitch, and brakes lock wheels smoothly on test.'],
    outputSpecification: 'Tuned bicycle transmission and trued wheelset with documented chain wear measurement and gear-ratio range.',
    dependencies: [],
  }),

  makeNode({
    id: 'MC000004',
    title: 'External-Combustion Heat Engines: Steam & Regenerative Stirling Cycles',
    epoch: 'Industrial',
    tags: ['Energy', 'Metallurgy', 'Tools'],
    sources: ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'],
    summary: 'Understand and assemble low-pressure external-combustion thermal converters governed by the Carnot thermal efficiency limit (η_max = 1 - Tc/Th), contrasting unpressurized/low-pressure regenerative Stirling engines with strictly relief-valve-protected boiler cycles.',
    inputs: [
      makeResource('G-00076', '1', 'regenerative Stirling or small boiler-piston assembly', 'Sealed air/helium Stirling displacer + power piston with wire-mesh regenerator and flywheel, or inspected boiler with calibrated relief valve.', ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'], 'high'),
      makeResource('G-00014', '1-3', 'kg clean heat-source fuel (or solar concentrator)', 'Sustained high-temperature heat input creating large ΔT = Th - Tc across the engine hot head and cold sink.', ['src-nasa-glenn-stirling'], 'medium'),
    ],
    outputs: [makeResource('G-00133', '1', 'continuous rotary mechanical drive shaft', 'Flywheel-smoothed rotary shaft power suitable for driving small generators or light pumps.', ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'], 'medium')],
    tools: ['G-00042', 'G-00118'],
    steps: [
      makeStep('MC000004-s1', 'Maximize hot/cold thermal gradient (ΔT) and verify regenerator & seal friction',
        'Before heating, spin the flywheel manually to confirm minimal seal drag and clean 90° phase offset between Stirling displacer and power piston; maximize hot-head heating while actively fin- or water-cooling the cold sink because Carnot maximum efficiency η = 1 - Tc/Th rises directly with Kelvin temperature separation.',
        ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'],
        {
          kinesthetic: aiClaim('Flywheel coasts freely for several revolutions on a light hand spin before slowing gently from air compression springiness.', ['src-nasa-glenn-stirling'], 'high'),
          tactile: aiClaim('Cold sink remains cool to warm while hot head reaches operating glow/heat without conductive thermal shorting between ends.', ['src-nasa-glenn-stirling'], 'high'),
        },
        [makeFailure('MC000004-f1', 'Medium', 'Stirling engine refuses to self-run despite hot flame.', 'Excessive piston drag, air leak past seals, missing 90° crank phase offset, or cold side heated up reducing Th/Tc ratio.', 'Eliminate binding, seal dead-space leaks, restore ~90° displacer lead, and enlarge cold-side radiator/water cooling.', ['src-nasa-glenn-stirling'])]
      ),
      makeStep('MC000004-s2', 'Hydrostatically test any steam vessel to 1.5–2× working pressure with redundant relief',
        'For any steam boiler system (never improvise closed pressure vessels from brittle cast iron or uninspected scrap tanks), fill completely with cold water (incompressible hydrostatic test) to 1.5–2× maximum working pressure to check seams safely without stored steam energy, and fit a tested spring-loaded pressure relief valve plus sight-glass low-water check.',
        ['src-openstax-heat-engines'],
        {
          visual: aiClaim('Gauge holds steady during cold water hydrostatic test with zero weeping seams; relief valve lifts cleanly at set pressure.', ['src-openstax-heat-engines'], 'high'),
          auditory: aiClaim('Sharp crisp steam feathering at relief valve seat confirms non-stuck safety vent.', ['src-openstax-heat-engines'], 'high'),
        },
        [makeFailure('MC000004-f2', 'High', 'Boiler crown sheet overheats or pressure vessel ruptures violently.', 'Low water exposed dry heated steel above water line, or corroded/plugged safety valve trapped runaway steam pressure.', 'Maintain visible water sight-glass levels strictly above firebox crown, test safety relief valves before every run, and prefer atmospheric/low-pressure Stirling engines where high pressure is unnecessary.', ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'])]
      ),
    ],
    safety: [
      'EXTREME EXPLOSION HAZARD (STEAM): Stored superheated pressurized water flashes violently to steam if a boiler ruptures. NEVER seal a heated boiler without certified pressure gauges, tested spring relief valves, and low-water monitoring; use unpressurized closed-air Stirling engines for educational builds.',
      'Guard spinning flywheels and hot exhaust shields against contact burns.',
    ],
    successCriteria: ['Engine runs smoothly at stable RPM across sustained ΔT; any steam vessel passes cold hydrostatic check and verified relief-valve lift prior to firing.'],
    outputSpecification: 'Documented Stirling or relief-protected steam converter with measured Th, Tc, RPM, and safety inspection log.',
    dependencies: [],
  }),

  // Basic Materials, Tools, Foundry & Precision Mechanics (7 nodes)
  makeNode({
    id: 'MD000001',
    title: 'Carbon Steel Heat Treatment: Quenching & Oxide-Color Tempering',
    epoch: 'Iron Age',
    tags: ['Metallurgy', 'Tools', 'Materials'],
    sources: ['src-navy-foundry-manual'],
    summary: 'Harden medium-to-high carbon tool steel (0.6–1.0% C) by normalizing, austenitizing past non-magnetic critical heat (~780–820°C), quenching rapidly to martensite, and tempering cleanly via surface oxide interference colors (~220–300°C) to balance hardness and toughness.',
    inputs: [
      makeResource('G-00077', '0.2-2', 'kg shaped 0.6–1.0% carbon tool steel', 'Forged or ground blade, chisel, or punch normalized and left slightly thick at thin edges (~1 mm) to avoid quench warping.', ['src-navy-foundry-manual'], 'high'),
      makeResource('G-00014', '3-8', 'kg lump charcoal', 'Clean reducing forge fuel heating steel evenly without severe decarburization.', ['src-navy-foundry-manual', 'src-fao-charcoal-41'], 'high'),
    ],
    outputs: [makeResource('G-00078', '0.2-2', 'kg hardened & tempered carbon-steel tool', 'Tough, edge-holding tempered martensite tool verified by file-bite and edge-flex testing.', ['src-navy-foundry-manual'], 'high')],
    tools: ['G-00036', 'G-00038', 'G-00042'],
    steps: [
      makeStep('MD000001-s1', 'Austenitize evenly past non-magnetic Curie point (~780–820°C) and quench edge-first',
        'Heat the steel slowly and uniformly in a deep charcoal bed until it reaches cherry-orange (~780–820°C) and loses attraction to a test magnet (confirming full austenitic soak without overheating bright yellow grain growth), then plunge swiftly straight edge-first into pre-warmed quench oil (~50–60°C, or water ONLY for shallow-hardening simple plain steels) agitating vertically (never side-to-side) until cool.',
        ['src-navy-foundry-manual'],
        {
          visual: aiClaim('Steel glows uniform even cherry red-orange without sparkler overheating; as-quenched scale flakes cleanly.', ['src-navy-foundry-manual'], 'high'),
          tactile: aiClaim('A sharp workshop file skates across properly quenched martensite without biting into the hardened surface.', ['src-navy-foundry-manual'], 'high'),
        },
        [makeFailure('MD000001-f1', 'High', 'Blade cracks ("tings") loudly in the quench or warps laterally.', 'Overheated grain size (>900°C), overly severe cold brine/water quench on alloy steel, or uneven side-to-side agitation during plunge.', 'Normalize at ~850°C air-cool beforehand, hold temperature just above non-magnetic, use warm oil quench for oil-hardening steels, and move strictly spine-to-edge.', ['src-navy-foundry-manual'])]
      ),
      makeStep('MD000001-s2', 'Polish bright and temper smoothly through straw (~230°C) to purple/blue (~280–300°C)',
        'Immediately after quenching (untouched glass-hard martensite can crack spontaneously if left untempered), sand one bevel bright shiny silver, and heat gently in an oven or over a warm steel block while watching oxide interference colors creep across the steel: stop at pale/dark straw (~220–245°C) for knives/drills or purple-blue (~275–300°C) for chisels, axes, and springs, then air-cool.',
        ['src-navy-foundry-manual'],
        {
          visual: aiClaim('Bright polished steel progresses predictably: pale straw (~220°C) → dark straw/brown (~245–260°C) → purple (~280°C) → cornflower blue (~300°C).', ['src-navy-foundry-manual'], 'high'),
          auditory: unknownClaim('No normal audible cue accompanies tempering; a sharp ping during quench indicates catastrophic martensite stress cracking.'),
        },
        [makeFailure('MD000001-f2', 'Medium', 'Edge chips brittlely in use or rolls over too soft.', 'Skipped tempering leaving brittle raw martensite, or heated past 320°C grey-blue erasing hardness.', 'Always temper promptly immediately after quench and match target oxide color (straw for cutting edges, purple/blue for impact chisels).', ['src-navy-foundry-manual'])]
      ),
    ],
    safety: [
      'CRITICAL QUENCH OIL FLASH-FIRE HAZARD: Plunging red-hot steel partially into shallow oil ignites surface oil flames! Keep a tight-fitting metal lid beside the oil tank to smother flare-ups instantly (NEVER throw water onto burning quench oil), wear leather apron/gloves and eye shield, and use tall deep oil tanks outdoors.',
    ],
    successCriteria: ['File skates on quenched martensite before temper; after oxide-color tempering, finished edge holds sharp keenness without chipping or rolling in controlled wood/brass test cuts.'],
    outputSpecification: 'Normalized, quenched, and tempered carbon-steel tool with logged steel grade, quench medium, and target temper temperature/color.',
    dependencies: [{ nodeId: 'MB000002', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'MD000002',
    title: 'Non-Ferrous Green-Sand Metal Casting (Bronze, Brass & Aluminum)',
    epoch: 'Bronze Age',
    tags: ['Metallurgy', 'Materials', 'Tools'],
    sources: ['src-navy-foundry-manual', 'src-copper-chalcolithic-tp'],
    summary: 'Mold and pour non-ferrous bronze, brass, or aluminum parts using moisture-tempered bentonite green sand in a two-part cope-and-drag flask with proper tapered sprue, runners, shrinkage risers, and strict bone-dry tool/mold moisture exclusion per the U.S. Navy Foundry Manual.',
    inputs: [
      makeResource('G-00079', '10-30', 'kg tempered bentonite green molding sand', 'Fine silica sand blended with ~6–10% bentonite clay and ~3–5% water passing the hand-squeeze fracture test.', ['src-navy-foundry-manual'], 'high'),
      makeResource('G-00080', '0.5-3', 'kg clean bronze or aluminum alloy stock', 'Clean known ingot/scrap alloy free of sealed hollow tubes or wet corrosion.', ['src-navy-foundry-manual'], 'high'),
      makeResource('G-00014', '3-10', 'kg charcoal or clean foundry fuel', 'High-heat crucible furnace fuel.', ['src-navy-foundry-manual', 'src-fao-charcoal-41'], 'high'),
    ],
    outputs: [makeResource('G-00081', '0.4-2.5', 'kg cast non-ferrous metal part', 'Dense, porosity-free metal casting ready for sprue removal and finish machining.', ['src-navy-foundry-manual'], 'high')],
    tools: ['G-00035', 'G-00036'],
    steps: [
      makeStep('MD000002-s1', 'Temper green sand, ram cope & drag around drafted pattern, and cut gating/risers',
        'Adjust green sand moisture (~3–5%) until a firmly squeezed fistful breaks cleanly into two sharp halves without crumbling dry or smearing muddy wet; dust parting powder on the tapered wooden pattern, ram drag and cope flasks firmly, vent top sand with a fine wire, and carve a tapered pouring sprue, runner, ingate, and feeding riser to supply liquid metal during solidification shrinkage.',
        ['src-navy-foundry-manual'],
        {
          tactile: aiClaim('Properly tempered green sand breaks cleanly on a two-finger bend test leaving a crisp handprint without sticky mud residue.', ['src-navy-foundry-manual'], 'high'),
          visual: aiClaim('Clean sharp mold cavity edges after pattern draw with zero loose sand crumbs in runners.', ['src-navy-foundry-manual'], 'high'),
        },
        [makeFailure('MD000002-f1', 'Medium', 'Casting shows rough sand washout, gas blowholes, or sunken shrinkage cavity.', 'Excess moisture (>6%) generated steam pockets, missing vents trapped air, or undersized riser froze before the thick casting boss.', 'Lower sand moisture to ~3–4%, pierce vent holes near top bosses, and enlarge feeding riser next to thick cross-sections.', ['src-navy-foundry-manual'])]
      ),
      makeStep('MD000002-s2', 'Melt clean alloy under cover, preheat skimmers bone-dry, and pour smoothly',
        'Pre-warm crucible, tongs, and skimmers thoroughly until completely bone-dry; melt aluminum (~660–720°C) or tin-bronze (~1050–1150°C) rapidly without overheating (excessive dwell time absorbs hydrogen gas causing pinholes), skim surface dross, and pour in one steady unbroken stream down the sprue until riser fills.',
        ['src-navy-foundry-manual'],
        {
          visual: aiClaim('Clean molten surface glows bright orange (bronze) or dull mirror-silver (aluminum) after dross skimming, and riser stays molten briefly after pour.', ['src-navy-foundry-manual'], 'high'),
          auditory: aiClaim('Quiet steady pour with soft vent-gas hiss rather than violent spitting/popping.', ['src-navy-foundry-manual'], 'high'),
        },
        [makeFailure('MD000002-f2', 'High', 'Cold shut seams or incomplete thin-section fill.', 'Metal cooled too far before pouring or sprue/gates were choked too small.', 'Pour steadily ~50–80°C above liquidus without hesitation and enlarge runner/ingate cross-sections.', ['src-navy-foundry-manual'])]
      ),
    ],
    safety: [
      'CRITICAL MOLTEN-METAL STEAM EXPLOSION HAZARD: A single drop of water trapped beneath molten aluminum or bronze flashes to 1600× steam volume, ejecting liquid metal violently! Pour ONLY over dry sand floors (never concrete, which spalls explosively), preheat every scrap piece and steel skimmer bone-dry, and wear aluminized/leather foundry leggings, apron, closed boots, gauntlets, and full face shield.',
      'Avoid melting brass or unknown galvanized scrap indoors due to toxic zinc-oxide metal-fume fever; work strictly outdoors upwind.',
    ],
    successCriteria: ['Fettled casting matches pattern dimensions without cold shuts, blowholes, or shrinkage voids when sectioned or machined.'],
    outputSpecification: 'Fettled non-ferrous sand casting with documented alloy type, sand moisture test, gating layout, and pour temperature.',
    dependencies: [{ nodeId: 'MB000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'MD000003',
    title: 'Manual Rope-and-Washer Water Pump & Sanitary Wellhead Installation',
    epoch: 'Industrial',
    tags: ['Infrastructure', 'Tools', 'Agriculture'],
    sources: ['src-rwsn-rope-pump', 'src-who-hwts-2011'],
    summary: 'Fabricate and install a low-cost manual rope-and-washer water pump (adapted for shallow to medium wells per RWSN/Skat guidelines) matching rising-main pipe diameter to lift depth, sealing a sanitary sloped concrete wellhead apron, and protecting the rope loop from contamination.',
    inputs: [
      makeResource('G-00086', '1', 'PVC rising main, UV-resistant piston rope & grooved drive wheel', 'Matched pipe diameter (e.g., 25–32 mm for 10–20 m head; 19–20 mm for 20–35 m head), molded rubber/PE piston washers, and bottom rope guide block.', ['src-rwsn-rope-pump'], 'high'),
      makeResource('G-00017', '1', 'sanitary sloped concrete/lime well apron & cover', 'Sealed well slab keeping surface runoff and dirty hands out of the well shaft.', ['src-rwsn-rope-pump', 'src-who-hwts-2011'], 'high'),
    ],
    outputs: [makeResource('G-00086', '1', 'operational manual rope pump wellhead', 'Sanitary hand-cranked rope-and-washer water-lifting pump capable of reliable community maintenance.', ['src-rwsn-rope-pump'], 'high')],
    tools: ['G-00085'],
    steps: [
      makeStep('MD000003-s1', 'Match rising-main pipe ID to pumping head and space piston washers cleanly',
        'Select rising-main pipe diameter based on static water depth so crank handle force stays comfortable for users (smaller pipe ID for deeper lifts), slip snug-fitting beveled washers (~1 mm clearance inside pipe) tied securely at ~1 m intervals along durable braided PP/PE rope, and anchor the smooth ceramic/PVC guide box below lowest seasonal water level.',
        ['src-rwsn-rope-pump'],
        {
          kinesthetic: aiClaim('Hand crank turns smoothly at steady cadence delivering continuous water column flow without harsh rope jerking.', ['src-rwsn-rope-pump'], 'high'),
          visual: aiClaim('Pistons enter the flared bottom guide smoothly and discharge steady water through the T-spout.', ['src-rwsn-rope-pump'], 'high'),
        },
        [makeFailure('MD000003-f1', 'Medium', 'Water drains back down rapidly or crank feels impossibly heavy.', 'Washers shrank/wore too loose (>2–3 mm gap) or rising-main pipe diameter was chosen too wide for well depth.', 'Replace worn washers to snug sliding fit or downsize pipe ID for deep wells.', ['src-rwsn-rope-pump'])]
      ),
      makeStep('MD000003-s2', 'Seal sanitary well cover, slope drainage apron, and enclose rope loop',
        'Pour a raised, outwardly sloped sanitary apron around the well casing with drainage channel away from the wellhead, fit a lockable hinged well cover with tight pulley housing shield so dust/birds/dirty hands never touch the wet return rope, and tension the drive pulley cleanly.',
        ['src-rwsn-rope-pump', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Spilled pump water drains rapidly away down the sloped apron with zero puddles pooling near the well casing.', ['src-rwsn-rope-pump'], 'high'),
          auditory: unknownClaim('No auditory cue indicates sanitary seal integrity; inspect apron slopes and cover gaskets visually.'),
        },
        [makeFailure('MD000003-f2', 'High', 'Well water becomes bacteriologically contaminated shortly after installation.', 'Open unshielded well top or flat apron allowed muddy surface runoff and animal waste to wash straight into the aquifer.', 'Seal casing top completely, slope concrete apron ≥2% outward, and shield the rope path inside a closed cover box.', ['src-rwsn-rope-pump', 'src-who-hwts-2011'])]
      ),
    ],
    safety: [
      'NEVER enter a dug well shaft without forced fresh-air ventilation and gas testing—CO2 and stagnant methane/H2S accumulate silently at well bottoms.',
      'Equip the crank handle with a non-reversing pawl or smooth slip grip so sudden handle release under full water column load cannot spin backward and strike the operator.',
    ],
    successCriteria: ['Pump primes within 1–2 wheel turns, delivers steady rated liters/min with light crank torque, and wellhead apron drains cleanly away from a sealed cover.'],
    outputSpecification: 'Installed rope-and-washer pump with logged well depth, pipe diameter, piston spacing, and sanitary wellhead checklist.',
    dependencies: [],
  }),

  makeNode({
    id: 'ME000001',
    title: 'Spur Gear Trains, V-Belt Drives, Speed Reduction & Torque Transmission',
    epoch: 'Industrial',
    tags: ['Tools', 'Energy', 'Infrastructure'],
    sources: ['src-openstax-simple-machines', 'src-doe-motors-sourcebook'],
    summary: 'Design and align rotary mechanical power transmissions using meshed spur gears and tensioned V-belt pulleys to trade angular speed (ω) for output torque (τ_out = τ_in · N_out / N_in · η) while controlling shaft alignment, backlash, and protective guarding.',
    inputs: [
      makeResource('G-00117', '1', 'matched gearset or V-belt & pulley pair', 'Identical-pitch/module spur gears or matched belt-section sheaves with keyed steel shafts and pillow-block bearings.', ['src-openstax-simple-machines', 'src-doe-motors-sourcebook'], 'high'),
    ],
    outputs: [makeResource('G-00133', '1', 'aligned speed-reduction mechanical drivetrain', 'Guarded rotary drive delivering stepped-down RPM and multiplied shaft torque cleanly.', ['src-openstax-simple-machines'], 'high')],
    tools: ['G-00118', 'G-00085'],
    steps: [
      makeStep('ME000001-s1', 'Calculate gear/pulley ratio, align shaft parallelism, and set gear backlash / belt tension',
        'Verify transmission ratio R = N_driven / N_driver (or D_driven / D_driver), mount pillow blocks rigidly so driver and driven shafts sit strictly parallel, leave slight working backlash (~0.05–0.15 mm feeler check on spur gears) so thermal expansion cannot jam teeth, or tension V-belts to ~1.5% span deflection under firm thumb press.',
        ['src-openstax-simple-machines', 'src-doe-motors-sourcebook'],
        {
          visual: aiClaim('Straightedge laid across pulley faces touches all four rim edges squarely with zero angular twist.', ['src-doe-motors-sourcebook'], 'high'),
          auditory: aiClaim('Properly meshed gears and aligned belts run smoothly without high-pitched whine, chattering, or belt squeal.', ['src-doe-motors-sourcebook'], 'high'),
        },
        [makeFailure('ME000001-f1', 'High', 'Bearings overheat and belt edges fray rapidly.', 'Misaligned pulleys or grossly over-tensioned V-belts imposed massive radial side-load onto motor/shaft bearings.', 'Align pulleys with a straightedge/laser, tension belts just enough to prevent startup slip, and use double/cogged belts rather than over-tightening a single worn belt.', ['src-doe-motors-sourcebook'])]
      ),
      makeStep('ME000001-s2', 'Secure shaft keys, lubricate gear mesh, and enclose rotating nip points',
        'Fit snug square steel keys into shaft keyways with thread-locked setscrews over key flats, lubricate open/enclosed gear teeth appropriately, and bolt rigid sheet-metal or mesh guards around every belt, pulley, and gear nip point before applying power.',
        ['src-doe-motors-sourcebook', 'src-osha-electrical'],
        {
          tactile: aiClaim('Bearing housings stay cool-to-warm after 30 minutes of rated run with no axial shaft play.', ['src-doe-motors-sourcebook'], 'high'),
          olfactory: aiClaim('Hot rubber odor indicates slipping under-tensioned V-belt or jammed driven load—shut down and lockout before inspecting.', ['src-doe-motors-sourcebook'], 'high'),
        },
        [makeFailure('ME000001-f2', 'High', 'Pulley spins free on shaft or key shears under shock torque.', 'Loose setscrews, oversized keyway clearance, or missing soft-start/shear-pin protection.', 'Fit precision-sized keys verified with calipers and seat hardened setscrews cleanly onto shaft flats.', ['src-doe-motors-sourcebook'])]
      ),
    ],
    safety: [
      'CRITICAL ENTANGLEMENT HAZARD: Exposed rotating belts, chains, keys, and gear teeth amputate fingers and pull loose sleeves/hair instantly. NEVER operate any rotary drive without rigid full-enclosure guarding installed and power locked out during inspection.',
    ],
    successCriteria: ['Shafts run parallel within alignment gauge, belt deflection and gear backlash fall within spec, zero slipping or hot bearings occur over 30-min load test, and full guards are bolted in place.'],
    outputSpecification: 'Guarded mechanical power transmission with logged ratio, shaft center distance, belt tension/backlash, and bearing temperature.',
    dependencies: [{ nodeId: 'MA000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'ME000002',
    title: 'Precision Metrology: Vernier Calipers, Micrometers & Uncertainty (TM 9-243)',
    epoch: 'Industrial',
    tags: ['Tools', 'Materials'],
    sources: ['src-army-tm9-243', 'src-nist-fips180-tn1297-loc'],
    summary: 'Measure machined and fabricated components accurately to 0.02–0.01 mm using vernier calipers and outside micrometers per Joint-Service TM 9-243, including anvil zeroing, ratchet-thimble constant pressure, parallax avoidance, and NIST TN 1297 Type A/B uncertainty recording.',
    inputs: [
      makeResource('G-00134', '1', 'clean deburred mechanical workpiece', 'Deburred, wiped metal/polymer/ceramic test specimen equilibrated to room temperature (~20°C).', ['src-army-tm9-243'], 'high'),
    ],
    outputs: [makeResource('G-00134', '1', 'dimensionally certified part & inspection log', 'Part verified against drawing tolerances with recorded mean measurement and uncertainty (±).', ['src-army-tm9-243', 'src-nist-fips180-tn1297-loc'], 'high')],
    tools: ['G-00118', 'G-00108'],
    steps: [
      makeStep('ME000002-s1', 'Wipe anvils clean, verify zero reading, and measure squarely with ratchet stop',
        'Clean both workpiece and instrument jaws/anvils with lint-free cloth (never trap grit on micrometer faces), close micrometer gently using ONLY the friction/ratchet thimble (3 clicks) to verify exact 0.00 mm zero alignment (or gauge-block check), then align jaws squarely perpendicular to the part axis without cocking or forcing.',
        ['src-army-tm9-243'],
        {
          auditory: aiClaim('Micrometer ratchet thimble produces 2–3 uniform soft clicks guaranteeing repeatable light contact force (~5–10 N).', ['src-army-tm9-243'], 'high'),
          tactile: aiClaim('Caliper jaws seat flat across cylinder diameters with minimal thumb drag—forcing jaws springs the beam and reads undersized.', ['src-army-tm9-243'], 'high'),
        },
        [makeFailure('ME000002-f1', 'Medium', 'Repeated measurements on the same shaft differ by 0.05–0.20 mm.', 'Cranking the micrometer barrel directly instead of the ratchet thimble compressed the frame/part, or caliper jaws were tilted obliquely across the shaft.', 'Always use the ratchet thimble at uniform 3-click torque and rock cylindrical measurements gently to find true perpendicular minimum/diameter.', ['src-army-tm9-243'])]
      ),
      makeStep('ME000002-s2', 'Read vernier/thimble divisions straight-on and log NIST TN 1297 uncertainty',
        'Read main sleeve scale plus aligned vernier/thimble division looking strictly perpendicular to avoid parallax error, take ≥3 independent measurements across orientations (detecting out-of-roundness/taper), and report mean ± combined standard uncertainty (Type A repeatability + Type B instrument accuracy) per NIST TN 1297.',
        ['src-army-tm9-243', 'src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Vernier graduation line aligns crisply with main beam line when viewed straight-on under good diffuse lighting.', ['src-army-tm9-243'], 'high'),
          olfactory: unknownClaim('No olfactory cue applies to mechanical dimensional metrology.'),
        },
        [makeFailure('ME000002-f2', 'Medium', '0.50 mm or 0.025 in reading error on outside micrometer.', 'Miscounting half-millimeter (0.5 mm) or 0.025 in sleeve subdivisions exposed just beside the thimble edge.', 'Count whole millimeters first, confirm whether the 0.5 mm lower mark is clearly visible before adding the thimble reading, and double-check against a second pass.', ['src-army-tm9-243'])]
      ),
    ],
    safety: [
      'NEVER measure a rotating workpiece in a running lathe or drill press—stop and lock out the spindle completely first.',
      'Wipe measuring faces with light rust-preventive oil after use and store micrometers with anvils slightly cracked open (never locked tight) to prevent thermal stress distortion.',
    ],
    successCriteria: ['Zero-check verified against reference standard, ≥3 repeated readings agree within instrument resolution, and out-of-roundness plus NIST TN 1297 uncertainty are documented.'],
    outputSpecification: 'Inspection report listing instrument resolution, zero offset, 3-point readings, mean dimension, and expanded uncertainty.',
    dependencies: [],
  }),

  makeNode({
    id: 'PC000002',
    title: 'Monolithic Rammed Earth & Adobe Earthen Wall Construction',
    epoch: 'Neolithic',
    tags: ['Infrastructure', 'Materials'],
    sources: ['src-nm-earthen-code', 'src-rye-pottery-smithsonian'],
    summary: 'Select and moisture-condition subsoil mixes (~15–25% clay, ~75–85% graded sand/gravel) to construct monolithic compacted rammed earth or cured adobe masonry walls atop moisture-breaking masonry stem walls under protective roof eaves per 14.7.4 NMAC earthen building standards.',
    inputs: [
      makeResource('G-00082', '500-2000', 'kg graded clay-sand-gravel earthen mix', 'Subsoil tested free of organic topsoil humus, balanced with coarse sand/aggregate to prevent excessive drying shrinkage.', ['src-nm-earthen-code'], 'high'),
      makeResource('G-00022', '40-150', 'liters clean water (optimum ~8–11% moisture)', 'Controlled moisture added incrementally until passing the drop-ball compaction test.', ['src-nm-earthen-code'], 'high'),
    ],
    outputs: [makeResource('G-00084', '1', 'compacted earthen wall section', 'Dense, crack-resistant earthen thermal-mass wall elevated on a waterproof masonry stem foundation.', ['src-nm-earthen-code'], 'high')],
    tools: ['G-00083'],
    steps: [
      makeStep('PC000002-s1', 'Evaluate soil clay-sand ratio and verify optimum compaction moisture (drop-ball test)',
        'Use clean inorganic subsoil (free of roots/humus) blended with sharp sand/fine gravel (~15–25% clay binder); wet incrementally until a tightly squeezed fist-sized ball holds shape cleanly without wetting your palm and shatters into 3–5 firm chunks (not flattening muddy or dusting dry) when dropped from waist height onto hard ground.',
        ['src-nm-earthen-code'],
        {
          tactile: aiClaim('Optimum-moisture rammed earth feels barely damp like crumbly brown sugar, leaving palms clean rather than muddy.', ['src-nm-earthen-code'], 'high'),
          visual: aiClaim('Dropped test ball breaks cleanly into a few cohesive lumps instead of flattening like wet mud or exploding into dry powder.', ['src-nm-earthen-code'], 'high'),
        },
        [makeFailure('PC000002-f1', 'High', 'Wall develops wide vertical shrinkage cracks or soft crumbly layers.', 'Too much clay (>30%) and excess water caused drying shrinkage, or lifts were too dry to bond.', 'Test sample blocks first, cut overly fat clay with coarse sand/gravel, and keep rammed moisture strictly at optimum drop-ball consistency.', ['src-nm-earthen-code'])]
      ),
      makeStep('PC000002-s2', 'Build capillary-break masonry stem wall, compact 10–15 cm lifts, and top with bond beam',
        'Construct a stone/concrete foundation stem wall rising at least 15–30 cm above finished grade with a damp-proof membrane so groundwater cannot wick into earthen walls; inside rigidly braced formwork, tamp loose ~15 cm lifts down to ~9–10 cm until tampers ring solidly, and finish top courses with a continuous structural bond beam under wide overhanging roof eaves ("good boots and a good hat").',
        ['src-nm-earthen-code'],
        {
          auditory: aiClaim('Lift compaction is complete when repeated tamper strikes shift from a dull thud to a sharp crisp solid ring.', ['src-nm-earthen-code'], 'high'),
          olfactory: unknownClaim('Clean inorganic subsoil has mild damp mineral scent; foul organic odor indicates unsuitable topsoil that will rot and settle.'),
        },
        [makeFailure('PC000002-f2', 'High', 'Wall base erodes ("caving") from rain splashback or fails under seismic lateral shake.', 'Missing raised masonry stem wall/wide eaves, or unreinforced tall wall without continuous top bond beam.', 'Always build raised waterproof stem walls ("boots"), generous roof eaves ("hat"), breathable lime plaster if exposed, and engineer bond beams per local seismic code (14.7.4 NMAC).', ['src-nm-earthen-code'])]
      ),
    ],
    safety: [
      'CRITICAL STRUCTURAL & SEISMIC SAFETY: Unreinforced earthen walls have low tensile strength and are hazardous in earthquake zones without engineered bond beams, buttressing, and height-to-thickness limits per 14.7.4 NMAC or local structural engineers.',
      'Brace tall formwork securely against outward blowout during mechanical tamping.',
    ],
    successCriteria: ['Test lifts ring solid on final tamp, cured wall exhibits negligible shrinkage cracking, sits on a dry elevated stem wall, and meets code thickness/height/bond-beam geometry.'],
    outputSpecification: 'Monolithic compacted earthen wall section with logged soil ratio, drop-ball moisture test, stem height, and bond-beam detail.',
    dependencies: [{ nodeId: 'PD000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'PC000003',
    title: 'Hand-Tool Timber Joinery & 25–30° Chisel Edge Sharpening',
    epoch: 'Iron Age',
    tags: ['Tools', 'Materials', 'Infrastructure'],
    sources: ['src-usda-wood-handbook', 'src-army-tm9-243'],
    summary: 'Hone steel woodworking chisels and plane irons to a keen 25–30° bevel across graded stones until a uniform burr forms and strops off, then lay out and pare crisp load-bearing mortise-and-tenon timber joints aligned with wood grain.',
    inputs: [
      makeResource('G-00006', '2', 'seasoned straight-grained timber members', 'Kiln- or air-seasoned lumber (~8–12% indoor / <18% outdoor MC) squared and surfaced flat.', ['src-usda-wood-handbook'], 'high'),
    ],
    outputs: [makeResource('G-00006', '1', 'fitted mortise-and-tenon structural timber joint', 'Tight-shouldered interlocking wood joint aligned parallel to grain without split cheeks.', ['src-usda-wood-handbook'], 'high')],
    tools: ['G-00085', 'G-00118'],
    steps: [
      makeStep('PC000003-s1', 'Flatten chisel back, grind 25° primary bevel, and hone 30° micro-bevel until uniform burr',
        'Polish the back face near the cutting edge dead-flat on fine abrasive stone first, hone the beveled face consistently at 25–30° on medium then fine stones until a continuous microscopic wire burr is felt along the entire back edge, then strop the back flat on fine stone/leather until the burr detaches cleanly leaving a mirror edge.',
        ['src-army-tm9-243', 'src-usda-wood-handbook'],
        {
          tactile: aiClaim('Fingertip swept lightly away from the back edge detects a tiny uniform burr wire across 100% of width prior to stropping; after stropping, edge feels silky-keen and catches lightly on a thumbnail test without slipping.', ['src-army-tm9-243'], 'high'),
          visual: aiClaim('Bevel shows an even mirror band across the entire edge with zero bright flat spot reflecting overhead light.', ['src-army-tm9-243'], 'high'),
        },
        [makeFailure('PC000003-f1', 'Medium', 'Chisel skates over wood fibers or crushes end-grain instead of shearing.', 'Rounded rocked honing angle ("belly" on bevel) or remaining wire burr folded over.', 'Maintain steady wrist lock (or honing guide), flatten back dead-flat, and alternate light finishing strokes until burr snaps off cleanly.', ['src-army-tm9-243'])]
      ),
      makeStep('PC000003-s2', 'Knife-mark shoulders, saw waste, and pare crisp mortise-and-tenon fit',
        'Scribe joint shoulders cleanly around all four faces with a marking knife (severing surface fibers), saw slightly proud of gauge lines on the waste side, chop mortise cleanly to ~1/3 beam thickness, and pare tenon cheeks flat until joint seats snug by firm hand/mallet pressure without forcing mortise cheeks apart.',
        ['src-usda-wood-handbook'],
        {
          kinesthetic: aiClaim('Tenon slides smoothly home under firm hand or light wooden-mallet taps without splitting the mortise cheek.', ['src-usda-wood-handbook'], 'high'),
          auditory: unknownClaim('No diagnostic auditory cue beyond crisp paring whisper of keen steel cleanly slicing dry end-grain.'),
        },
        [makeFailure('PC000003-f2', 'Medium', 'Mortise cheek splits outward when assembling or tenon loosens seasonally.', 'Over-tight forced tenon wedged cross-grain, or green wood shrank across tangential grain.', 'Trim tenon cheeks for sliding snug hand-fit, orient tenon grain lengthwise, and drawbore/pin cleanly with seasoned pegs.', ['src-usda-wood-handbook'])]
      ),
    ],
    safety: [
      'CRITICAL CUTTING SAFETY: Keep BOTH hands behind the chisel cutting edge at all times; clamp the workpiece securely in a vise or bench hooks rather than holding small stock by hand.',
    ],
    successCriteria: ['Honed chisel shaves dry end-grain pine/oak cleanly without tearing fibers; finished mortise-and-tenon joint closes flush at all four shoulders with zero wobble.'],
    outputSpecification: 'Fitted mortise-and-tenon timber joint and honed 25–30° chisel verified on end-grain test cuts.',
    dependencies: [{ nodeId: 'PC000001', type: 'prerequisite', version: null }],
  }),

  // Applied Chemistry & Food Preservation (7 nodes)
  makeNode({
    id: 'CC000001',
    title: 'Wood-Ash Potash Lye Leaching & Cold-Process Soap Saponification',
    epoch: 'Iron Age',
    tags: ['Chemical', 'Materials', 'Survival'],
    sources: ['src-openstax-orgchem-soap', 'src-usgs-mcs-clays-lime'],
    summary: 'Leach potassium carbonate (K2CO3) from clean hardwood ash using soft rainwater (optionally causticizing with slaked lime to KOH), then react stoichiometrically with filtered fats/oils via base-promoted saponification to produce mild, cured fatty-acid salt soap.',
    inputs: [
      makeResource('G-00087', '2-5', 'kg clean white hardwood ash + soft rainwater', 'Fine white ash from uncontaminated hardwood (never treated/painted wood), leached into amber alkali lye.', ['src-openstax-orgchem-soap'], 'medium'),
      makeResource('G-00088', '0.5-1.5', 'kg clean plant oil or rendered tallow', 'Filtered triglyceride oil/fat free of salt, burned food bits, or rancidity.', ['src-openstax-orgchem-soap'], 'high'),
    ],
    outputs: [makeResource('G-00089', '0.7-2.0', 'kg cured soap', 'Fully saponified, excess-alkali-free soap bars/paste cured for safe skin and sanitation washing.', ['src-openstax-orgchem-soap'], 'medium')],
    tools: [],
    steps: [
      makeStep('CC000001-s1', 'Leach hardwood ash with soft water and concentrate / causticize lye',
        'Pack clean white hardwood ash over a straw-and-sand filter bed inside an alkali-resistant wooden/stainless/HDPE barrel, percolate soft rainwater slowly until dark amber potash solution drains, and boil down in stainless/cast-iron (NEVER aluminum, which dissolves violently generating H2 gas!) until a fresh raw egg floats ~2 cm above surface (or titrate/check specific gravity), optionally reacting with slaked lime Ca(OH)2 to convert K2CO3 into stronger KOH.',
        ['src-openstax-orgchem-soap', 'src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Filtered lye runs clear tea-amber free of suspended soot; egg/hydrometer float confirms high dissolved carbonate/hydroxide density.', ['src-openstax-orgchem-soap'], 'medium'),
          tactile: aiClaim('Caution—only test diluted trace with gloved awareness: alkali feels distinctly slippery because it saponifies skin oils instantly (rinse immediately with plenty of clean water if touched!).', ['src-openstax-orgchem-soap'], 'high'),
        },
        [makeFailure('CC000001-f1', 'High', 'Aluminum pot corrodes rapidly emitting flammable hydrogen gas, or lye stays too weak to saponify.', 'Aluminum reacts vigorously with strong alkali; or coal/softwood ash or hard mineral water prevented potassium carbonate concentration.', 'Use ONLY stainless steel, cast iron, glass, or HDPE containers with pure hardwood ash and soft rainwater.', ['src-openstax-orgchem-soap'])]
      ),
      makeStep('CC000001-s2', 'Saponify warm oils to trace and cure 4–6 weeks until safe neutral pH (~9–10)',
        'Blend warm melted fats (~40–50°C) slowly into measured alkali lye (keeping ~5% excess fat "superfat" margin when using standardized NaOH/KOH ratios) while stirring steadily until emulsion thickens to pudding-like "trace"; pour into molds, insulate 24–48 hours for gel saponification, slice, and cure in open air 4–6 weeks checking pH before skin use.',
        ['src-openstax-orgchem-soap'],
        {
          visual: aiClaim('Stirred batter leaves a distinct surface ribbon ("trace") for 2–3 seconds before settling back flat.', ['src-openstax-orgchem-soap'], 'high'),
          olfactory: aiClaim('Sharp harsh lye odor fades into mild clean fat-soap scent as cure completes.', ['src-openstax-orgchem-soap'], 'medium'),
        },
        [makeFailure('CC000001-f2', 'High', 'Finished soap separates into greasy oil and caustic wet pockets ("lye-heavy" burn hazard).', 'Inaccurate alkali-to-fat stoichiometry or incomplete mixing allowed phases to separate before saponification locked emulsion.', 'Mix thoroughly to stable trace, maintain gentle warmth during gel phase, and verify cured pH (~9–10.5 via pH strip); never use caustic pH >12 soap on skin—re-batch with extra oil or reserve strictly for scrubbing.', ['src-openstax-orgchem-soap'])]
      ),
    ],
    safety: [
      'CRITICAL CHEMICAL BURN & BLINDNESS HAZARD: Concentrated potash/NaOH lye destroys corneal eye tissue within seconds and reacts exothermically with water. Wear sealed chemical splash goggles, nitrile/neoprene gloves, and long sleeves; ALWAYS add lye slowly to water (never water onto dry lye) and flush skin/eyes immediately with copious clean running water for 15+ minutes if splashed.',
      'NEVER use aluminum pots, spoons, or foil anywhere near alkaline lye.',
    ],
    successCriteria: ['Batter reaches smooth unbroken trace without separation; cured soap lathers cleanly with water and tests within mild soap pH (~9–10.5) without caustic skin irritation.'],
    outputSpecification: 'Cured soap batch with recorded fat type, alkali preparation method, cure duration, and final pH test.',
    dependencies: [{ nodeId: 'CA000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'CC000002',
    title: 'Simple & Fractional Thermal Distillation for Water & Separation',
    epoch: 'Industrial',
    tags: ['Chemical', 'Energy', 'Survival'],
    sources: ['src-who-hwts-2011', 'src-openstax-chem-batteries', 'src-nist-fips180-tn1297-loc'],
    summary: 'Separate volatile liquids or purify water from non-volatile salts, heavy metals, and pathogens via controlled boiling vaporization and counter-flow condensation using boiling chips, atmospheric venting, and strict ignition exclusion for organic distillates.',
    inputs: [
      makeResource('G-00022', '1-10', 'liters impure feed water (or aqueous mixture)', 'Brackish, salty, or mineral-laden feed liquid free of volatile toxic solvents when producing drinking water.', ['src-who-hwts-2011'], 'high'),
    ],
    outputs: [makeResource('G-00091', '0.7-8', 'liters condensed distillate', 'Low-TDS vapor-condensed distillate collected cleanly without carryover splash.', ['src-who-hwts-2011'], 'high')],
    tools: ['G-00090', 'G-00042'],
    steps: [
      makeStep('CC000002-s1', 'Add boiling chips, verify open atmospheric vent, and run counter-flow condenser',
        'Fill boiler ≤2/3 full adding porous ceramic boiling stones (suppressing superheating "bumping"), verify the condenser outlet remains completely open to atmospheric pressure (NEVER distill in a closed pressurized vessel!), and circulate cold coolant upward from bottom-to-top of the condenser jacket counter to downward vapor flow.',
        ['src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Smooth steady nucleate boiling bubbles rise from boiling chips while clear distillate drips steadily (~1–3 drops/s on bench scale) from cooled condenser tip.', ['src-nist-fips180-tn1297-loc'], 'high'),
          tactile: aiClaim('Lower condenser outlet feels cool-to-ambient while upper vapor head sits at boiling plateau (~100°C for pure water at sea level).', ['src-nist-fips180-tn1297-loc'], 'high'),
        },
        [makeFailure('CC000002-f1', 'High', 'Violent boiling bump splashes raw feed liquid over into clean distillate, or pressure builds inside still.', 'Omitted boiling chips caused superheated flash boiling, or blocked condenser coil/closed receiver trapped vapor pressure.', 'Always keep receiver vented to atmosphere, never fill pot past 2/3, add fresh boiling chips before heating, and ensure downward-sloped vapor path.', ['src-nist-fips180-tn1297-loc'])]
      ),
      makeStep('CC000002-s2', 'Discard first foreshots if separating mixtures and stop before boiling dry',
        'Monitor vapor head temperature continuously; when purifying water from brackish/contaminated feeds, discard initial volatile traces if present, collect steady plateau condensate, and shut off heat BEFORE the boiler boils dry so concentrated residues never scorch or crack the vessel.',
        ['src-who-hwts-2011'],
        {
          visual: aiClaim('Distillate remains crystal clear; TDS meter on water distillate drops near 0–10 ppm.', ['src-who-hwts-2011'], 'high'),
          auditory: aiClaim('Sudden pitch shift to dry crackling warns pot is nearly empty—kill heat immediately.', ['src-who-hwts-2011'], 'medium'),
        },
        [makeFailure('CC000002-f2', 'High', 'Volatile chemical contaminants (e.g. fuel/pesticides with lower boiling points) carry over into distilled drinking water.', 'Simple distillation removes non-volatile salts/metals/microbes, NOT low-boiling volatile organic compounds (VOCs) that vaporize alongside steam.', 'Use clean source water free of petrochemical/solvent spills, or polish water distillate through Granular Activated Carbon (GAC).', ['src-who-hwts-2011', 'src-epa-gac-water'])]
      ),
    ],
    safety: [
      'CRITICAL EXPLOSION & FIRE HAZARD: NEVER seal a distillation apparatus closed without an unobstructed atmospheric vent at the condenser discharge! When distilling any flammable organic solvent/ethanol, NEVER use open flames—use electric heating mantles outdoors or in rated fume ventilation, and note that methanol/ethanol toxicity rules prohibit improvised beverage spirits.',
    ],
    successCriteria: ['Steady unbumped boiling produces cool, clear distillate with >98% TDS reduction on brackish water feeds without pressure buildup or dry-boil scorching.'],
    outputSpecification: 'Distilled condensate with logged feed TDS, vapor head temperature, yield volume, and distillate TDS.',
    dependencies: [],
  }),

  makeNode({
    id: 'CC000003',
    title: 'Soda-Lime Silica Glass Melting & Controlled Thermal Annealing',
    epoch: 'Bronze Age',
    tags: ['Materials', 'Chemical', 'Energy'],
    sources: ['src-cmog-glass-annealing', 'src-usgs-mcs-clays-lime'],
    summary: 'Formulate soda-lime silica glass (~70–75% SiO2, 12–15% Na2CO3 flux, 10–12% CaCO3 stabilizer), fine molten glass at ~1100–1400°C, and execute a controlled thermal annealing soak (~480–520°C) followed by slow strain-point cooling to prevent spontaneous stress shatter per Corning Museum of Glass guidelines.',
    inputs: [
      makeResource('G-00092', '1-5', 'kg blended soda-lime glass batch', 'Low-iron washed silica sand (~72%), soda ash flux (~14%), and powdered limestone stabilizer (~12%) weighed dry and mixed.', ['src-cmog-glass-annealing', 'src-usgs-mcs-clays-lime'], 'high'),
      makeResource('G-00014', '15-40', 'kg high-heat charcoal / furnace fuel', 'High-density fuel sustaining >1150–1350°C inside a refractory crucible furnace.', ['src-cmog-glass-annealing', 'src-fao-charcoal-41'], 'medium'),
    ],
    outputs: [makeResource('G-00093', '0.8-4', 'kg annealed soda-lime glassware', 'Stress-relieved transparent or translucent soda-lime glass free of spontaneous thermal fracture.', ['src-cmog-glass-annealing'], 'high')],
    tools: ['G-00035', 'G-00036', 'G-00042'],
    steps: [
      makeStep('CC000003-s1', 'Charge crucible incrementally, melt, and fine out trapped CO2 bubbles',
        'Preheat a clean refractory crucible smoothly, charge blended soda-lime batch incrementally as each melt compacts (~1100–1350°C—soda lowers silica melting point from >1700°C while limestone prevents water-soluble "waterglass" dissolution), and hold at peak temperature to allow CO2 decomposition bubbles ("seed") to rise and fine clear.',
        ['src-cmog-glass-annealing', 'src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Molten pool settles from frothy bubbling foam into smooth glowing honey-like clear orange liquid.', ['src-cmog-glass-annealing'], 'high'),
          tactile: unknownClaim('Never touch hot glass or furnace crucibles directly; assess viscosity visually with preheated steel gathering/testing rods.'),
        },
        [makeFailure('CC000003-f1', 'High', 'Cooled glass dissolves slowly or turns cloudy white when washed in water ("sick glass").', 'Limestone (CaO) stabilizer was omitted or under-dosed, yielding water-soluble sodium silicate.', 'Maintain ~10–12% calcium carbonate alongside soda flux in the dry batch formula.', ['src-cmog-glass-annealing'])]
      ),
      makeStep('CC000003-s2', 'Anneal soak near 480–520°C and cool slowly through strain point',
        'Immediately after forming, transfer hot glass into a preheated annealing kiln held at ~480–520°C (where viscosity ~10¹³ Poise relaxes internal atomic stress without slumping shape) for 30–60+ minutes depending on wall thickness, then cool slowly through the strain point (~450°C) down to ambient before opening.',
        ['src-cmog-glass-annealing'],
        {
          visual: aiClaim('Annealed glass shows uniform smooth cross-section under polarized light check (or survives gentle tap/warm-water rinse without spontaneous cracking).', ['src-cmog-glass-annealing'], 'high'),
          auditory: aiClaim('Sharp spontaneous "ping" cracks during fast cooling mean annealing soak/cooling rate was too rapid for wall thickness.', ['src-cmog-glass-annealing'], 'high'),
        },
        [makeFailure('CC000003-f2', 'High', 'Formed glass explodes spontaneously minutes or days after cooling.', 'Skipped annealing soak or cooled rapidly across the 520→450°C glass transition, locking massive permanent tension inside thick zones.', 'Always soak formed soda-lime pieces at ~500°C and ramp cooling slowly past the strain point (~450°C) before room exposure.', ['src-cmog-glass-annealing'])]
      ),
    ],
    safety: [
      'CRITICAL SILICA DUST, IR EYE & BURN HAZARD: Wear P100/N95 respirators when weighing fine dry silica/soda ash; wear IR/didymium furnace safety glasses (bright 1300°C melts emit intense infrared radiation damaging retinas), leather gloves, and heat shields.',
      'Unannealed glass stores lethal elastic tension and can shatter explosively—discard or remelt any unannealed test pieces inside covered safety bins.',
    ],
    successCriteria: ['Glass fines cleanly with minimal bubbles, resists water leaching, and survives room-temperature thermal settling intact after controlled 500°C annealing soak.'],
    outputSpecification: 'Annealed soda-lime glass sample with recorded batch percentages, peak fining temperature, and annealing soak schedule.',
    dependencies: [{ nodeId: 'FC000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'CC000004',
    title: 'Lactic-Acid Vegetable Fermentation & Vinegar Bio-Preservation',
    epoch: 'Neolithic',
    tags: ['Chemical', 'Agriculture', 'Survival'],
    sources: ['src-usda-canning-fao-ferment'],
    summary: 'Preserve fresh vegetables safely without electricity using a 2–5% non-iodized NaCl brine under anaerobic submersion so native Lactobacillus bacteria drive pH strictly below the 4.6 Clostridium botulinum safety threshold, alongside two-stage ethanol-to-acetic vinegar fermentation per USDA and FAO standards.',
    inputs: [
      makeResource('G-00094', '1-5', 'kg clean fresh vegetables & 2–5% non-iodized salt', 'Crisp cabbage/cucumbers/carrots paired with pure pickling/sea salt (20–30 g NaCl per kg vegetables) in clean glass/glazed crock.', ['src-usda-canning-fao-ferment'], 'high'),
    ],
    outputs: [makeResource('G-00095', '1-5', 'kg acidified lacto-fermented food (pH < 4.6)', 'Tart, crisp, microbiologically stabilized fermented produce safely below pH 4.6.', ['src-usda-canning-fao-ferment'], 'high')],
    tools: ['G-00108'],
    steps: [
      makeStep('CC000004-s1', 'Weigh 2–3% non-iodized salt and submerge solids completely below anaerobic brine',
        'Weigh cleaned shredded vegetables and mix ~2–2.5% by weight pure non-iodized salt (suppressing spoilage molds while favoring salt-tolerant lactic acid bacteria), pack tightly into a clean glass or lead-free glazed ceramic crock to expel air pockets, and weigh solids permanently below the brine surface with a clean glass weight and airlock lid at ~18–22°C.',
        ['src-usda-canning-fao-ferment'],
        {
          visual: aiClaim('Brine rises completely above all vegetable bits within hours and emits steady tiny CO2 fermentation bubbles by day 2–4.', ['src-usda-canning-fao-ferment'], 'high'),
          olfactory: aiClaim('Aroma shifts from raw vegetable to pleasant tangy lactic-sour pickle scent; putrid rotten smell signals failed spoilage requiring disposal.', ['src-usda-canning-fao-ferment'], 'high'),
        },
        [makeFailure('CC000004-f1', 'High', 'Fuzzy white/colored surface mold develops across floating shreds.', 'Vegetables floated above the liquid brine into oxygenated air or salt concentration fell below ~1.5–2%.', 'Keep 100% of solid bits submerged under clean brine with a non-reactive weight and airlock; discard visibly spoiled batches.', ['src-usda-canning-fao-ferment'])]
      ),
      makeStep('CC000004-s2', 'Verify acidification pH < 4.6 (target ~3.4–4.0) before cold storage',
        'Allow active lactic fermentation to run ~1–3 weeks at ~18–22°C until bubbling slows, verify brine acidity with calibrated pH strips or meter strictly below pH 4.6 (USDA critical Clostridium botulinum toxin barrier, typical sauerkraut reaches pH 3.5–3.8), then transfer to cool cellar storage.',
        ['src-usda-canning-fao-ferment'],
        {
          visual: aiClaim('pH indicator paper or calibrated meter reads clearly ≤4.2 (strictly <4.6) and brine turns slightly cloudy-tart without sliminess.', ['src-usda-canning-fao-ferment'], 'high'),
          auditory: aiClaim('Fermentation airlock bubbling slows markedly as fermentable sugars exhaust into lactic acid.', ['src-usda-canning-fao-ferment'], 'medium'),
        },
        [makeFailure('CC000004-f2', 'Medium', 'Ferment turns overly soft/mushy or stalls before reaching pH 4.6.', 'Ambient temperature exceeded ~27–30°C (softening pectins and favoring off-flavors) or salt was omitted.', 'Ferment around 18–22°C using weighed 2–2.5% salt and discard any batch remaining above pH 4.6.', ['src-usda-canning-fao-ferment'])]
      ),
    ],
    safety: [
      'CRITICAL BOTULISM & GLAZE SAFETY: Clostridium botulinum thrives in low-acid (pH > 4.6), oxygen-free environments. Always weigh salt accurately, verify final pH < 4.6, NEVER use lead-glazed antique crocks (acid leaches lead), and discard any batch with foul odor, sliminess, or fuzzy mold.',
    ],
    successCriteria: ['Anaerobic submersion maintained continuously, bubbling completes cleanly at ~18–22°C, and measured final brine pH tests strictly <4.6 (target 3.4–4.0).'],
    outputSpecification: 'Acidified lacto-fermented produce with logged salt percentage, fermentation temperature/days, and verified final pH.',
    dependencies: [],
  }),

  makeNode({
    id: 'CD000001',
    title: 'Acid-Base Titration, Equivalence Indicators & Alkalinity Analysis',
    epoch: 'Industrial',
    tags: ['Chemical', 'Tools'],
    sources: ['src-openstax-acid-base', 'src-nist-fips180-tn1297-loc'],
    summary: 'Quantify unknown acid or base concentrations (such as water carbonate alkalinity, vinegar acetic acid %, or soap-lye molarity) via volumetric burette titration to a sharp indicator or pH-meter equivalence point per OpenStax Chemistry 2e §14.7.',
    inputs: [
      makeResource('G-00119', '50-200', 'mL standardized titrant & matched pH indicator', 'Known-molarity HCl or NaOH standard solution plus phenolphthalein or bromothymol blue indicator.', ['src-openstax-acid-base'], 'high'),
      makeResource('G-00022', '25', 'mL analyte sample (vinegar, water, or alkali)', 'Measured volumetric aliquot transferred via calibrated pipette into a clean Erlenmeyer flask.', ['src-openstax-acid-base'], 'high'),
    ],
    outputs: [makeResource('G-00119', '1', 'quantitative molarity / alkalinity assay', 'Triplicate-verified concentration or mg/L CaCO3 alkalinity measurement with calculated uncertainty.', ['src-openstax-acid-base', 'src-nist-fips180-tn1297-loc'], 'high')],
    tools: ['G-00120', 'G-00108'],
    steps: [
      makeStep('CD000001-s1', 'Condition burette, eliminate tip air bubble, and select equivalence indicator',
        'Rinse a clean graduated burette twice with ~5 mL of standardized titrant, clamp vertically, fill above zero, and open the stopcock briefly to flush trapped air out of the tapered tip; pipette exact analyte volume into a flask with 2–3 drops of an indicator whose color transition spans the expected equivalence pH (e.g. phenolphthalein pH 8.2–10.0 for weak acid + strong base).',
        ['src-openstax-acid-base'],
        {
          visual: aiClaim('Bottom of liquid meniscus aligns squarely at eye level against burette graduation with zero air bubble inside tip.', ['src-openstax-acid-base'], 'high'),
          tactile: aiClaim('Stopcock turns smoothly allowing single-drop or half-drop control near endpoint.', ['src-openstax-acid-base'], 'high'),
        },
        [makeFailure('CD000001-f1', 'Medium', 'First trial yields inflated apparent titrant volume.', 'Air pocket trapped below stopcock flushed out during the run, counting air volume as titrant, or wrong indicator shifted color too early.', 'Flush air bubbles completely BEFORE recording initial meniscus reading and match indicator pKa to equivalence pH.', ['src-openstax-acid-base'])]
      ),
      makeStep('CD000001-s2', 'Titrate dropwise near endpoint and compute stoichiometry across 3 concordant runs',
        'Swirl flask continuously over a white paper sheet while adding titrant fast until localized indicator flashes linger 1–2 seconds, then add single/half drops rinsing flask walls with distilled water until a faint permanent color change persists ≥30 seconds; repeat until ≥3 concordant trials agree within ±0.10 mL and compute analyte molarity (C1V1/n1 = C2V2/n2).',
        ['src-openstax-acid-base', 'src-nist-fips180-tn1297-loc'],
        {
          visual: aiClaim('Faint pale-pink endpoint (phenolphthalein) persists 30 seconds without overshooting into deep magenta.', ['src-openstax-acid-base'], 'high'),
          olfactory: unknownClaim('Never smell laboratory flasks directly to detect endpoints; rely strictly on colorimetric indicators or calibrated pH probes.'),
        },
        [makeFailure('CD000001-f2', 'Medium', 'Dark magenta overshoot wastes run.', 'Added full stream past steep vertical equivalence region on titration curve.', 'Perform one fast "rough" scouting run to locate approximate endpoint volume, then run 3 slow dropwise precision runs stopping cleanly at first permanent tint.', ['src-openstax-acid-base'])]
      ),
    ],
    safety: [
      'CRITICAL LABORATORY PPE: Wear chemical splash goggles, lab coat, and nitrile gloves when handling standardized acids/bases; NEVER pipette any liquid by mouth—always use a rubber/mechanical pipette bulb.',
      'Neutralize spent dilute titrations safely before compliant disposal.',
    ],
    successCriteria: ['Three precision titration volumes agree within ±0.10 mL without deep indicator overshoot, yielding reproducible analyte molarity with reported uncertainty.'],
    outputSpecification: 'Triplicate titration data sheet reporting titrant molarity, initial/final meniscus readings, indicator choice, and calculated concentration.',
    dependencies: [],
  }),

  makeNode({
    id: 'CD000002',
    title: 'Electrolytic Water Splitting & Brine Electrochemistry (Faraday Law)',
    epoch: 'Industrial',
    tags: ['Chemical', 'Energy'],
    sources: ['src-openstax-electrolysis', 'src-openstax-chem-batteries'],
    summary: 'Drive non-spontaneous redox reactions using regulated DC power across inert graphite/platinum-coated electrodes per OpenStax Chemistry 2e §17.7, separating cathodic H2 and anodic O2 (water electrolysis) or generating dilute sodium hypochlorite while strictly guarding against explosive H2-O2 mixing and toxic Cl2 gas.',
    inputs: [
      makeResource('G-00121', '1', 'pair inert electrodes & clean electrolyte cell', 'Inert graphite or platinum-titanium electrodes in dilute Na2SO4/K2CO3 (for H2/O2) or measured pure NaCl brine (for NaOCl), with physical gas-separation hoods.', ['src-openstax-electrolysis'], 'high'),
      makeResource('G-00068', '3-12', 'V current-limited DC power supply', 'Regulated low-voltage DC power exceeding thermodynamic decomposition + overpotential (>1.8–2.5 V DC).', ['src-openstax-electrolysis'], 'high'),
    ],
    outputs: [makeResource('G-00122', '1', 'separated electrolytic gas or NaOCl batch', 'Stoichiometrically quantified Faraday electrolysis output (2:1 H2:O2 volume or measured NaOCl concentration).', ['src-openstax-electrolysis'], 'high')],
    tools: ['G-00067'],
    steps: [
      makeStep('CD000002-s1', 'Select inert electrodes and non-chloride electrolyte when harvesting H2/O2',
        'For water splitting (2 H2O → 2 H2 + O2), dissolve a non-halide supporting electrolyte such as Na2SO4 or NaOH/K2CO3 (NEVER table salt NaCl if pure oxygen is expected, because Cl⁻ oxidizes preferentially at the anode to toxic chlorine gas!), immerse separated inert graphite/nickel/platinum-coated electrodes under separate inverted collection tubes, and apply ≥2.0–4.0 V DC.',
        ['src-openstax-electrolysis'],
        {
          visual: aiClaim('Fine gas effervescence streams steadily from both electrodes with cathodic H2 gas collecting at 2× the molar volume of anodic O2.', ['src-openstax-electrolysis'], 'high'),
          tactile: aiClaim('Electrolyte warms gently from I²R ohmic resistance; excessive boiling indicates too high voltage or undersized electrode spacing.', ['src-openstax-electrolysis'], 'medium'),
        },
        [makeFailure('CD000002-f1', 'High', 'Pungent toxic green-yellow chlorine gas evolves instead of oxygen, or copper anode dissolves blue.', 'Using NaCl electrolyte with separated gas collection, or using sacrificial copper/steel anodes instead of inert carbon/platinum.', 'Use sulfate/carbonate/hydroxide electrolytes for H2/O2 splitting and strictly inert electrodes (graphite, stainless/nickel in alkali, or MMO/platinum-titanium).', ['src-openstax-electrolysis'])]
      ),
      makeStep('CD000002-s2', 'Log coulombs (Q = I·t) for Faraday yield and keep H2/O2 strictly separate',
        'Measure DC current and elapsed seconds to compute total charge Q = I·t and theoretical molar yield (moles = Q / (n·F), F ≈ 96,485 C/mol e⁻), keeping cathodic H2 and anodic O2 collection lines completely physically separated in ventilated outdoor/fume space.',
        ['src-openstax-electrolysis'],
        {
          visual: aiClaim('Collected H2:O2 meniscus ratio tracks close to 2:1 when parasitic side reactions and dissolution are minimal.', ['src-openstax-electrolysis'], 'high'),
          olfactory: aiClaim('Pure H2/O2 water electrolysis is completely odorless—any sharp swimming-pool chlorine smell means chloride contamination or brine electrolysis requiring immediate fume-hood containment.', ['src-openstax-electrolysis'], 'high'),
        },
        [makeFailure('CD000002-f2', 'High', 'Combined H2 + O2 ("oxyhydrogen / Brown’s gas") explodes violently inside collection jar.', 'Allowing cathode and anode gases to mix into one shared headspace before ignition/spark.', 'NEVER collect H2 and O2 together in the same vessel; keep physical diaphragm separation and vent excess H2 high outdoors away from sparks.', ['src-openstax-electrolysis'])]
      ),
    ],
    safety: [
      'CRITICAL EXPLOSION & TOXIC GAS HAZARD: Hydrogen-oxygen mixtures detonate violently across a huge 4–94% flammability range from the smallest static spark! NEVER mix H2 and O2 in one container. Brine (NaCl) electrolysis generates acutely toxic chlorine gas if unbuffered/enclosed—perform ONLY outdoors or in a certified chemical fume hood.',
      'Wear chemical splash goggles when working with alkaline or brine electrolytes.',
    ],
    successCriteria: ['Separated collection yields ~2:1 H2:O2 volume ratio matching Faraday charge Q/(nF) minus minor losses, with zero chlorine evolution in sulfate/alkali cells and zero mixed-gas hazards.'],
    outputSpecification: 'Documented electrolysis cell log recording electrolyte composition, electrode material, DC voltage/amps, coulombs, and Faraday yield efficiency.',
    dependencies: [{ nodeId: 'EB000002', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'CD000003',
    title: 'Granular Activated Carbon (GAC) Water Adsorption & Breakthrough Control',
    epoch: 'Industrial',
    tags: ['Chemical', 'Infrastructure', 'Survival'],
    sources: ['src-epa-gac-water', 'src-fao-charcoal-41', 'src-who-hwts-2011'],
    summary: 'Polish clarified drinking water through a Granular Activated Carbon (GAC) contact bed per U.S. EPA drinking water guidance to adsorb VOCs, pesticides, chlorine, and taste/odor organics, while managing Empty-Bed Contact Time (EBCT), fines flushing, and scheduled breakthrough replacement.',
    inputs: [
      makeResource('G-00123', '1-10', 'kg steam-activated GAC media', 'Washed food-grade coconut-shell or wood-derived GAC granules (note: raw fire charcoal has far lower pore area than steam-activated carbon).', ['src-epa-gac-water', 'src-fao-charcoal-41'], 'high'),
      makeResource('G-00027', '20-200', 'liters pre-filtered water (<5–10 NTU)', 'Pre-clarified low-turbidity water preventing silt fouling of GAC micropores.', ['src-epa-gac-water', 'src-who-hwts-2011'], 'high'),
    ],
    outputs: [makeResource('G-00028', '20-200', 'liters polished taste/VOC-reduced water', 'Organically polished water requiring post-disinfection or safe sealed storage if residual chlorine was stripped.', ['src-epa-gac-water', 'src-who-hwts-2011'], 'high')],
    tools: ['G-00124'],
    steps: [
      makeStep('CD000003-s1', 'Soak, backwash fines, and size Empty-Bed Contact Time (EBCT)',
        'Soak fresh GAC granules in clean water and flush downward/backwash until black carbon dust fines run clear, load into a food-grade contact column with retaining screens, and throttle flow rate so water remains inside the carbon bed for adequate Empty-Bed Contact Time (typically 5–15 minutes for organics/VOC polishing).',
        ['src-epa-gac-water'],
        {
          visual: aiClaim('Initial black dusty rinse clears completely into crystal-clear effluent before connecting to drinking storage.', ['src-epa-gac-water'], 'high'),
          olfactory: aiClaim('Noticeable chlorine, musty earthy geosmin, or chemical taste/odor vanishes cleanly in polished effluent.', ['src-epa-gac-water'], 'high'),
        },
        [makeFailure('CD000003-f1', 'Medium', 'Water channels straight along column wall bypassing carbon adsorption.', 'Too coarse media, uneven packing, or short stubby column aspect ratio allowed short-circuiting.', 'Use narrow tall contact columns (height ≥3–4× diameter), vibrate/wet-pack evenly, and regulate steady flow rate.', ['src-epa-gac-water'])]
      ),
      makeStep('CD000003-s2', 'Track bed volume throughput and replace/reactivate BEFORE contaminant breakthrough',
        'Log cumulative liters treated against media capacity (and monitor taste/odor or free-chlorine breakthrough) so exhausted carbon is replaced on schedule rather than desorbing concentrated contaminants back into water; remember GAC strips protective chlorine residual and does NOT reliably kill bacteria/viruses.',
        ['src-epa-gac-water', 'src-who-hwts-2011'],
        {
          olfactory: aiClaim('Return of faint chlorine or raw water odor signals adsorption bed saturation ("breakthrough")—replace GAC media immediately.', ['src-epa-gac-water'], 'high'),
          tactile: unknownClaim('Chemical saturation and microbial colonization on GAC cannot be detected by touch; track bed-volume liters strictly.'),
        },
        [makeFailure('CD000003-f2', 'High', 'Bacterial biofilm blooms inside warm stagnant carbon column or old VOCs desorb.', 'GAC removed protective free chlorine while trapping organic nutrients, creating bacterial regrowth.', 'Pair GAC strictly ahead of terminal disinfection (UV/SODIS/post-chlorination) or consume/flush regularly, and replace saturated media strictly on schedule.', ['src-epa-gac-water', 'src-who-hwts-2011'])]
      ),
    ],
    safety: [
      'CRITICAL WATER SAFETY NOTE: Activated carbon is NOT a standalone pathogen barrier and strips protective chlorine residual! Always pair GAC polishing with upstream/downstream microbial disinfection and track cumulative bed volumes to prevent saturated breakthrough.',
      'Note that plain homemade fire charcoal has orders-of-magnitude lower micropore surface area than high-temperature steam/chemical activated carbon; do not claim commercial VOC removal rates for unactivated charcoal.',
    ],
    successCriteria: ['Column rinses dust-free, achieves target 5–15 min EBCT without channeling, eliminates test chlorine/odor compounds, and logs cumulative liters against replacement threshold.'],
    outputSpecification: 'Operating GAC contact column with logged media mass, empty-bed volume, flow rate, EBCT, and scheduled replacement liters.',
    dependencies: [{ nodeId: 'FC000001', type: 'prerequisite', version: null }],
  }),
];
