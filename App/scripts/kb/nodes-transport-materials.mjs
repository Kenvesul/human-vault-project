import { aiClaim, atomicStep, makeFailure, makeNode, makeResource, makeStep, plainUnknownClaim, revisedUnknownClaim, unknownClaim } from './helpers.mjs';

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
      makeResource('G-00070', '2-4', 'hardwood or steel-tired wheels & axle', 'Seasoned dense hardwood hubs/spokes (or solid laminated disks) paired with straight cylindrical axle journals.', ['src-usda-wood-handbook', 'src-openstax-simple-machines']),
      makeResource('G-00071', '50-150', 'grams bearing grease or tallow', 'Viscous boundary lubricant applied to hub bore and axle journal before assembly.', ['src-openstax-simple-machines']),
    ],
    outputs: [makeResource('G-00148', '1', 'commissioned wheeled transport axle', 'Balanced, lubricated low-rolling-resistance cart chassis ready for freight hauling.', ['src-openstax-simple-machines'])],
    tools: ['G-00085', 'G-00118'],
    steps: [
      atomicStep('MC000001-s1', 'Bore the hub with clearance',
        'Machine or turn the wheel hub bore slightly larger than the axle journal (~0.5–1.5 mm radial clearance for wooden or plain-iron bushings, so swelling never binds).',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {
          tactile: aiClaim('Wheel spins smoothly by hand with zero binding or gritty dry scraping at the journal.', ['src-openstax-simple-machines']),
        },
        []
      ),
      atomicStep('MC000001-s1b', 'Pack the bore with grease',
        'Pack the bore groove with tallow or mineral grease.',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {
          visual: aiClaim('Hub runs concentric to the axle without wobble ("dish" alignment) and grease film coats the full bearing contact zone.', ['src-usda-wood-handbook']),
        },
        [makeFailure('MC000001-f1', 'High', 'Wooden hub seizes or chars the axle during sustained hauling.', 'Insufficient hub clearance swelled tight from moisture or dry wood-on-wood friction overheated the journal.', 'Provide adequate clearance, line hubs with replaceable hardwood/bronze sleeves, and re-grease bearings periodically.', ['src-usda-wood-handbook'])]
      ),
      atomicStep('MC000001-s1c', 'Fit the inner thrust washer',
        'Fit a flat iron or hardwood thrust washer against the inner shoulder.',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {},
        []
      ),
      atomicStep('MC000001-s2', 'Pin each hub',
        'Insert a split pin or tapered linchpin with a flat outer thrust washer outside each hub so wheels cannot walk off on side-slopes.',
        ['src-openstax-simple-machines'],
        {
          auditory: aiClaim('Quiet steady wheel rolling free of sharp metallic knocking at the hub pins.', ['src-openstax-simple-machines']),
        },
        [makeFailure('MC000001-f2', 'High', 'Wheel walks off axle mid-turn or axle snaps in bending.', 'Missing outer thrust washer/linchpin retention or excessive overhang between wheel hub and frame support bearing.', 'Keep chassis bearings close to wheel hubs to minimize axle bending moment and inspect linchpins before every trip.', ['src-openstax-simple-machines', 'src-usda-wood-handbook'])]
      ),
      atomicStep('MC000001-s2b', 'Balance the load over the axle',
        'Position the cargo bed center of gravity slightly forward of a 2-wheel cart axle so tongue weight remains light and controllable without flipping backward.',
        ['src-openstax-simple-machines'],
        {
          kinesthetic: aiClaim('Loaded 2-wheel cart balances easily at the handles without lifting upward violently or crushing downward.', ['src-openstax-simple-machines']),
        },
        []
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
      makeResource('G-00072', '1', 'lot rot-resistant marine planking, oakum & pitch', 'Quarter-sawn white oak/cedar/larch planking, spun hemp/jute oakum caulking, and flexible pine pitch/tar.', ['src-usda-wood-handbook', 'src-uscg-stability']),
      makeResource('G-00006', '1', 'keel & steam-bent/sawn hull ribs', 'Sound structural framing timber forming rigid transverse ribs and longitudinal keel.', ['src-usda-wood-handbook']),
    ],
    outputs: [makeResource('G-00073', '1', 'watertight displacement timber boat hull', 'Caulked, floated displacement craft verified for watertight integrity and positive initial transverse stability.', ['src-uscg-stability'])],
    tools: ['G-00085', 'G-00038'],
    steps: [
      atomicStep('MC000002-s1', 'Leave a V-shaped seam',
        'Leave a slight V-shaped outer seam bevel between hull planks.',
        ['src-usda-wood-handbook', 'src-uscg-stability'],
        {},
        []
      ),
      atomicStep('MC000002-s1b', 'Drive in the oakum',
        'Drive twisted strands of oakum firmly into the seam with a caulking iron and mallet until springy-tight, without splitting plank edges.',
        ['src-usda-wood-handbook', 'src-uscg-stability'],
        {
          auditory: aiClaim('Caulking iron emits a crisp, solid bounce sound when oakum is packed firmly rather than mushy bottoming out.', ['src-usda-wood-handbook']),
        },
        [makeFailure('MC000002-f1', 'High', 'Seams split planks or leak severely upon launching.', 'Dry timber planks swelled excessively after over-tight caulking or oakum was omitted/under-driven.', 'Allow moderate plank-swelling margin in dry wood, drive oakum evenly, and float-soak hull in shallow water before loading.', ['src-usda-wood-handbook'])]
      ),
      atomicStep('MC000002-s1c', 'Pay the seam with pitch',
        'Pay warm flexible pine pitch over the oakum to seal against rot and water washout.',
        ['src-usda-wood-handbook', 'src-uscg-stability'],
        {
          visual: aiClaim('Continuous flush pitch bead fills every plank seam and garboard-keel joint smoothly without pinholes.', ['src-uscg-stability']),
        },
        []
      ),
      atomicStep('MC000002-s2', 'Float the hull in calm shallow water',
        'Float the unloaded and ballasted hull in calm waist-deep water.',
        ['src-uscg-stability'],
        {},
        []
      ),
      atomicStep('MC000002-s2b', 'Keep weight low',
        'Keep heavy ballast, cargo, and passengers low near the keel (lowering the center of gravity G safely below the transverse metacenter M so that GM > 0).',
        ['src-uscg-stability'],
        {
          kinesthetic: aiClaim('When gently heeled to one side and released in calm water, a stable hull springs back briskly upright (positive righting moment).', ['src-uscg-stability']),
        },
        [makeFailure('MC000002-f2', 'High', 'Vessel rolls sluggishly or capsizes unexpectedly when passengers shift weight.', 'High cargo/passenger center of gravity eroded GM, narrow beam reduced metacentric radius, or sloshing bilge water created large free-surface effect.', 'Lower all weights onto floor timbers, install longitudinal bilge baffles/pumps, and never exceed safe freeboard load marks.', ['src-uscg-stability'])]
      ),
      atomicStep('MC000002-s2c', 'Pump the bilge dry',
        'Pump bilge water dry to eliminate destabilizing free-surface slosh.',
        ['src-uscg-stability'],
        {},
        []
      ),
      atomicStep('MC000002-s2d', 'Check the freeboard',
        'Confirm adequate remaining freeboard.',
        ['src-uscg-stability'],
        {
          visual: aiClaim('Adequate reserve freeboard remains above waterline along the full gunwale and interior bilge stays dry.', ['src-uscg-stability']),
        },
        []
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
    title: 'Bicycle Chain Wear, Derailleur Stops & Spoked Wheel Truing',
    epoch: 'Industrial',
    tags: ['Tools', 'Infrastructure'],
    sources: ['src-brown-chain-wear', 'src-brown-chain-maintenance', 'src-brown-derailer', 'src-brown-wheelbuilding', 'src-park-tool-truing'],
    summary: 'Keep a chain-driven bicycle working safely: measure the chain for wear over 12 links, oil it, set the derailleur stops so that the chain cannot reach the spokes, and true the wheels with small, balanced spoke adjustments.',
    inputs: [
      makeResource('G-00074', '1', 'bicycle roller-chain drivetrain & spoked wheelset', 'Roller chain (12 links measure 12 inches, or 304.8 mm, when new), its sprockets, and wire-spoked wheels.', ['src-brown-chain-wear']),
      makeResource('G-00071', '10-20', 'mL bicycle chain oil', 'Oil applied to the inner side of the chain, the side that faces the sprockets. Thin sprays such as WD-40 act more as solvents than as lubricants.', ['src-brown-chain-maintenance']),
    ],
    outputs: [makeResource('G-00149', '1', 'serviced bicycle drivetrain & trued wheelset', 'Chain within its wear limit, derailleur stops set, and wheels trued to about 0.5 mm side to side.', ['src-brown-chain-wear', 'src-brown-derailer', 'src-park-tool-truing'])],
    tools: ['G-00075', 'G-00118'],
    steps: [
      atomicStep('MC000003-s1', 'Measure the chain',
        'Keep the chain under some tension and measure 12 complete links with a steel rule: 12 inches (304.8 mm) when new. Replace the chain when the pin is 1/16 inch (1.6 mm, about 0.5%) past the mark; at 1/8 inch (3.2 mm, about 1%) the sprockets are worn too.',
        ['src-brown-chain-wear', 'src-brown-chain-maintenance', 'src-brown-derailer'],
        {
          visual: aiClaim('The pin 12 links away is less than 1/16 inch (1.6 mm) past the 12-inch mark.', ['src-brown-chain-wear']),
        },
        [makeFailure('MC000003-f1', 'Medium', 'A new chain skips on the rear sprockets, especially the smaller ones.', 'The old chain was used past 1/8 inch (about 1%) of wear, and the sprocket teeth became sloped or hooked.', 'Replace the worn sprockets together with the chain, and replace later chains at 1/16 inch of wear.', ['src-brown-chain-wear'])]
      ),
      atomicStep('MC000003-s1b', 'Oil the chain',
        'Oil the inner side of the chain.',
        ['src-brown-chain-wear', 'src-brown-chain-maintenance', 'src-brown-derailer'],
        {
          auditory: revisedUnknownClaim('The cited sources describe no reliable sound for a correctly adjusted drivetrain.'),
        },
        []
      ),
      atomicStep('MC000003-s1c', 'Set the low-gear stop',
        'Set the low-gear stop so that the derailleur cannot push the chain into the spokes.',
        ['src-brown-chain-wear', 'src-brown-chain-maintenance', 'src-brown-derailer'],
        {},
        []
      ),
      atomicStep('MC000003-s1d', 'Set the high-gear stop',
        'Set the high-gear stop so that the chain cannot wedge between the smallest sprocket and the frame.',
        ['src-brown-chain-wear', 'src-brown-chain-maintenance', 'src-brown-derailer'],
        {},
        []
      ),
      atomicStep('MC000003-s2', 'Mount the wheel',
        'Mount the wheel in a truing stand, or use the bicycle itself to hold it.',
        ['src-brown-wheelbuilding', 'src-park-tool-truing'],
        {},
        []
      ),
      atomicStep('MC000003-s2b', 'Correct sideways error',
        'Where the rim is off to the left, tighten spokes that go to the right flange and loosen those that go to the left flange, a quarter turn or less at a time; do the reverse where it is off to the right.',
        ['src-brown-wheelbuilding', 'src-park-tool-truing'],
        {
          auditory: aiClaim('The pitch of a plucked spoke shows its tension; compare spokes on the same side of the wheel.', ['src-brown-wheelbuilding']),
        },
        []
      ),
      atomicStep('MC000003-s2c', 'Correct high spots',
        'At a high spot, tighten the spokes there by about half a turn.',
        ['src-brown-wheelbuilding', 'src-park-tool-truing'],
        {},
        []
      ),
      atomicStep('MC000003-s2d', 'Stress-relieve the spokes',
        'Stress-relieve the spokes, for example by squeezing them together in groups of four.',
        ['src-brown-wheelbuilding', 'src-park-tool-truing'],
        {},
        [makeFailure('MC000003-f2', 'High', 'Spokes break repeatedly at the bend near the hub.', 'Spokes that go slack and tighten again as the wheel turns fatigue at the bends and finally break.', 'Give the spokes on each side even, sufficient tension, and stress-relieve them before riding.', ['src-brown-wheelbuilding'])]
      ),
      atomicStep('MC000003-s2e', 'Check the rim again',
        'Spin the wheel and check the rim again.',
        ['src-brown-wheelbuilding', 'src-park-tool-truing'],
        {
          visual: aiClaim('The rim moves 0.5 mm or less from side to side and 1 mm or less up and down as the wheel turns.', ['src-park-tool-truing']),
        },
        []
      ),
    ],
    safety: [
      'Test both front and rear brakes thoroughly at walking speed before riding in traffic; verify quick-release skewers or axle nuts are fully tightened and check tire sidewalls for bulges or dry rot.',
    ],
    successCriteria: ['The chain measures less than 1/16 inch (about 0.5%) over length across 12 links and shifts without reaching the spokes, the rim runs within 0.5 mm side to side, and both brakes hold on test.'],
    outputSpecification: 'Serviced drivetrain and trued wheelset with the chain wear measurement recorded.',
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
      makeResource('G-00076', '1', 'regenerative Stirling or small boiler-piston assembly', 'Sealed air/helium Stirling displacer + power piston with wire-mesh regenerator and flywheel, or inspected boiler with calibrated relief valve.', ['src-openstax-heat-engines', 'src-nasa-glenn-stirling']),
      makeResource('G-00014', '1-3', 'kg clean heat-source fuel (or solar concentrator)', 'Sustained high-temperature heat input creating large ΔT = Th - Tc across the engine hot head and cold sink.', ['src-nasa-glenn-stirling']),
    ],
    outputs: [makeResource('G-00133', '1', 'continuous rotary mechanical drive shaft', 'Flywheel-smoothed rotary shaft power suitable for driving small generators or light pumps.', ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'])],
    tools: ['G-00042', 'G-00118'],
    steps: [
      atomicStep('MC000004-s1', 'Spin the flywheel by hand',
        'Before heating, spin the flywheel manually to confirm minimal seal drag and a clean 90° phase offset between the Stirling displacer and power piston.',
        ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'],
        {
          kinesthetic: aiClaim('Flywheel coasts freely for several revolutions on a light hand spin before slowing gently from air compression springiness.', ['src-nasa-glenn-stirling']),
        },
        []
      ),
      atomicStep('MC000004-s1b', 'Heat one end and cool the other',
        'Maximize hot-head heating while actively fin- or water-cooling the cold sink, because the Carnot maximum efficiency η = 1 - Tc/Th rises directly with the Kelvin temperature separation.',
        ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'],
        {
          tactile: aiClaim('Cold sink remains cool to warm while hot head reaches operating glow/heat without conductive thermal shorting between ends.', ['src-nasa-glenn-stirling']),
        },
        [makeFailure('MC000004-f1', 'Medium', 'Stirling engine refuses to self-run despite hot flame.', 'Excessive piston drag, air leak past seals, missing 90° crank phase offset, or cold side heated up reducing Th/Tc ratio.', 'Eliminate binding, seal dead-space leaks, restore ~90° displacer lead, and enlarge cold-side radiator/water cooling.', ['src-nasa-glenn-stirling'])]
      ),
      atomicStep('MC000004-s2', 'Fill the boiler with cold water',
        'For any steam boiler system, fill the vessel completely with cold water before the pressure test, so that it holds no stored steam energy. Never improvise closed pressure vessels from brittle cast iron or uninspected scrap tanks.',
        ['src-openstax-heat-engines'],
        {},
        []
      ),
      atomicStep('MC000004-s2b', 'Test at 1.5–2× working pressure',
        'Raise the water to 1.5–2× the maximum working pressure and check the seams.',
        ['src-openstax-heat-engines'],
        {
          visual: aiClaim('Gauge holds steady during cold water hydrostatic test with zero weeping seams; relief valve lifts cleanly at set pressure.', ['src-openstax-heat-engines']),
        },
        [makeFailure('MC000004-f2', 'High', 'Boiler crown sheet overheats or pressure vessel ruptures violently.', 'Low water exposed dry heated steel above water line, or corroded/plugged safety valve trapped runaway steam pressure.', 'Maintain visible water sight-glass levels strictly above firebox crown, test safety relief valves before every run, and prefer atmospheric/low-pressure Stirling engines where high pressure is unnecessary.', ['src-openstax-heat-engines', 'src-nasa-glenn-stirling'])]
      ),
      atomicStep('MC000004-s2c', 'Fit a relief valve and a sight glass',
        'Fit a tested spring-loaded pressure relief valve plus a sight-glass low-water check.',
        ['src-openstax-heat-engines'],
        {
          auditory: aiClaim('Sharp crisp steam feathering at relief valve seat confirms non-stuck safety vent.', ['src-openstax-heat-engines']),
        },
        []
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
    sources: ['src-colvin-juthe-steel', 'src-osha-1910-126'],
    summary: 'Harden a plain carbon steel tool by heating it until a magnet no longer attracts it and then quenching it. Temper it afterwards to a chosen surface colour, which makes it much tougher for a small loss of hardness.',
    inputs: [
      makeResource('G-00077', '0.2-2', 'kg shaped 0.6–1.0% carbon tool steel', 'Plain carbon tool steel. The cited workshop book lists 0.85 to 1.05% carbon for chisels, rock drills and shear blades. This method does not suit high-speed steel.', ['src-colvin-juthe-steel']),
      makeResource('G-00014', '3-8', 'kg lump charcoal', 'Lump charcoal as fuel for the forge.', ['src-fao-charcoal-41']),
    ],
    outputs: [makeResource('G-00078', '0.2-2', 'kg hardened & tempered carbon-steel tool', 'A carbon steel tool that a new file could not bite after hardening, then tempered to suit its use.', ['src-colvin-juthe-steel'])],
    tools: ['G-00036', 'G-00038', 'G-00042'],
    steps: [
      atomicStep('MD000001-s1', 'Heat until a magnet no longer holds',
        'Heat the tool slowly and evenly, and test it with a magnet. When the steel stops attracting the magnet, it is at the lowest temperature at which it can be hardened.',
        ['src-colvin-juthe-steel'],
        {
          visual: aiClaim('The hot steel no longer attracts a magnet just before it is quenched.', ['src-colvin-juthe-steel']),
        },
        []
      ),
      atomicStep('MD000001-s1b', 'Quench while the temperature is rising',
        'Heat the tool slightly above that point and quench it while its temperature is still rising. Brine hardens most, then water, then oil. Do not use ice water.',
        ['src-colvin-juthe-steel'],
        {},
        [makeFailure('MD000001-f1', 'High', 'The tool cracks during or after the quench.', 'It was heated unevenly or too hot, or it was taken out of the bath too early.', 'Heat slowly and evenly, quench just above the hardening point, and leave the tool in the bath until it is cold. Oil cools more slowly than water.', ['src-colvin-juthe-steel'])]
      ),
      atomicStep('MD000001-s1c', 'Leave it in the bath until cold',
        'Leave the tool in the bath until it is cold, or move it to oil when it is nearly cold.',
        ['src-colvin-juthe-steel'],
        {
          tactile: aiClaim('A new file does not bite into the hardened surface.', ['src-colvin-juthe-steel']),
        },
        []
      ),
      atomicStep('MD000001-s2', 'Polish one face',
        'Soon after quenching, polish one face so that you can see the colours.',
        ['src-colvin-juthe-steel'],
        {},
        []
      ),
      atomicStep('MD000001-s2b', 'Heat gently to the chosen colour',
        'Heat the tool gently. The cited book gives these averages from five sources: light straw 237°C, dark straw 248°C, purple 273 to 288°C, blue 300°C. They are only a guide, because the holding time matters too: another table in the book gives light straw at 199°C for one hour or 265°C for eight minutes.',
        ['src-colvin-juthe-steel'],
        {
          visual: aiClaim('The polished face turns from faint yellow to straw, brown, purple and then blue as it gets hotter.', ['src-colvin-juthe-steel']),
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('MD000001-s2c', 'Stop at the colour for the tool',
        'Choose light straw for drills and lathe tools, purple for cold chisels and carpentry tools, and dark blue for hot chisels and springs. How fast the tool cools afterwards does not matter.',
        ['src-colvin-juthe-steel'],
        {},
        [makeFailure('MD000001-f2', 'Medium', 'The edge breaks off in use, or wears and bends too easily.', 'The tool was not tempered and stayed brittle, or it was tempered too hot and lost too much hardness.', 'Temper soon after quenching, and choose the colour that suits the work: straw for drills and lathe tools, purple or blue for tools that take blows.', ['src-colvin-juthe-steel'])]
      ),
    ],
    safety: [
      aiClaim('FIRE HAZARD: quench oil can burn. US workplace rules put a hardening tank as far as practicable from the furnace, on a floor that cannot burn, with vents to the outside and an alarm that sounds when the oil comes within 10°C of its flashpoint.', ['src-osha-1910-126']),
      aiClaim('Keep the oil at least 38°C (100°F) below its autoignition temperature. Keep an extinguisher for burning liquids beside the tank, and a cover that cannot burn: US rules require an extinguisher, and an automatic system or an automatic cover, for large hardening tanks.', ['src-osha-1910-126']),
      aiClaim('Never use water on burning oil: it causes a fireball.', ['src-uk-fire-chip-pan']),
    ],
    successCriteria: ['A new file does not bite after the quench, and after tempering the edge neither breaks nor bends in a test cut.'],
    outputSpecification: 'A hardened and tempered carbon steel tool, with a record of the steel, the quench bath, the tempering colour and the holding time.',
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
      makeResource('G-00079', '10-30', 'kg tempered bentonite green molding sand', 'Fine silica sand blended with ~6–10% bentonite clay and ~3–5% water passing the hand-squeeze fracture test.', ['src-navy-foundry-manual']),
      makeResource('G-00080', '0.5-3', 'kg clean bronze or aluminum alloy stock', 'Clean known ingot/scrap alloy free of sealed hollow tubes or wet corrosion.', ['src-navy-foundry-manual']),
      makeResource('G-00014', '3-10', 'kg charcoal or clean foundry fuel', 'High-heat crucible furnace fuel.', ['src-navy-foundry-manual', 'src-fao-charcoal-41']),
    ],
    outputs: [makeResource('G-00081', '0.4-2.5', 'kg cast non-ferrous metal part', 'Dense, porosity-free metal casting ready for sprue removal and finish machining.', ['src-navy-foundry-manual'])],
    tools: ['G-00035', 'G-00036'],
    steps: [
      atomicStep('MD000002-s1', 'Temper the sand',
        'Adjust green sand moisture (~3–5%) until a firmly squeezed fistful breaks cleanly into two sharp halves without crumbling dry or smearing muddy wet.',
        ['src-navy-foundry-manual'],
        {
          tactile: aiClaim('Properly tempered green sand breaks cleanly on a two-finger bend test leaving a crisp handprint without sticky mud residue.', ['src-navy-foundry-manual']),
        },
        []
      ),
      atomicStep('MD000002-s1b', 'Dust the pattern',
        'Dust parting powder on the tapered wooden pattern.',
        ['src-navy-foundry-manual'],
        {},
        []
      ),
      atomicStep('MD000002-s1c', 'Ram the drag and cope',
        'Ram the drag and cope flasks firmly.',
        ['src-navy-foundry-manual'],
        {},
        []
      ),
      atomicStep('MD000002-s1d', 'Vent the sand',
        'Vent the top sand with a fine wire.',
        ['src-navy-foundry-manual'],
        {},
        []
      ),
      atomicStep('MD000002-s1e', 'Cut the gating and riser',
        'Carve a tapered pouring sprue, runner, ingate, and feeding riser to supply liquid metal during solidification shrinkage.',
        ['src-navy-foundry-manual'],
        {
          visual: aiClaim('Clean sharp mold cavity edges after pattern draw with zero loose sand crumbs in runners.', ['src-navy-foundry-manual']),
        },
        [makeFailure('MD000002-f1', 'Medium', 'Casting shows rough sand washout, gas blowholes, or sunken shrinkage cavity.', 'Excess moisture (>6%) generated steam pockets, missing vents trapped air, or undersized riser froze before the thick casting boss.', 'Lower sand moisture to ~3–4%, pierce vent holes near top bosses, and enlarge feeding riser next to thick cross-sections.', ['src-navy-foundry-manual'])]
      ),
      atomicStep('MD000002-s2', 'Dry the crucible and tools',
        'Pre-warm the crucible, tongs, and skimmers thoroughly until completely bone-dry.',
        ['src-navy-foundry-manual'],
        {},
        []
      ),
      atomicStep('MD000002-s2b', 'Melt quickly without overheating',
        'Melt aluminum (~660–720°C) or tin-bronze (~1050–1150°C) rapidly without overheating (excessive dwell time absorbs hydrogen gas, causing pinholes).',
        ['src-navy-foundry-manual'],
        {},
        []
      ),
      atomicStep('MD000002-s2c', 'Skim the dross',
        'Skim the surface dross.',
        ['src-navy-foundry-manual'],
        {
          visual: aiClaim('Clean molten surface glows bright orange (bronze) or dull mirror-silver (aluminum) after dross skimming, and riser stays molten briefly after pour.', ['src-navy-foundry-manual']),
        },
        []
      ),
      atomicStep('MD000002-s2d', 'Pour in one stream',
        'Pour in one steady unbroken stream down the sprue until the riser fills.',
        ['src-navy-foundry-manual'],
        {
          auditory: aiClaim('Quiet steady pour with soft vent-gas hiss rather than violent spitting/popping.', ['src-navy-foundry-manual']),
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
    sources: ['src-practica-rope-pump', 'src-who-hwts-2011'],
    summary: 'Fabricate and install a low-cost manual rope-and-washer water pump for shallow to medium wells, matching rising-main pipe diameter to lift depth, sealing a sanitary sloped concrete wellhead apron, and protecting the rope loop from contamination.',
    inputs: [
      makeResource('G-00086', '1', 'PVC rising main, UV-resistant piston rope & grooved drive wheel', 'Pipe whose outer diameter suits the lift (about 32 mm for 5–10 m, 25 mm for 10–20 m, 20 mm for 20–35 m), molded rubber or PE piston washers, and a rope guide block for the bottom.', ['src-practica-rope-pump']),
      makeResource('G-00017', '1', 'sanitary sloped concrete/lime well apron & cover', 'Sealed well slab keeping surface runoff and dirty hands out of the well shaft.', ['src-practica-rope-pump', 'src-who-hwts-2011']),
    ],
    outputs: [makeResource('G-00150', '1', 'operational manual rope pump wellhead', 'Sanitary hand-cranked rope-and-washer water-lifting pump capable of reliable community maintenance.', ['src-practica-rope-pump'])],
    tools: ['G-00085'],
    steps: [
      atomicStep('MD000003-s1', 'Choose the pipe for the depth',
        'Select the rising-main pipe diameter based on static water depth so that crank handle force stays comfortable for users (smaller pipe ID for deeper lifts).',
        ['src-practica-rope-pump'],
        {},
        [makeFailure('MD000003-f1', 'Medium', 'Water drains back down rapidly or crank feels impossibly heavy.', 'Washers shrank or wore until the gap was wider than about 1 mm, or the rising-main pipe was too wide for the depth of the well.', 'Replace worn washers to snug sliding fit or downsize pipe ID for deep wells.', ['src-practica-rope-pump'])]
      ),
      atomicStep('MD000003-s1b', 'Tie the washers on the rope',
        'Tie snug-fitting beveled washers (~1 mm clearance inside the pipe) securely at ~1 m intervals along durable braided PP/PE rope.',
        ['src-practica-rope-pump'],
        {
          kinesthetic: aiClaim('Hand crank turns smoothly at steady cadence delivering continuous water column flow without harsh rope jerking.', ['src-practica-rope-pump']),
        },
        []
      ),
      atomicStep('MD000003-s1c', 'Anchor the guide box',
        'Anchor the smooth ceramic or PVC guide box below the lowest seasonal water level.',
        ['src-practica-rope-pump'],
        {
          visual: aiClaim('Pistons enter the flared bottom guide smoothly and discharge steady water through the T-spout.', ['src-practica-rope-pump']),
        },
        []
      ),
      atomicStep('MD000003-s2', 'Pour a sloped apron',
        'Pour a raised, outwardly sloped sanitary apron around the well casing with a drainage channel away from the wellhead.',
        ['src-practica-rope-pump', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Spilled pump water drains rapidly away down the sloped apron with zero puddles pooling near the well casing.', ['src-practica-rope-pump']),
        },
        []
      ),
      atomicStep('MD000003-s2b', 'Fit a locked cover',
        'Fit a lockable hinged well cover with a tight pulley housing shield so dust, birds, and dirty hands never touch the wet return rope.',
        ['src-practica-rope-pump', 'src-who-hwts-2011'],
        {},
        [makeFailure('MD000003-f2', 'High', 'Well water becomes bacteriologically contaminated shortly after installation.', 'Open unshielded well top or flat apron allowed muddy surface runoff and animal waste to wash straight into the aquifer.', 'Seal casing top completely, slope concrete apron ≥2% outward, and shield the rope path inside a closed cover box.', ['src-practica-rope-pump', 'src-who-hwts-2011'])]
      ),
      atomicStep('MD000003-s2c', 'Tension the drive pulley',
        'Tension the drive pulley cleanly.',
        ['src-practica-rope-pump', 'src-who-hwts-2011'],
        {
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        []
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
    sources: ['src-openstax-simple-machines', 'src-khk-gears', 'src-browning-vbelt', 'src-doe-vbelt-tip', 'src-osha-1910-219'],
    summary: 'Use meshed gears or a V-belt to change the speed of a shaft. A slower output can give a larger turning force, but never more work than was put in. Line up the pulleys, set the belt tension, and guard every moving part.',
    inputs: [
      makeResource('G-00117', '1', 'matched gearset or V-belt & pulley pair', 'Gears that mesh with each other, or pulleys (sheaves) with unworn grooves and belts that fit them.', ['src-khk-gears', 'src-browning-vbelt']),
    ],
    outputs: [makeResource('G-00133', '1', 'aligned speed-reduction mechanical drivetrain', 'A guarded drive that turns the output shaft at the planned speed.', ['src-khk-gears', 'src-osha-1910-219'])],
    tools: ['G-00118', 'G-00085'],
    steps: [
      atomicStep('ME000001-s1', 'Work out the speed ratio',
        'Work out the speed ratio of the gears: teeth on the driven gear ÷ teeth on the driver. A ratio above 1 slows the output, and an idler gear between the two does not change it.',
        ['src-khk-gears', 'src-browning-vbelt'],
        {},
        []
      ),
      atomicStep('ME000001-s1b', 'Leave backlash',
        'Leave some backlash (play between the teeth), which gears need to turn smoothly.',
        ['src-khk-gears', 'src-browning-vbelt'],
        {},
        []
      ),
      atomicStep('ME000001-s1c', 'Line up the pulleys',
        'Hold a straightedge or string across the outside faces of both V-belt pulleys and adjust them until it touches at four points; the belt may enter a pulley at most 1/2 degree out of line.',
        ['src-khk-gears', 'src-browning-vbelt'],
        {
          visual: aiClaim('The straightedge touches the two pulleys at four points.', ['src-browning-vbelt']),
        },
        []
      ),
      atomicStep('ME000001-s1d', 'Fit the belt',
        'Move the pulleys closer together to fit the belt, and never pry it on.',
        ['src-khk-gears', 'src-browning-vbelt'],
        {},
        []
      ),
      atomicStep('ME000001-s1e', 'Set the belt tension',
        'Tighten the belt until the force in the table of the maker moves it by 1/64 of its free span.',
        ['src-khk-gears', 'src-browning-vbelt'],
        {
          auditory: revisedUnknownClaim('The sources read for this step give no sound cue.'),
        },
        [makeFailure('ME000001-f1', 'High', 'The belt wears out quickly, or a bearing or shaft fails early.', 'The belt is too tight or too loose. A loose belt vibrates and slips. An overtight belt wears and overloads the bearings.', 'Use the lowest tension at which the belt does not slip at peak load. Check it again after the first minutes, after 8, 24 and 100 hours, and then every 3 to 6 months.', ['src-doe-vbelt-tip', 'src-browning-vbelt'])]
      ),
      atomicStep('ME000001-s2', 'Lock out the power',
        'Switch off and lock out the power before you work on the drive.',
        ['src-osha-1910-219', 'src-browning-vbelt'],
        {},
        []
      ),
      atomicStep('ME000001-s2b', 'Cover keys and setscrews',
        'Make every projecting key and setscrew flush, or cover it with metal.',
        ['src-osha-1910-219', 'src-browning-vbelt'],
        {},
        []
      ),
      atomicStep('ME000001-s2c', 'Guard the gears and pulleys',
        'Enclose the gears completely or fit a standard guard, and guard every pulley that is within 7 feet (2.1 m) of the floor.',
        ['src-osha-1910-219', 'src-browning-vbelt'],
        {
          visual: aiClaim('Guards cover the gears, the belt and its pulleys, and no key or setscrew sticks out.', ['src-osha-1910-219']),
        },
        []
      ),
      atomicStep('ME000001-s2d', 'Turn the drive by hand',
        'Turn the pulleys by hand for several turns to even out the belt tension.',
        ['src-osha-1910-219', 'src-browning-vbelt'],
        {},
        [makeFailure('ME000001-f2', 'High', 'The belt slips and the driven machine loses speed.', 'The belt is too loose, or the pulley grooves are worn.', 'Set the tension again and replace worn pulleys. Do not use belt dressing. Replace all the belts of a set together.', ['src-doe-vbelt-tip', 'src-browning-vbelt'])]
      ),
      atomicStep('ME000001-s2e', 'Switch on with all guards in place',
        'Switch on only with all guards in place.',
        ['src-osha-1910-219', 'src-browning-vbelt'],
        {
          olfactory: revisedUnknownClaim('The sources read for this step give no smell cue.'),
        },
        []
      ),
    ],
    safety: [
      aiClaim('ENTANGLEMENT HAZARD: exposed belts, pulleys, gears and setscrews can cause severe injury or death. Never run a drive without its guards, and lock out the power before you install, inspect or adjust it.', ['src-browning-vbelt', 'src-osha-1910-219']),
    ],
    successCriteria: ['The output turns at the planned speed, the pulleys are in line, the belt does not slip at peak load, and every guard is in place.'],
    outputSpecification: 'A guarded drive with a record of its speed ratio, belt span, deflection and force, and the dates of its tension checks.',
    dependencies: [{ nodeId: 'MA000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'ME000002',
    title: 'Precision Metrology: Vernier Calipers, Micrometers & Measurement Uncertainty',
    epoch: 'Industrial',
    tags: ['Tools', 'Materials'],
    sources: ['src-army-tm9-243', 'src-nist-tn-1297'],
    summary: 'Measure machined and fabricated components accurately to 0.02–0.01 mm using vernier calipers and outside micrometers per Joint-Service TM 9-243, including anvil zeroing, ratchet-thimble constant pressure, parallax avoidance, and NIST TN 1297 Type A/B uncertainty recording.',
    inputs: [
      makeResource('G-00151', '1', 'clean deburred mechanical workpiece', 'Deburred, wiped metal/polymer/ceramic test specimen equilibrated to room temperature (~20°C).', ['src-army-tm9-243']),
    ],
    outputs: [makeResource('G-00134', '1', 'dimensionally certified part & inspection log', 'Part verified against drawing tolerances with recorded mean measurement and uncertainty (±).', ['src-army-tm9-243', 'src-nist-tn-1297'])],
    tools: ['G-00118', 'G-00108'],
    steps: [
      atomicStep('ME000002-s1', 'Clean the part and the anvils',
        'Clean both the workpiece and the instrument jaws or anvils with a lint-free cloth. Never trap grit on micrometer faces.',
        ['src-army-tm9-243'],
        {},
        []
      ),
      atomicStep('ME000002-s1b', 'Check the zero',
        'Close the micrometer gently using ONLY the friction or ratchet thimble (3 clicks) to verify exact 0.00 mm zero alignment (or check it against a gauge block).',
        ['src-army-tm9-243'],
        {
          auditory: aiClaim('Micrometer ratchet thimble produces 2–3 uniform soft clicks guaranteeing repeatable light contact force (~5–10 N).', ['src-army-tm9-243']),
        },
        []
      ),
      atomicStep('ME000002-s1c', 'Measure squarely',
        'Align the jaws squarely perpendicular to the part axis without cocking or forcing.',
        ['src-army-tm9-243'],
        {
          tactile: aiClaim('Caliper jaws seat flat across cylinder diameters with minimal thumb drag—forcing jaws springs the beam and reads undersized.', ['src-army-tm9-243']),
        },
        [makeFailure('ME000002-f1', 'Medium', 'Repeated measurements on the same shaft differ by 0.05–0.20 mm.', 'Cranking the micrometer barrel directly instead of the ratchet thimble compressed the frame/part, or caliper jaws were tilted obliquely across the shaft.', 'Always use the ratchet thimble at uniform 3-click torque and rock cylindrical measurements gently to find true perpendicular minimum/diameter.', ['src-army-tm9-243'])]
      ),
      atomicStep('ME000002-s2', 'Read the scale straight on',
        'Read the main sleeve scale plus the aligned vernier or thimble division, looking strictly perpendicular to avoid parallax error.',
        ['src-army-tm9-243', 'src-nist-tn-1297'],
        {
          visual: aiClaim('Vernier graduation line aligns crisply with main beam line when viewed straight-on under good diffuse lighting.', ['src-army-tm9-243']),
        },
        [makeFailure('ME000002-f2', 'Medium', '0.50 mm or 0.025 in reading error on outside micrometer.', 'Miscounting half-millimeter (0.5 mm) or 0.025 in sleeve subdivisions exposed just beside the thimble edge.', 'Count whole millimeters first, confirm whether the 0.5 mm lower mark is clearly visible before adding the thimble reading, and double-check against a second pass.', ['src-army-tm9-243'])]
      ),
      atomicStep('ME000002-s2b', 'Repeat at least three times',
        'Take ≥3 independent measurements across orientations, which detects out-of-roundness and taper.',
        ['src-army-tm9-243', 'src-nist-tn-1297'],
        {},
        []
      ),
      atomicStep('ME000002-s2c', 'Report the mean and its uncertainty',
        'Report the mean with its combined standard uncertainty: the square root of the sum of the squares of the Type A part (scatter of the readings) and the Type B part (accuracy of the instrument).',
        ['src-army-tm9-243', 'src-nist-tn-1297'],
        {
          olfactory: unknownClaim('No olfactory cue applies to mechanical dimensional metrology.'),
        },
        []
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
      makeResource('G-00082', '500-2000', 'kg graded clay-sand-gravel earthen mix', 'Subsoil tested free of organic topsoil humus, balanced with coarse sand/aggregate to prevent excessive drying shrinkage.', ['src-nm-earthen-code']),
      makeResource('G-00022', '40-150', 'liters clean water (optimum ~8–11% moisture)', 'Controlled moisture added incrementally until passing the drop-ball compaction test.', ['src-nm-earthen-code']),
    ],
    outputs: [makeResource('G-00084', '1', 'compacted earthen wall section', 'Dense, crack-resistant earthen thermal-mass wall elevated on a waterproof masonry stem foundation.', ['src-nm-earthen-code'])],
    tools: ['G-00083'],
    steps: [
      atomicStep('PC000002-s1', 'Blend the soil',
        'Blend clean inorganic subsoil (free of roots and humus) with sharp sand or fine gravel (~15–25% clay binder).',
        ['src-nm-earthen-code'],
        {},
        [makeFailure('PC000002-f1', 'High', 'Wall develops wide vertical shrinkage cracks or soft crumbly layers.', 'Too much clay (>30%) and excess water caused drying shrinkage, or lifts were too dry to bond.', 'Test sample blocks first, cut overly fat clay with coarse sand/gravel, and keep rammed moisture strictly at optimum drop-ball consistency.', ['src-nm-earthen-code'])]
      ),
      atomicStep('PC000002-s1b', 'Wet it step by step',
        'Wet the mix incrementally until a tightly squeezed fist-sized ball holds its shape cleanly without wetting your palm.',
        ['src-nm-earthen-code'],
        {
          tactile: aiClaim('Optimum-moisture rammed earth feels barely damp like crumbly brown sugar, leaving palms clean rather than muddy.', ['src-nm-earthen-code']),
        },
        []
      ),
      atomicStep('PC000002-s1c', 'Drop the ball',
        'Drop the ball from waist height onto hard ground: it should shatter into 3–5 firm chunks, not flatten muddy or dust dry.',
        ['src-nm-earthen-code'],
        {
          visual: aiClaim('Dropped test ball breaks cleanly into a few cohesive lumps instead of flattening like wet mud or exploding into dry powder.', ['src-nm-earthen-code']),
        },
        []
      ),
      atomicStep('PC000002-s2', 'Build a damp-proof stem wall',
        'Construct a stone or concrete foundation stem wall rising at least 15–30 cm above finished grade with a damp-proof membrane, so groundwater cannot wick into earthen walls.',
        ['src-nm-earthen-code'],
        {},
        []
      ),
      atomicStep('PC000002-s2b', 'Brace the formwork',
        'Set up and brace the formwork rigidly.',
        ['src-nm-earthen-code'],
        {},
        []
      ),
      atomicStep('PC000002-s2c', 'Tamp in lifts',
        'Tamp loose ~15 cm lifts down to ~9–10 cm until the tampers ring solidly.',
        ['src-nm-earthen-code'],
        {
          auditory: aiClaim('Lift compaction is complete when repeated tamper strikes shift from a dull thud to a sharp crisp solid ring.', ['src-nm-earthen-code']),
        },
        []
      ),
      atomicStep('PC000002-s2d', 'Tie the top with a bond beam',
        'Finish the top courses with a continuous structural bond beam under wide overhanging roof eaves ("good boots and a good hat").',
        ['src-nm-earthen-code'],
        {
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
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
      makeResource('G-00006', '2', 'seasoned straight-grained timber members', 'Kiln- or air-seasoned lumber (~8–12% indoor / <18% outdoor MC) squared and surfaced flat.', ['src-usda-wood-handbook']),
    ],
    outputs: [makeResource('G-00138', '1', 'fitted mortise-and-tenon structural timber joint', 'Tight-shouldered interlocking wood joint aligned parallel to grain without split cheeks.', ['src-usda-wood-handbook'])],
    tools: ['G-00085', 'G-00118'],
    steps: [
      atomicStep('PC000003-s1', 'Flatten the back',
        'Polish the back face near the cutting edge dead-flat on a fine abrasive stone first.',
        ['src-army-tm9-243', 'src-usda-wood-handbook'],
        {},
        []
      ),
      atomicStep('PC000003-s1b', 'Hone the bevel to a burr',
        'Hone the beveled face consistently at 25–30° on medium then fine stones until a continuous microscopic wire burr is felt along the entire back edge.',
        ['src-army-tm9-243', 'src-usda-wood-handbook'],
        {
          tactile: aiClaim('Fingertip swept lightly away from the back edge detects a tiny uniform burr wire across 100% of width prior to stropping; after stropping, edge feels silky-keen and catches lightly on a thumbnail test without slipping.', ['src-army-tm9-243']),
        },
        [makeFailure('PC000003-f1', 'Medium', 'Chisel skates over wood fibers or crushes end-grain instead of shearing.', 'Rounded rocked honing angle ("belly" on bevel) or remaining wire burr folded over.', 'Maintain steady wrist lock (or honing guide), flatten back dead-flat, and alternate light finishing strokes until burr snaps off cleanly.', ['src-army-tm9-243'])]
      ),
      atomicStep('PC000003-s1c', 'Remove the burr',
        'Strop the back flat on fine stone or leather until the burr detaches cleanly, leaving a mirror edge.',
        ['src-army-tm9-243', 'src-usda-wood-handbook'],
        {
          visual: aiClaim('Bevel shows an even mirror band across the entire edge with zero bright flat spot reflecting overhead light.', ['src-army-tm9-243']),
        },
        []
      ),
      atomicStep('PC000003-s2', 'Knife the shoulder lines',
        'Scribe the joint shoulders cleanly around all four faces with a marking knife, which severs the surface fibers.',
        ['src-usda-wood-handbook'],
        {},
        []
      ),
      atomicStep('PC000003-s2b', 'Saw on the waste side',
        'Saw slightly proud of the gauge lines on the waste side.',
        ['src-usda-wood-handbook'],
        {},
        []
      ),
      atomicStep('PC000003-s2c', 'Chop the mortise',
        'Chop the mortise cleanly to ~1/3 of the beam thickness.',
        ['src-usda-wood-handbook'],
        {},
        []
      ),
      atomicStep('PC000003-s2d', 'Pare the tenon to fit',
        'Pare the tenon cheeks flat until the joint seats snug by firm hand or mallet pressure without forcing the mortise cheeks apart.',
        ['src-usda-wood-handbook'],
        {
          kinesthetic: aiClaim('Tenon slides smoothly home under firm hand or light wooden-mallet taps without splitting the mortise cheek.', ['src-usda-wood-handbook']),
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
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
      makeResource('G-00087', '2-5', 'kg clean white hardwood ash + soft rainwater', 'Fine white ash from uncontaminated hardwood (never treated/painted wood), leached into amber alkali lye.', ['src-openstax-orgchem-soap']),
      makeResource('G-00088', '0.5-1.5', 'kg clean plant oil or rendered tallow', 'Filtered triglyceride oil/fat free of salt, burned food bits, or rancidity.', ['src-openstax-orgchem-soap']),
    ],
    outputs: [makeResource('G-00089', '0.7-2.0', 'kg cured soap', 'Fully saponified, excess-alkali-free soap bars/paste cured for safe skin and sanitation washing.', ['src-openstax-orgchem-soap'])],
    tools: [],
    steps: [
      atomicStep('CC000001-s1', 'Pack the ash over a filter bed',
        'Pack clean white hardwood ash over a straw-and-sand filter bed inside an alkali-resistant wooden, stainless, or HDPE barrel.',
        ['src-openstax-orgchem-soap', 'src-usgs-mcs-clays-lime'],
        {},
        []
      ),
      atomicStep('CC000001-s1b', 'Percolate soft water',
        'Percolate soft rainwater slowly until dark amber potash solution drains.',
        ['src-openstax-orgchem-soap', 'src-usgs-mcs-clays-lime'],
        {
          tactile: aiClaim('Caution—only test diluted trace with gloved awareness: alkali feels distinctly slippery because it saponifies skin oils instantly (rinse immediately with plenty of clean water if touched!).', ['src-openstax-orgchem-soap']),
        },
        []
      ),
      atomicStep('CC000001-s1c', 'Boil down the lye',
        'Boil the solution down in stainless or cast iron (NEVER aluminum, which dissolves violently generating H2 gas!) until a fresh raw egg floats ~2 cm above the surface (or titrate it, or check its specific gravity).',
        ['src-openstax-orgchem-soap', 'src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Filtered lye runs clear tea-amber free of suspended soot; egg/hydrometer float confirms high dissolved carbonate/hydroxide density.', ['src-openstax-orgchem-soap']),
        },
        [makeFailure('CC000001-f1', 'High', 'Aluminum pot corrodes rapidly emitting flammable hydrogen gas, or lye stays too weak to saponify.', 'Aluminum reacts vigorously with strong alkali; or coal/softwood ash or hard mineral water prevented potassium carbonate concentration.', 'Use ONLY stainless steel, cast iron, glass, or HDPE containers with pure hardwood ash and soft rainwater.', ['src-openstax-orgchem-soap'])]
      ),
      atomicStep('CC000001-s1d', 'Causticize with slaked lime if wanted',
        'Optionally react the lye with slaked lime, Ca(OH)2, to convert K2CO3 into stronger KOH.',
        ['src-openstax-orgchem-soap', 'src-usgs-mcs-clays-lime'],
        {},
        []
      ),
      atomicStep('CC000001-s2', 'Blend warm fat into the lye',
        'Blend warm melted fats (~40–50°C) slowly into measured alkali lye, keeping a ~5% excess fat "superfat" margin when using standardized NaOH/KOH ratios.',
        ['src-openstax-orgchem-soap'],
        {},
        [makeFailure('CC000001-f2', 'High', 'Finished soap separates into greasy oil and caustic wet pockets ("lye-heavy" burn hazard).', 'Inaccurate alkali-to-fat stoichiometry or incomplete mixing allowed phases to separate before saponification locked emulsion.', 'Mix thoroughly to stable trace, maintain gentle warmth during gel phase, and verify cured pH (~9–10.5 via pH strip); never use caustic pH >12 soap on skin—re-batch with extra oil or reserve strictly for scrubbing.', ['src-openstax-orgchem-soap'])]
      ),
      atomicStep('CC000001-s2b', 'Stir to trace',
        'Stir steadily until the emulsion thickens to a pudding-like "trace".',
        ['src-openstax-orgchem-soap'],
        {
          visual: aiClaim('Stirred batter leaves a distinct surface ribbon ("trace") for 2–3 seconds before settling back flat.', ['src-openstax-orgchem-soap']),
        },
        []
      ),
      atomicStep('CC000001-s2c', 'Mold and insulate',
        'Pour the soap into molds and insulate it 24–48 hours for gel saponification.',
        ['src-openstax-orgchem-soap'],
        {},
        []
      ),
      atomicStep('CC000001-s2d', 'Cure and check the pH',
        'Slice the soap and cure it in open air 4–6 weeks, checking its pH before skin use.',
        ['src-openstax-orgchem-soap'],
        {
          olfactory: aiClaim('Sharp harsh lye odor fades into mild clean fat-soap scent as cure completes.', ['src-openstax-orgchem-soap']),
        },
        []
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
    sources: ['src-nichols-distillation', 'src-who-hwts-2011', 'src-epa-gac-water'],
    summary: 'Separate volatile liquids or purify water from non-volatile salts, heavy metals, and pathogens via controlled boiling vaporization and counter-flow condensation using boiling chips, atmospheric venting, and strict ignition exclusion for organic distillates.',
    inputs: [
      makeResource('G-00022', '1-10', 'liters impure feed water (or aqueous mixture)', 'Brackish, salty, or mineral-laden feed liquid free of volatile toxic solvents when producing drinking water.', ['src-who-hwts-2011']),
    ],
    outputs: [makeResource('G-00091', '0.7-8', 'liters condensed distillate', 'Low-TDS vapor-condensed distillate collected cleanly without carryover splash.', ['src-who-hwts-2011'])],
    tools: ['G-00090', 'G-00042'],
    steps: [
      atomicStep('CC000002-s1', 'Part-fill the boiler and add boiling stones',
        'Fill the boiler one-third to one-half full and add a few boiling stones to prevent bumping.',
        ['src-nichols-distillation'],
        {
          tactile: plainUnknownClaim('No sourced touch cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('CC000002-s1b', 'Check that the system is open',
        'Make sure that the receiver end is open to the air: never heat a closed system.',
        ['src-nichols-distillation'],
        {},
        [makeFailure('CC000002-f1', 'High', 'Violent boiling bump splashes raw feed liquid over into clean distillate, or pressure builds inside still.', 'There were no boiling stones, the boiler was too full to control the boil, or the outlet was blocked.', 'Add boiling stones before heating, fill the boiler no more than half full, and keep the receiver end open to the air.', ['src-nichols-distillation'])]
      ),
      atomicStep('CC000002-s1c', 'Run the condenser water',
        'Feed cooling water into the lower arm of the condenser and let it drain from the upper arm.',
        ['src-nichols-distillation'],
        {
          visual: aiClaim('The liquid boils steadily without bumping, and distillate collects at about 1 drop per second on a laboratory scale.', ['src-nichols-distillation']),
        },
        []
      ),
      atomicStep('CC000002-s2', 'Watch the head temperature',
        'Monitor the vapor head temperature continuously.',
        ['src-who-hwts-2011', 'src-nichols-distillation'],
        {},
        []
      ),
      atomicStep('CC000002-s2b', 'Discard the first fraction',
        'When purifying water from brackish or contaminated feeds, discard initial volatile traces if present.',
        ['src-who-hwts-2011', 'src-nichols-distillation'],
        {},
        [makeFailure('CC000002-f2', 'High', 'Volatile chemical contaminants (e.g. fuel/pesticides with lower boiling points) carry over into distilled drinking water.', 'Simple distillation removes non-volatile salts/metals/microbes, NOT low-boiling volatile organic compounds (VOCs) that vaporize alongside steam.', 'Use clean source water free of petrochemical/solvent spills, or polish water distillate through Granular Activated Carbon (GAC).', ['src-who-hwts-2011', 'src-epa-gac-water'])]
      ),
      atomicStep('CC000002-s2c', 'Collect the plateau fraction',
        'Collect the condensate while the head temperature stays on its steady plateau.',
        ['src-who-hwts-2011', 'src-nichols-distillation'],
        {
          visual: aiClaim('Distillate remains crystal clear; TDS meter on water distillate drops near 0–10 ppm.', ['src-who-hwts-2011']),
        },
        []
      ),
      atomicStep('CC000002-s2d', 'Stop before the boiler runs dry',
        'Shut off the heat BEFORE the boiler boils dry, so concentrated residues never scorch or crack the vessel.',
        ['src-who-hwts-2011', 'src-nichols-distillation'],
        {
          auditory: aiClaim('Sudden pitch shift to dry crackling warns pot is nearly empty—kill heat immediately.', ['src-who-hwts-2011']),
        },
        []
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
      makeResource('G-00092', '1-5', 'kg blended soda-lime glass batch', 'Low-iron washed silica sand (~72%), soda ash flux (~14%), and powdered limestone stabilizer (~12%) weighed dry and mixed.', ['src-cmog-glass-annealing', 'src-usgs-mcs-clays-lime']),
      makeResource('G-00014', '15-40', 'kg high-heat charcoal / furnace fuel', 'High-density fuel sustaining >1150–1350°C inside a refractory crucible furnace.', ['src-cmog-glass-annealing', 'src-fao-charcoal-41']),
    ],
    outputs: [makeResource('G-00093', '0.8-4', 'kg annealed soda-lime glassware', 'Stress-relieved transparent or translucent soda-lime glass free of spontaneous thermal fracture.', ['src-cmog-glass-annealing'])],
    tools: ['G-00035', 'G-00036', 'G-00042'],
    steps: [
      atomicStep('CC000003-s1', 'Preheat the crucible',
        'Preheat a clean refractory crucible smoothly.',
        ['src-cmog-glass-annealing', 'src-usgs-mcs-clays-lime'],
        {
          tactile: plainUnknownClaim('No sourced touch cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('CC000003-s1b', 'Charge the batch in portions',
        'Charge the blended soda-lime batch incrementally as each melt compacts (~1100–1350°C—soda lowers silica melting point from >1700°C while limestone prevents water-soluble "waterglass" dissolution).',
        ['src-cmog-glass-annealing', 'src-usgs-mcs-clays-lime'],
        {},
        [makeFailure('CC000003-f1', 'High', 'Cooled glass dissolves slowly or turns cloudy white when washed in water ("sick glass").', 'Limestone (CaO) stabilizer was omitted or under-dosed, yielding water-soluble sodium silicate.', 'Maintain ~10–12% calcium carbonate alongside soda flux in the dry batch formula.', ['src-cmog-glass-annealing'])]
      ),
      atomicStep('CC000003-s1c', 'Hold until the melt is clear',
        'Hold at peak temperature to allow CO2 decomposition bubbles ("seed") to rise and fine clear.',
        ['src-cmog-glass-annealing', 'src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Molten pool settles from frothy bubbling foam into smooth glowing honey-like clear orange liquid.', ['src-cmog-glass-annealing']),
        },
        []
      ),
      atomicStep('CC000003-s2', 'Move the hot glass to the annealing kiln',
        'Immediately after forming, transfer the hot glass into a preheated annealing kiln held at ~480–520°C (where viscosity ~10¹³ Poise relaxes internal atomic stress without slumping the shape).',
        ['src-cmog-glass-annealing'],
        {},
        []
      ),
      atomicStep('CC000003-s2b', 'Soak',
        'Soak for 30–60+ minutes depending on wall thickness.',
        ['src-cmog-glass-annealing'],
        {},
        [makeFailure('CC000003-f2', 'High', 'Formed glass explodes spontaneously minutes or days after cooling.', 'Skipped annealing soak or cooled rapidly across the 520→450°C glass transition, locking massive permanent tension inside thick zones.', 'Always soak formed soda-lime pieces at ~500°C and ramp cooling slowly past the strain point (~450°C) before room exposure.', ['src-cmog-glass-annealing'])]
      ),
      atomicStep('CC000003-s2c', 'Cool slowly through the strain point',
        'Cool slowly through the strain point (~450°C) down to ambient before opening.',
        ['src-cmog-glass-annealing'],
        {
          auditory: aiClaim('Sharp spontaneous "ping" cracks during fast cooling mean annealing soak/cooling rate was too rapid for wall thickness.', ['src-cmog-glass-annealing']),
          visual: aiClaim('Annealed glass shows uniform smooth cross-section under polarized light check (or survives gentle tap/warm-water rinse without spontaneous cracking).', ['src-cmog-glass-annealing']),
        },
        []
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
    sources: ['src-nchfp-sauerkraut', 'src-nchfp-safe-canning', 'src-fao-bulletin-134'],
    summary: 'Preserve shredded cabbage as sauerkraut: mix in salt at 2–2.5% of its weight, keep it below the brine, and let lactic acid bacteria bring it below pH 4.6, the limit above which Clostridium botulinum can grow. Vinegar preserves through acidity too; it is made in two stages, in which yeasts turn sugar into alcohol and Acetobacter, which needs air, turns the alcohol into acetic acid.',
    inputs: [
      makeResource('G-00094', '1-5', 'kg shredded cabbage, plus 20–25 g salt per kg', 'Fresh shredded cabbage with canning or pickling salt at 2–2.5% of its weight (20–25 g per kg). This amount is for sauerkraut: follow a tested recipe for any other vegetable, because brined pickles need far more salt.', ['src-fao-bulletin-134', 'src-nchfp-sauerkraut']),
    ],
    outputs: [makeResource('G-00095', '1-5', 'kg fermented cabbage (pH < 4.6)', 'Fully fermented sauerkraut with a measured pH below 4.6.', ['src-nchfp-sauerkraut', 'src-nchfp-safe-canning'])],
    tools: ['G-00108'],
    steps: [
      atomicStep('CC000004-s1', 'Weigh and mix in the salt',
        'Weigh the shredded cabbage and mix in canning or pickling salt at 2–2.5% of its weight (20–25 g per kg). The USDA recipe measures 3 tablespoons for every 5 pounds (2.3 kg).',
        ['src-fao-bulletin-134', 'src-nchfp-sauerkraut'],
        {},
        []
      ),
      atomicStep('CC000004-s1b', 'Pack the cabbage',
        'Pack the cabbage firmly into a suitable fermentation container with 4 to 5 inches (10–13 cm) of space above it.',
        ['src-fao-bulletin-134', 'src-nchfp-sauerkraut'],
        {},
        []
      ),
      atomicStep('CC000004-s1c', 'Top up with brine if needed',
        'If the juice does not cover the cabbage, add boiled and cooled brine made with 1½ tablespoons of salt per quart (0.95 L) of water.',
        ['src-fao-bulletin-134', 'src-nchfp-sauerkraut'],
        {},
        []
      ),
      atomicStep('CC000004-s1d', 'Weigh the cabbage down',
        'Weigh the cabbage down below the brine.',
        ['src-fao-bulletin-134', 'src-nchfp-sauerkraut'],
        {
          visual: aiClaim('Brine covers all of the cabbage, and bubbles show that it is fermenting.', ['src-nchfp-sauerkraut']),
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
        },
        [makeFailure('CC000004-f1', 'High', 'Scum or mold forms on the surface, or the cabbage spoils.', 'Cabbage stood above the brine, or there was too little salt, which upsets the normal sequence of fermentation.', 'Keep all of the cabbage below the brine, check it 2 to 3 times a week and remove scum as it forms, and never cut back the salt. Throw away any batch with mold.', ['src-nchfp-sauerkraut', 'src-fao-bulletin-134'])]
      ),
      atomicStep('CC000004-s2', 'Ferment until bubbling stops',
        'Keep the container at 70–75°F (21–24°C) for about 3 to 4 weeks, or at 60–65°F (16–18°C) for 5 to 6 weeks, and leave it undisturbed until bubbling stops.',
        ['src-nchfp-sauerkraut', 'src-nchfp-safe-canning'],
        {
          auditory: aiClaim('Bubbling slows and stops when fermentation is complete.', ['src-nchfp-sauerkraut']),
        },
        [makeFailure('CC000004-f2', 'Medium', 'Sauerkraut turns soft, or fermentation stalls before the pH falls below 4.6.', 'Above 75°F (24°C) sauerkraut may become soft, and below 60°F (16°C) it may not ferment.', 'Ferment at 70–75°F (21–24°C) with salt weighed at 2–2.5%, and throw away any batch that does not fall below pH 4.6.', ['src-nchfp-sauerkraut', 'src-fao-bulletin-134', 'src-nchfp-safe-canning'])]
      ),
      atomicStep('CC000004-s2b', 'Measure the pH',
        'Measure the brine with a calibrated meter or pH strips: it must read below pH 4.6.',
        ['src-nchfp-sauerkraut', 'src-nchfp-safe-canning'],
        {
          visual: aiClaim('The pH reading is clearly below 4.6, with a margin for the error of the strip or meter.', ['src-nchfp-safe-canning']),
        },
        []
      ),
      atomicStep('CC000004-s2c', 'Refrigerate or can',
        'Keep finished sauerkraut tightly covered in a refrigerator, or can it by a tested recipe.',
        ['src-nchfp-sauerkraut', 'src-nchfp-safe-canning'],
        {},
        []
      ),
    ],
    safety: [
      'CRITICAL BOTULISM & GLAZE SAFETY: Clostridium botulinum thrives in low-acid (pH > 4.6), oxygen-free environments. Always weigh salt accurately, verify final pH < 4.6, NEVER use lead-glazed antique crocks (acid leaches lead), and discard any batch with foul odor, sliminess, or fuzzy mold.',
    ],
    successCriteria: ['The cabbage stayed below the brine, bubbling has stopped, and the measured final pH is below 4.6.'],
    outputSpecification: 'Sauerkraut with a record of the cabbage and salt weights, fermentation temperature and days, and the measured final pH.',
    dependencies: [],
  }),

  makeNode({
    id: 'CD000001',
    title: 'Acid-Base Titration, Equivalence Indicators & Alkalinity Analysis',
    epoch: 'Industrial',
    tags: ['Chemical', 'Tools'],
    sources: ['src-openstax-acid-base', 'src-libretexts-buret', 'src-mit-volumetric', 'src-nist-tn-1297'],
    summary: 'Find the concentration of an acid or base by adding a solution of known concentration from a burette until an indicator shows that the reaction is complete.',
    inputs: [
      makeResource('G-00119', '50-200', 'mL standardized titrant & matched pH indicator', 'Titrant of known concentration, and an indicator that changes colour on the steep part of the titration curve. Phenolphthalein turns pink above about pH 8.3.', ['src-openstax-acid-base']),
      makeResource('G-00022', '25', 'mL analyte sample (vinegar, water, or alkali)', 'An exact volume of the sample in an Erlenmeyer flask, measured with a volumetric pipette.', ['src-libretexts-buret', 'src-mit-volumetric']),
    ],
    outputs: [makeResource('G-00152', '1', 'quantitative molarity / alkalinity assay', 'The concentration of the sample with its uncertainty, from repeated titrations.', ['src-openstax-acid-base', 'src-nist-tn-1297'])],
    tools: ['G-00120', 'G-00108'],
    steps: [
      atomicStep('CD000001-s1', 'Rinse the burette',
        'Rinse the burette with water and then with titrant, so that titrant coats the inside and runs through the tip.',
        ['src-libretexts-buret', 'src-mit-volumetric', 'src-openstax-acid-base'],
        {},
        []
      ),
      atomicStep('CD000001-s1b', 'Fill it and clear the tip',
        'Fill the burette above the zero mark, clear any air bubbles from the tip, and let it run down to about zero.',
        ['src-libretexts-buret', 'src-mit-volumetric', 'src-openstax-acid-base'],
        {
          tactile: revisedUnknownClaim('The sources read for this step give no touch cue.'),
        },
        [makeFailure('CD000001-f1', 'Medium', 'The measured volume of titrant is wrong.', 'An air bubble was trapped in the tip of the burette, or the scale was read from above or below eye level.', 'Clear the bubbles before you write down the starting value: turn the valve quickly back and forth. Always read at eye level.', ['src-mit-volumetric', 'src-libretexts-buret'])]
      ),
      atomicStep('CD000001-s1c', 'Record the starting value',
        'Write down the starting value. Read the bottom of the meniscus at eye level, to the nearest 0.01 mL.',
        ['src-libretexts-buret', 'src-mit-volumetric', 'src-openstax-acid-base'],
        {
          visual: aiClaim('The bottom of the meniscus is level with your eye, and there is no air bubble in the tip.', ['src-mit-volumetric', 'src-libretexts-buret']),
        },
        []
      ),
      atomicStep('CD000001-s1d', 'Add the indicator',
        'Add the indicator to the measured sample. For a weak acid titrated with a strong base, phenolphthalein is suitable and methyl orange is not.',
        ['src-libretexts-buret', 'src-mit-volumetric', 'src-openstax-acid-base'],
        {},
        []
      ),
      atomicStep('CD000001-s2', 'Do a quick first run',
        'Do a quick first run to find the approximate end point.',
        ['src-libretexts-buret', 'src-openstax-acid-base', 'src-nist-tn-1297'],
        {},
        []
      ),
      atomicStep('CD000001-s2b', 'Titrate slowly near the end point',
        'Repeat the titration slowly. Swirl the flask while you add titrant. When the bursts of colour last for more than a few seconds, slow down and add half-drops: let a drop form at the tip and wash it into the flask with distilled water.',
        ['src-libretexts-buret', 'src-openstax-acid-base', 'src-nist-tn-1297'],
        {
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('CD000001-s2c', 'Stop at the first lasting colour',
        'Stop at the first faint colour that stays.',
        ['src-libretexts-buret', 'src-openstax-acid-base', 'src-nist-tn-1297'],
        {
          visual: aiClaim('A faint, even colour stays in the flask. With phenolphthalein it is pink.', ['src-libretexts-buret', 'src-openstax-acid-base']),
        },
        [makeFailure('CD000001-f2', 'Medium', 'The final colour is strong instead of faint, so too much titrant was added.', 'The titrant was added too fast near the end point.', 'Use the quick first run to find the approximate volume, and add the last part slowly, in drops and half-drops.', ['src-libretexts-buret'])]
      ),
      atomicStep('CD000001-s2d', 'Calculate the concentration',
        'Calculate the concentration from the volumes and the balanced reaction, and use the scatter of the repeated results for the Type A uncertainty.',
        ['src-libretexts-buret', 'src-openstax-acid-base', 'src-nist-tn-1297'],
        {},
        []
      ),
    ],
    safety: [
      aiClaim('Never draw up any liquid with your mouth. Use a pipette bulb.', ['src-mit-volumetric']),
      revisedUnknownClaim('No source has been read yet on protective equipment and waste for the acids and bases used here. Follow the safety data sheet of each chemical.'),
    ],
    successCriteria: ['Repeated careful runs agree with each other, and the concentration is reported with its uncertainty.'],
    outputSpecification: 'A titration record with the titrant concentration, the start and end readings, the indicator, the calculated concentration and its uncertainty.',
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
      makeResource('G-00121', '1', 'pair inert electrodes & clean electrolyte cell', 'Inert graphite or platinum-titanium electrodes in dilute Na2SO4/K2CO3 (for H2/O2) or measured pure NaCl brine (for NaOCl), with physical gas-separation hoods.', ['src-openstax-electrolysis']),
      makeResource('G-00144', '3-12', 'V current-limited DC power supply', 'Regulated low-voltage DC power exceeding thermodynamic decomposition + overpotential (>1.8–2.5 V DC).', ['src-openstax-electrolysis']),
    ],
    outputs: [makeResource('G-00122', '1', 'separated electrolytic gas or NaOCl batch', 'Stoichiometrically quantified Faraday electrolysis output (2:1 H2:O2 volume or measured NaOCl concentration).', ['src-openstax-electrolysis'])],
    tools: ['G-00067'],
    steps: [
      atomicStep('CD000002-s1', 'Dissolve a chloride-free electrolyte',
        'For water splitting (2 H2O → 2 H2 + O2), dissolve a non-halide supporting electrolyte such as Na2SO4 or NaOH/K2CO3 (NEVER table salt NaCl if pure oxygen is expected, because Cl⁻ oxidizes preferentially at the anode to toxic chlorine gas!).',
        ['src-openstax-electrolysis'],
        {},
        [makeFailure('CD000002-f1', 'High', 'Pungent toxic green-yellow chlorine gas evolves instead of oxygen, or copper anode dissolves blue.', 'Using NaCl electrolyte with separated gas collection, or using sacrificial copper/steel anodes instead of inert carbon/platinum.', 'Use sulfate/carbonate/hydroxide electrolytes for H2/O2 splitting and strictly inert electrodes (graphite, stainless/nickel in alkali, or MMO/platinum-titanium).', ['src-openstax-electrolysis'])]
      ),
      atomicStep('CD000002-s1b', 'Place the electrodes under separate tubes',
        'Immerse separated inert graphite, nickel, or platinum-coated electrodes under separate inverted collection tubes.',
        ['src-openstax-electrolysis'],
        {},
        []
      ),
      atomicStep('CD000002-s1c', 'Apply the voltage',
        'Apply ≥2.0–4.0 V DC.',
        ['src-openstax-electrolysis'],
        {
          visual: aiClaim('Fine gas effervescence streams steadily from both electrodes with cathodic H2 gas collecting at 2× the molar volume of anodic O2.', ['src-openstax-electrolysis']),
          tactile: aiClaim('Electrolyte warms gently from I²R ohmic resistance; excessive boiling indicates too high voltage or undersized electrode spacing.', ['src-openstax-electrolysis']),
        },
        []
      ),
      atomicStep('CD000002-s2', 'Log current and time',
        'Measure the DC current and the elapsed seconds.',
        ['src-openstax-electrolysis'],
        {},
        []
      ),
      atomicStep('CD000002-s2b', 'Calculate the yield',
        'Compute the total charge Q = I·t and the theoretical molar yield (moles = Q / (n·F), F ≈ 96,485 C/mol e⁻).',
        ['src-openstax-electrolysis'],
        {
          visual: aiClaim('Collected H2:O2 meniscus ratio tracks close to 2:1 when parasitic side reactions and dissolution are minimal.', ['src-openstax-electrolysis']),
        },
        []
      ),
      atomicStep('CD000002-s2c', 'Keep the gases apart',
        'Keep the cathodic H2 and anodic O2 collection lines completely physically separated in a ventilated outdoor or fume space.',
        ['src-openstax-electrolysis'],
        {
          olfactory: aiClaim('Pure H2/O2 water electrolysis is completely odorless—any sharp swimming-pool chlorine smell means chloride contamination or brine electrolysis requiring immediate fume-hood containment.', ['src-openstax-electrolysis']),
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
      makeResource('G-00123', '1-10', 'kg steam-activated GAC media', 'Washed food-grade coconut-shell or wood-derived GAC granules (note: raw fire charcoal has far lower pore area than steam-activated carbon).', ['src-epa-gac-water', 'src-fao-charcoal-41']),
      makeResource('G-00027', '20-200', 'liters pre-filtered water (<5–10 NTU)', 'Pre-clarified low-turbidity water preventing silt fouling of GAC micropores.', ['src-epa-gac-water', 'src-who-hwts-2011']),
    ],
    outputs: [makeResource('G-00028', '20-200', 'liters polished taste/VOC-reduced water', 'Organically polished water requiring post-disinfection or safe sealed storage if residual chlorine was stripped.', ['src-epa-gac-water', 'src-who-hwts-2011'])],
    tools: ['G-00124'],
    steps: [
      atomicStep('CD000003-s1', 'Soak the granules',
        'Soak fresh GAC granules in clean water.',
        ['src-epa-gac-water'],
        {},
        []
      ),
      atomicStep('CD000003-s1b', 'Flush out the fines',
        'Flush downward or backwash until black carbon dust fines run clear.',
        ['src-epa-gac-water'],
        {
          visual: aiClaim('Initial black dusty rinse clears completely into crystal-clear effluent before connecting to drinking storage.', ['src-epa-gac-water']),
        },
        []
      ),
      atomicStep('CD000003-s1c', 'Load the column',
        'Load the granules into a food-grade contact column with retaining screens.',
        ['src-epa-gac-water'],
        {},
        [makeFailure('CD000003-f1', 'Medium', 'Water channels straight along column wall bypassing carbon adsorption.', 'Too coarse media, uneven packing, or short stubby column aspect ratio allowed short-circuiting.', 'Use narrow tall contact columns (height ≥3–4× diameter), vibrate/wet-pack evenly, and regulate steady flow rate.', ['src-epa-gac-water'])]
      ),
      atomicStep('CD000003-s1d', 'Throttle the flow',
        'Throttle the flow rate so water remains inside the carbon bed for adequate Empty-Bed Contact Time (typically 5–15 minutes for organics/VOC polishing).',
        ['src-epa-gac-water'],
        {
          olfactory: aiClaim('Noticeable chlorine, musty earthy geosmin, or chemical taste/odor vanishes cleanly in polished effluent.', ['src-epa-gac-water']),
        },
        []
      ),
      atomicStep('CD000003-s2', 'Log the liters treated',
        'Log cumulative liters treated against media capacity, and monitor taste, odor or free-chlorine breakthrough.',
        ['src-epa-gac-water', 'src-who-hwts-2011'],
        {
          olfactory: aiClaim('Return of faint chlorine or raw water odor signals adsorption bed saturation ("breakthrough")—replace GAC media immediately.', ['src-epa-gac-water']),
          tactile: plainUnknownClaim('No sourced touch cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('CD000003-s2b', 'Replace the carbon on schedule',
        'Replace exhausted carbon on schedule, before it desorbs concentrated contaminants back into the water. GAC strips the protective chlorine residual and does NOT reliably kill bacteria or viruses.',
        ['src-epa-gac-water', 'src-who-hwts-2011'],
        {},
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
