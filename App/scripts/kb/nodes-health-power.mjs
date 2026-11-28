import { aiClaim, makeFailure, makeNode, makeResource, makeStep, unknownClaim } from './helpers.mjs';

export const HEALTH_POWER_NODES = [
  // First Aid & Emergency Hygiene (4 nodes)
  makeNode({
    id: 'CA000002',
    title: 'WHO Reduced-Osmolarity Oral Rehydration Solution (ORS)',
    epoch: 'Information',
    tags: ['Chemical', 'Survival'],
    sources: ['src-who-unicef-ors', 'src-who-hwts-2011'],
    summary: 'Prepare the WHO/UNICEF reduced-osmolarity oral rehydration solution (~245 mOsm/L) using precise masses of sodium chloride, anhydrous glucose, potassium chloride, and trisodium citrate in 1 liter of safe drinking water to treat dehydration via sodium-glucose cotransport.',
    inputs: [
      makeResource('G-00028', '1.0', 'liter disinfected drinking water', 'Boiled-and-cooled, SODIS-treated, or properly chlorinated safe water at room temperature.', ['src-who-unicef-ors', 'src-who-hwts-2011'], 'high'),
      makeResource('G-00047', '20.5', 'grams total WHO ORS dry salts', 'Exact per-liter mass: 2.6 g NaCl, 13.5 g anhydrous glucose, 1.5 g KCl, 2.9 g trisodium citrate dihydrate (~245 mOsm/L total osmolarity).', ['src-who-unicef-ors'], 'high'),
    ],
    outputs: [makeResource('G-00048', '1.0', 'liter reconstituted ORS', 'Clear, isotonic-reduced electrolyte-glucose solution ready for small frequent oral sips.', ['src-who-unicef-ors'], 'high')],
    tools: ['G-00108'],
    steps: [
      makeStep('CA000002-s1', 'Verify water safety and measure exact 1.0 L volume',
        'Measure exactly 1 liter of verified disinfected drinking water into a clean, covered pitcher; never estimate volume roughly with arbitrary jugs because concentration errors directly alter osmolarity.',
        ['src-who-unicef-ors', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Water is clear without floating sediment and measured cleanly at the 1.0 L calibration mark.', ['src-who-hwts-2011'], 'high'),
          tactile: aiClaim('Water is cool or ambient temperature (never boiling hot, which scalds oral mucosa and accelerates microbial growth later).', ['src-who-unicef-ors'], 'medium'),
        },
        [makeFailure('CA000002-f1', 'High', 'Mixing ORS into contaminated untreated water transmits secondary waterborne pathogens.', 'Skipping boiling, chlorination, or SODIS pre-treatment before mixing.', 'Always disinfect water first and wash mixing utensils thoroughly with safe water and soap.', ['src-who-hwts-2011'])]
      ),
      makeStep('CA000002-s2', 'Dissolve exact salt-glucose ratio completely and discard after 24 hours',
        'Stir the full pre-measured WHO/UNICEF ORS packet (or precision-weighed 2.6 g NaCl + 13.5 g glucose + 1.5 g KCl + 2.9 g trisodium citrate) until completely dissolved with zero undissolved crystals; administer in frequent small sips and discard unused solution after 24 hours.',
        ['src-who-unicef-ors'],
        {
          visual: aiClaim('Solution turns completely clear with zero crystalline residue settled at the vessel bottom.', ['src-who-unicef-ors'], 'high'),
          olfactory: unknownClaim('Properly prepared ORS is virtually odorless; sour or fermented smell indicates bacterial contamination requiring immediate disposal.'),
        },
        [makeFailure('CA000002-f2', 'High', 'Over-concentrated salt mixture worsens osmotic diarrhea and risks hypernatremia.', 'Adding insufficient water (<1 L) or guessing spoonfuls of table salt without calibrated measurement.', 'Use calibrated mass/volume tools or standardized 1 L sachets; ORS should taste mildly salty-sweet, never markedly saltier than tears.', ['src-who-unicef-ors'])]
      ),
    ],
    safety: [
      'CRITICAL MEDICAL CAUTION: Inaccurate homemade salt dosing can cause dangerous hypernatremia (especially in infants). Never boil prepared ORS after mixing, and seek urgent professional medical care for persistent vomiting, lethargy, bloody stool, or inability to drink.',
      'Discard any reconstituted ORS kept longer than 24 hours (or 12 hours unrefrigerated in hot climates) to avoid bacterial proliferation in the glucose solution.',
    ],
    successCriteria: ['Exact 1 L volume dissolved completely with zero sediment, producing ~245 mOsm/L solution administered cleanly within 24 hours.'],
    outputSpecification: '1.0 L WHO/UNICEF reduced-osmolarity ORS (Na+ 75 mmol/L, Cl- 65 mmol/L, glucose 75 mmol/L, K+ 20 mmol/L, citrate 10 mmol/L).',
    dependencies: [],
  }),

  makeNode({
    id: 'PA000003',
    title: 'External Hemorrhage Control: Direct Pressure, Packing & Tourniquets',
    epoch: 'Information',
    tags: ['Survival', 'Tools'],
    sources: ['src-acs-stopthebleed'],
    summary: 'Execute the American College of Surgeons STOP THE BLEED protocol for life-threatening external bleeding: scene safety and PPE, continuous firm direct pressure, deep wound packing for junctional sites, and commercial windlass tourniquet placement high and tight on limbs.',
    inputs: [
      makeResource('G-00049', '1-3', 'rolls sterile or hemostatic gauze', 'Clean rolled gauze or kaolin/chitosan hemostatic dressing for continuous compression or deep cavity packing.', ['src-acs-stopthebleed'], 'high'),
      makeResource('G-00022', '0.5', 'liter clean wash water (post-control only)', 'For responder hygiene after hemorrhage control; do not delay compression to wash active arterial bleeds.', ['src-acs-stopthebleed'], 'medium'),
    ],
    outputs: [makeResource('G-00049', '1', 'stabilized hemorrhage dressing / tourniquet', 'Controlled life-threatening extremity or junctional bleed awaiting definitive surgical care.', ['src-acs-stopthebleed'], 'high')],
    tools: ['G-00050', 'G-00055'],
    steps: [
      makeStep('PA000003-s1', 'Ensure scene safety, expose wound, and apply continuous direct pressure or wound packing',
        'Put on nitrile exam gloves, expose clothing around the bleeding source, locate the exact bleeding vessel, and press firmly straight down with both hands over clean gauze without lifting to peek; for deep neck, armpit, or groin junctional wounds, pack gauze tightly into the wound cavity and hold steady pressure for at least 3 minutes (hemostatic) to 10 minutes (plain gauze).',
        ['src-acs-stopthebleed'],
        {
          visual: aiClaim('Bright pulsing arterial blood pooling stops soaking through the dressing under continuous firm compression.', ['src-acs-stopthebleed'], 'high'),
          tactile: aiClaim('Firm steady downward pressure against underlying bone or dense tissue compresses the severed vessel cleanly.', ['src-acs-stopthebleed'], 'high'),
        },
        [makeFailure('PA000003-f1', 'High', 'Bleeding resumes repeatedly when gauze is lifted or stacked loosely.', 'Lifting dressings disrupts fragile early fibrin clots, and loose surface gauze hides blood pooling underneath.', 'Never lift blood-soaked gauze once packed; maintain uninterrupted direct pressure or switch promptly to a limb tourniquet if extremity bleeding continues.', ['src-acs-stopthebleed'])]
      ),
      makeStep('PA000003-s2', 'Apply commercial windlass tourniquet 5–8 cm above extremity wound and record time',
        'For life-threatening arm or leg hemorrhage, wrap a wide commercial windlass tourniquet 5–8 cm (2–3 inches) proximal to the wound (never over a joint), pull the strap tight, twist the windlass rod until bright red bleeding stops completely, lock the rod in the clip, and write the exact application time visibly on the strap or patient forehead.',
        ['src-acs-stopthebleed'],
        {
          visual: aiClaim('Visible blood flow ceases completely and distal pulse disappears.', ['src-acs-stopthebleed'], 'high'),
          auditory: unknownClaim('No diagnostic auditory cue applies; confirm hemostasis visually and by distal pulse check.'),
        },
        [makeFailure('PA000003-f2', 'High', 'Venous tourniquet effect: limb turns dark purple and bleeds faster after loose application.', 'Strap slack was not pulled tight before twisting the windlass, occluding low-pressure veins while arterial inflow continued.', 'Pull the strap maximally tight around the limb before turning the windlass; if bleeding persists after full turns, apply a second tourniquet just above the first.', ['src-acs-stopthebleed'])]
      ),
    ],
    safety: [
      'CRITICAL TRAUMA RULE: Call emergency medical services immediately. Once a tourniquet is properly applied for life-threatening hemorrhage, NEVER loosen or remove it in the field—only definitive hospital/surgical personnel should release it.',
      'Avoid improvised narrow wire or cord tourniquets that slice soft tissue; use purpose-built wide windlass tourniquets whenever possible.',
    ],
    successCriteria: ['Active external hemorrhage ceases completely, tourniquet application timestamp is clearly documented, and patient is kept warm while awaiting medical evacuation.'],
    outputSpecification: 'Controlled external wound (packed dressing or locked windlass tourniquet) with recorded application timestamp.',
    dependencies: [],
  }),

  makeNode({
    id: 'PA000004',
    title: 'Thermal Burn Cooling & Musculoskeletal Fracture Splinting',
    epoch: 'Information',
    tags: ['Survival', 'Tools'],
    sources: ['src-who-redcross-burns-splint'],
    summary: 'Perform evidence-based acute burn care (20 minutes of cool potable running water, ring/clothing removal if unattached, non-adherent sterile covering) and immobilize suspected limb fractures in the position found while verifying distal circulation, sensation, and movement.',
    inputs: [
      makeResource('G-00022', '10-30', 'liters cool potable running water', 'Clean cool (never ice-cold) running water for continuous 20-minute thermal burn heat extraction.', ['src-who-redcross-burns-splint'], 'high'),
      makeResource('G-00052', '1-2', 'non-adherent burn dressings', 'Sterile non-stick gauze or clean unstretched plastic wrap to shield cooled burns.', ['src-who-redcross-burns-splint'], 'high'),
    ],
    outputs: [makeResource('G-00052', '1', 'cooled covered burn or immobilized limb', 'Thermally stabilized burn wound or splint-immobilized extremity with documented intact CSM.', ['src-who-redcross-burns-splint'], 'high')],
    tools: ['G-00051', 'G-00055'],
    steps: [
      makeStep('PA000004-s1', 'Cool thermal burns with cool running water for 20 minutes and cover loosely',
        'Irrigate the burn continuously with cool potable running water for ~20 minutes as soon as possible; gently remove watches, rings, or loose non-stuck clothing before edema swells, leave any melted/stuck fabric untouched, never pop blisters, and lay clean non-adherent dressing or loose plastic cling wrap flat over the wound.',
        ['src-who-redcross-burns-splint'],
        {
          tactile: aiClaim('Water feels refreshingly cool rather than icy; patient body core stays warm by keeping non-burned areas covered to avoid hypothermia.', ['src-who-redcross-burns-splint'], 'high'),
          visual: aiClaim('Blisters remain intact and wound is shielded loosely without circumferential constriction.', ['src-who-redcross-burns-splint'], 'high'),
        },
        [makeFailure('PA000004-f1', 'High', 'Tissue necrosis deepens or secondary wound infection develops.', 'Applying ice/ice-water causes vasoconstriction and frostbite injury; applying butter, grease, or toothpaste traps heat and introduces bacteria.', 'Use ONLY cool running potable water for ~20 minutes and sterile non-adherent cover; never apply home greases or ice.', ['src-who-redcross-burns-splint'])]
      ),
      makeStep('PA000004-s2', 'Immobilize suspected fractures across adjacent joints and verify CSM',
        'Assess distal Circulation, Sensation, and Movement (CSM: warmth, capillary refill/pulse, tingling, finger/toe motion) before splinting, pad a rigid splint to conform to the limb in the exact position found (immobilizing both joints above and below the fracture), tie with wide cravat bandages away from the break, and re-verify CSM immediately afterward.',
        ['src-who-redcross-burns-splint'],
        {
          visual: aiClaim('Fingers or toes distal to the splint remain pink with brisk <2-second capillary refill rather than pale or bluish.', ['src-who-redcross-burns-splint'], 'high'),
          tactile: aiClaim('Distal extremity remains warm with intact touch sensation after bandage tying.', ['src-who-redcross-burns-splint'], 'high'),
        },
        [makeFailure('PA000004-f2', 'High', 'Splint compromises distal blood flow or nerve function as limb swells.', 'Bandages were tied too tightly or rigid splint edges pressed directly against bony prominences without padding.', 'Loosen ties immediately if distal numbness, pallor, coolness, or worsening throbbing occurs, add soft padding, and recheck CSM.', ['src-who-redcross-burns-splint'])]
      ),
    ],
    safety: [
      'Seek urgent emergency care for electrical/chemical burns, airway/facial burns, large or circumferential burns, suspected neck/spine trauma, or open fractures where bone pierces skin.',
      'Never attempt to force or straighten an obviously angulated fracture or push protruding bone back inside the skin.',
    ],
    successCriteria: ['Burn receives 20 minutes of cool running water without hypothermia or ice/grease application; splinted extremity immobilizes adjacent joints with verified intact CSM before and after tying.'],
    outputSpecification: 'Protected cooled burn wound or padded joint-bridging limb splint with documented pre/post CSM status.',
    dependencies: [],
  }),

  makeNode({
    id: 'CB000002',
    title: 'Household Chlorine Water Disinfection & Free Residual Check',
    epoch: 'Information',
    tags: ['Chemical', 'Survival'],
    sources: ['src-cdc-sws-chlorine', 'src-who-hwts-2011'],
    summary: 'Disinfect clarified household drinking water using measured unscented sodium hypochlorite (NaOCl) solution with a mandatory 30-minute contact period and verify a 0.2–2.0 mg/L free available chlorine residual per CDC Safe Water System guidelines.',
    inputs: [
      makeResource('G-00027', '20', 'liters clarified water (<30 NTU)', 'Pre-settled or filtered clear water free of heavy mud and organic turbidity.', ['src-cdc-sws-chlorine', 'src-who-hwts-2011'], 'high'),
      makeResource('G-00053', '1-4', 'mL unscented NaOCl solution (concentration-dependent)', 'Pure unscented household sodium hypochlorite (check % concentration on label; double dose only if water remains slightly cloudy after settling).', ['src-cdc-sws-chlorine'], 'high'),
    ],
    outputs: [makeResource('G-00028', '20', 'liters chlorinated drinking water', 'Water maintaining 0.2–2.0 mg/L free chlorine residual in a covered narrow-mouth safe-storage container.', ['src-cdc-sws-chlorine'], 'high')],
    tools: ['G-00054'],
    steps: [
      makeStep('CB000002-s1', 'Pre-clarify turbid water and dose known-strength unscented bleach',
        'Ensure water is clear (decant, cloth-filter, or biosand-filter if turbid because suspended organics consume free chlorine rapidly), calculate exact dose from the verified % NaOCl label to target ~2 mg/L initial dose in clear water, add to a clean covered container, and shake/stir thoroughly.',
        ['src-cdc-sws-chlorine', 'src-who-hwts-2011'],
        {
          olfactory: aiClaim('Faint clean chlorine scent appears slightly after dosing without overwhelming bleach fumes.', ['src-cdc-sws-chlorine'], 'medium'),
          visual: aiClaim('Water remains clear; never use thick scented, color-safe, or soap-containing laundry bleaches.', ['src-cdc-sws-chlorine'], 'high'),
        },
        [makeFailure('CB000002-f1', 'High', 'Insufficient disinfection leaves pathogens viable despite adding bleach.', 'Expired NaOCl degraded in heat/sunlight or high organic turbidity exerted excessive chlorine demand leaving zero free residual.', 'Store concentrated bleach cool and dark, pre-filter muddy water, and verify free residual with a DPD kit.', ['src-cdc-sws-chlorine'])]
      ),
      makeStep('CB000002-s2', 'Wait 30 minutes contact time and verify ≥0.2 mg/L free chlorine residual',
        'Allow at least 30 full minutes of undisturbed contact time before drinking; test a small sample with DPD reagent or test strips to confirm free chlorine residual reads ≥0.2 mg/L (ideal target 0.2–2.0 mg/L at point of use) and store in a narrow-mouth, spigoted container.',
        ['src-cdc-sws-chlorine', 'src-who-hwts-2011'],
        {
          visual: aiClaim('DPD colorimetric reagent develops light pink matching the 0.2–2.0 mg/L reference scale after 30 minutes.', ['src-cdc-sws-chlorine'], 'high'),
          tactile: unknownClaim('Chlorine concentration cannot be evaluated by touch; always measure contact time and use a colorimetric test kit.'),
        },
        [makeFailure('CB000002-f2', 'High', 'Cryptosporidium oocysts survive standard household chlorination.', 'Cryptosporidium parvum exhibits extreme resistance to free chlorine at household CT values.', 'Pair chlorination with prior physical filtration (such as biosand or ceramic filtration) or boiling where protozoan cysts are suspected.', ['src-who-hwts-2011', 'src-cdc-sws-chlorine'])]
      ),
    ],
    safety: [
      'CRITICAL CHEMICAL SAFETY: Never mix sodium hypochlorite with acids (vinegar) or ammonia cleaners—doing so releases lethal chlorine or chloramine gas. Keep concentrated bleach locked away from children.',
      'Chlorination does NOT remove dissolved heavy metals, arsenic, fluoride, or chemical pesticides.',
    ],
    successCriteria: ['Water holds ≥0.2 mg/L and ≤2.0 mg/L free chlorine residual after 30 minutes contact time and is stored in a covered spigoted vessel preventing hand-dipping recontamination.'],
    outputSpecification: 'Safe-stored chlorinated water with documented % NaOCl label strength, dose volume, 30-min wait, and measured DPD free residual.',
    dependencies: [{ nodeId: 'CB000001', type: 'improves', version: null }],
  }),

  // DC & AC Electricity Production, Electronics & Motors (8 nodes)
  makeNode({
    id: 'EB000001',
    title: 'DC Electricity Generation: Photovoltaic Solar Array & MPPT Control',
    epoch: 'Information',
    tags: ['Energy', 'Infrastructure'],
    sources: ['src-doe-solar-pv', 'src-osha-electrical'],
    summary: 'Configure photovoltaic (PV) solar modules in series/parallel strings to match an MPPT solar charge controller voltage window, follow battery-first connection sequencing, and protect DC circuits with properly rated fuses and equipment grounding.',
    inputs: [
      makeResource('G-00056', '1-4', 'solar PV modules (100–400 W each)', 'Unshaded monocrystalline or polycrystalline silicon modules with documented Voc, Vmp, and Isc ratings.', ['src-doe-solar-pv'], 'high'),
      makeResource('G-00058', '1', 'matched DC battery bank (12V/24V/48V)', 'Pre-verified battery bank within safe state-of-charge window for MPPT reference detection.', ['src-doe-solar-pv'], 'high'),
    ],
    outputs: [makeResource('G-00068', '12-48', 'V regulated DC bus', 'Overcurrent-protected DC solar charging bus delivering maximum-power-point regulated energy.', ['src-doe-solar-pv'], 'high')],
    tools: ['G-00057', 'G-00067', 'G-00066'],
    steps: [
      makeStep('EB000001-s1', 'Calculate cold-weather Voc ceiling and wire series/parallel PV strings',
        'Verify that combined string Open-Circuit Voltage (Voc) multiplied by a cold-temperature margin (~1.15–1.25× in freezing climates, since PV voltage rises in cold weather) stays strictly below the MPPT controller’s maximum input voltage rating; orient modules equator-facing near site latitude with zero partial cell shading.',
        ['src-doe-solar-pv'],
        {
          visual: aiClaim('Modules are free of tree/chimney shadows across full midday solar window and MC4/terminal connections click fully locked.', ['src-doe-solar-pv'], 'high'),
          tactile: aiClaim('DC conductor lugs sit tightly torqued without loose wire strands protruding.', ['src-osha-electrical'], 'high'),
        },
        [makeFailure('EB000001-f1', 'High', 'MPPT input capacitor or MOSFET stage fails permanently on a cold sunny morning.', 'Series string Voc exceeded controller max input voltage as ambient temperature dropped below 0°C.', 'Always compute cold-corrected string Voc using the module temperature coefficient before wiring panels in series.', ['src-doe-solar-pv'])]
      ),
      makeStep('EB000001-s2', 'Connect battery to MPPT first, verify polarity with DMM, then engage PV disconnect',
        'Confirm battery terminal polarity with a digital multimeter, connect the fused battery bank to the MPPT charge controller FIRST so it auto-detects system voltage (12/24/48 V), verify controller display, and only then close the DC PV isolator switch.',
        ['src-doe-solar-pv', 'src-osha-electrical'],
        {
          visual: aiClaim('MPPT display powers up cleanly at the correct battery voltage before PV array current flows; no arcing occurs at terminals.', ['src-doe-solar-pv'], 'high'),
          olfactory: aiClaim('Any sharp burnt-phenolic electronics odor indicates immediate reverse polarity or overheated termination—open DC disconnect at once.', ['src-osha-electrical'], 'medium'),
        },
        [makeFailure('EB000001-f2', 'High', 'Sustained DC arc flash when unplugging MC4 connectors under load.', 'Unlike AC, DC voltage never crosses zero 100–120 times per second, so live DC plugs sustain hot plasma arcs.', 'NEVER disconnect PV plugs under load; always open a dedicated DC-rated breaker/disconnect switch first or shade/wait until dark.', ['src-doe-solar-pv', 'src-osha-electrical'])]
      ),
    ],
    safety: [
      'CRITICAL DC ARC & SHOCK HAZARD: PV arrays generate live voltage whenever exposed to light—there is no "off switch" on sunlight. Use insulated tools, DC-rated breakers (never AC-only switches for high-voltage DC), and keep series array voltage ≤48 V DC in beginner/training setups.',
      'Connect battery before PV array, and disconnect PV array before battery.',
    ],
    successCriteria: ['Cold-corrected string Voc is below MPPT ceiling, polarity is verified by DMM, and controller regulates bulk/absorption/float charging current safely without terminal heating.'],
    outputSpecification: 'Fused, grounded off-grid PV-MPPT DC power bus with documented string Voc/Imp and disconnect sequence.',
    dependencies: [],
  }),

  makeNode({
    id: 'EB000002',
    title: 'DC Electrochemical Battery Storage & Galvanic Cell Assembly',
    epoch: 'Industrial',
    tags: ['Energy', 'Chemical'],
    sources: ['src-openstax-chem-batteries', 'src-osha-electrical'],
    summary: 'Construct and understand galvanic redox electrochemical cells (anode oxidation, cathode reduction, ionic salt bridge/separator) and safely assemble deep-cycle DC battery storage banks with balancing, fusing, and gas-ventilation safeguards.',
    inputs: [
      makeResource('G-00059', '1', 'set dissimilar electrodes & electrolyte (demo cell)', 'e.g. Zinc anode + Copper cathode in ZnSO4/CuSO4 or dilute acid/salt solution to demonstrate galvanic EMF.', ['src-openstax-chem-batteries'], 'high'),
      makeResource('G-00058', '1-4', 'deep-cycle battery modules', 'Matched capacity, age, and chemistry (LiFePO4 or flooded/AGM lead-acid) cells/batteries.', ['src-openstax-chem-batteries'], 'high'),
    ],
    outputs: [makeResource('G-00068', '12-48', 'V buffered DC storage bank', 'Balanced, fused, ventilated electrochemical DC energy storage bank.', ['src-openstax-chem-batteries'], 'high')],
    tools: ['G-00067'],
    steps: [
      makeStep('EB000002-s1', 'Verify galvanic cell polarity and balance parallel/series battery modules',
        'Before linking rechargeable modules in series or parallel, measure open-circuit voltage of every module with a DMM; equalize voltages (within ~0.05–0.1 V for parallel connections) to prevent massive uncontrolled inter-battery equalization surge currents, and wire diagonal positive/negative take-offs on parallel banks for equal current sharing.',
        ['src-openstax-chem-batteries'],
        {
          visual: aiClaim('Clean copper/brass busbars and terminals free of white/green sulfate corrosion; clearly marked red (+) and black (-) polarity.', ['src-openstax-chem-batteries'], 'high'),
          tactile: aiClaim('Battery casings remain cool and flat with zero bulging or terminal warmth under charge/discharge.', ['src-openstax-chem-batteries'], 'high'),
        },
        [makeFailure('EB000002-f1', 'High', 'Massive spark and melted conductors when paralleling mismatched batteries.', 'Connecting a fully charged battery directly in parallel with a deeply discharged one creates a low-resistance short circuit driven by the voltage delta.', 'Charge each module individually to matching resting voltage before parallel busbar connection.', ['src-openstax-chem-batteries'])]
      ),
      makeStep('EB000002-s2', 'Install primary main fuse at positive terminal, configure BMS/cutoff, and ventilate',
        'Fit a high-interrupt-capacity DC fuse (e.g., Class T or ANL) directly within ~15–20 cm of the battery positive post, verify low-voltage disconnect (LVD) and LiFePO4 Battery Management System (BMS) limits, and vent flooded lead-acid enclosures outdoors at the highest ceiling point so lighter-than-air hydrogen gas cannot accumulate.',
        ['src-openstax-chem-batteries', 'src-osha-electrical'],
        {
          olfactory: aiClaim('Sharp rotten-egg hydrogen sulfide odor near lead-acid batteries signals severe overcharging or shorted cell—shut off charging and ventilate from upwind.', ['src-openstax-chem-batteries'], 'high'),
          auditory: aiClaim('Rapid bubbling/boiling inside flooded cells indicates excessive gassing voltage above absorption limits.', ['src-openstax-chem-batteries'], 'medium'),
        },
        [makeFailure('EB000002-f2', 'High', 'Hydrogen gas ignition explosion or LiFePO4 cold-charging plating damage.', 'Sparking near an unvented charging lead-acid bank ignites H2/O2 gas; charging LiFePO4 below 0°C plates metallic lithium on the anode causing internal shorts.', 'Keep sparks/flames away from lead-acid banks, vent continuously, and enforce low-temperature charge cutoff (<0°C) on lithium-iron-phosphate packs.', ['src-openstax-chem-batteries'])]
      ),
    ],
    safety: [
      'CRITICAL SHORT-CIRCUIT & CHEMICAL HAZARD: Batteries can deliver thousands of amperes into a dropped metal wrench, causing incandescent metal spray and explosion. Remove rings/watches, use insulated wrenches, wear eye/acid protection, and install a primary DC fuse at the battery post.',
      'Flooded lead-acid electrolyte is corrosive sulfuric acid (H2SO4) and releases explosive hydrogen gas during charging.',
    ],
    successCriteria: ['Cell voltages match before paralleling, main fuse protects the positive post, BMS/LVD limits are verified, and enclosure has zero hydrogen accumulation or terminal heating.'],
    outputSpecification: 'Balanced, fused, chemistry-appropriate DC battery bank with documented nominal voltage, amp-hour capacity, and cutoff limits.',
    dependencies: [],
  }),

  makeNode({
    id: 'EC000001',
    title: 'AC Electricity Generation: Permanent-Magnet Alternator & Faraday Induction',
    epoch: 'Industrial',
    tags: ['Energy', 'Tools'],
    sources: ['src-openstax-em-induction', 'src-doe-wind-hydro'],
    summary: 'Generate sinusoidal alternating current (AC) via Faraday electromagnetic induction (emf = -N dPhi/dt) using a multi-pole permanent-magnet rotor sweeping past balanced enameled copper stator coils on a laminated iron core, optionally rectifying three-phase AC to DC.',
    inputs: [
      makeResource('G-00060', '1-3', 'kg enameled magnet wire & laminated steel core', 'Insulated copper winding coils wound identically for single- or three-phase symmetry around thin laminated steel poles (or air-core axial-flux disks).', ['src-openstax-em-induction'], 'high'),
      makeResource('G-00061', '1', 'rotor-stator alternator assembly', 'Balanced multi-pole alternating N-S magnetic rotor paired with stationary stator.', ['src-openstax-em-induction', 'src-doe-wind-hydro'], 'high'),
    ],
    outputs: [
      makeResource('G-00069', '12-240', 'VAC alternating-current output', 'Balanced single- or three-phase AC electrical output whose frequency scales as f = (poles × RPM) / 120.', ['src-openstax-em-induction'], 'high'),
    ],
    tools: ['G-00062', 'G-00067'],
    steps: [
      makeStep('EC000001-s1', 'Verify coil insulation, phase symmetry, and rotor-stator air gap',
        'Test every stator coil winding for continuity and high insulation resistance to the steel frame using a multimeter (checking for scraped magnet-wire enamel), wire three-phase coils in balanced wye (star) or delta orientation, and align rotor bearings for a uniform minimal air gap without rubbing.',
        ['src-openstax-em-induction'],
        {
          visual: aiClaim('Uniform air gap all around rotor circumference with tightly laced coil end-turns clear of moving parts.', ['src-openstax-em-induction'], 'high'),
          auditory: aiClaim('Spinning rotor by hand produces only quiet bearing glide with zero metallic scraping or clicking.', ['src-openstax-em-induction'], 'high'),
        },
        [makeFailure('EC000001-f1', 'High', 'Zero output or severe heating/drag even under no external load.', 'Reversed coil polarity cancels induced EMF in wye/delta phases, or scraped wire enamel created a shorted turn circulating destructive eddy current.', 'Test each phase coil open-circuit AC voltage individually while spinning before tying phases together; verify zero continuity to chassis.', ['src-openstax-em-induction'])]
      ),
      makeStep('EC000001-s2', 'Measure open-circuit AC waveform / frequency and rectify if charging DC storage',
        'Drive the rotor shaft at rated RPM, confirm AC voltage rises linearly with speed and frequency follows f = (P × RPM) / 120, and connect a heatsinked 3-phase bridge rectifier when feeding DC battery charge controllers (noting that rectified DC peak equals √2 × Vrms minus diode drops).',
        ['src-openstax-em-induction', 'src-doe-wind-hydro'],
        {
          kinesthetic: aiClaim('Shaft torque resistance increases smoothly in direct proportion to electrical load current drawn (Lenz Law back-torque).', ['src-openstax-em-induction'], 'high'),
          olfactory: aiClaim('Varnish or hot-enamel smell signals winding current exceeded wire ampacity—shed load immediately.', ['src-openstax-em-induction'], 'medium'),
        },
        [makeFailure('EC000001-f2', 'Medium', 'Alternator delivers too little voltage at shaft speed to charge the battery.', 'Too few coil turns per pole, excessive air gap, or rotor RPM below cut-in threshold.', 'Increase turns per coil, reduce air gap safely, wire phases from delta to wye (boosting voltage by √3), or step up shaft drive ratio.', ['src-openstax-em-induction', 'src-doe-wind-hydro'])]
      ),
    ],
    safety: [
      'CRITICAL ROTATING MACHINERY & HIGH-VOLTAGE HAZARD: Guard exposed spinning rotors/shafts against hair or loose clothing entanglement, and remember that high-RPM unloaded alternators can exceed 100–300 V AC peak.',
      'Never run a rectified permanent-magnet alternator into an open-circuited MPPT without checking peak no-load Voc at runaway overspeed.',
    ],
    successCriteria: ['Balanced phase-to-phase AC voltages within ~2–5%, zero chassis short, clean frequency-RPM scaling, and stable thermal operation under rated load.'],
    outputSpecification: 'Tested AC alternator producing balanced sinusoidal AC (or rectified DC) with recorded pole count, cut-in RPM, and open-circuit V/RPM curve.',
    dependencies: [],
  }),

  makeNode({
    id: 'EC000002',
    title: 'Micro-Hydro Pelton/Turgo & Small Wind AC-to-DC Integration',
    epoch: 'Industrial',
    tags: ['Energy', 'Infrastructure'],
    sources: ['src-doe-wind-hydro', 'src-openstax-em-induction'],
    summary: 'Couple a permanent-magnet AC alternator to a flowing water jet (micro-hydro P = η·ρ·g·Q·H) or aerodynamic wind rotor (P = ½·ρ·A·v³·Cp) with bridge rectification and mandatory diversion dump-load braking to prevent runaway overspeed.',
    inputs: [
      makeResource('G-00063', '1', 'Pelton/Turgo runner or balanced wind rotor', 'Matched hydraulic nozzle/wheel or dynamically balanced 3-blade airfoil rotor.', ['src-doe-wind-hydro'], 'high'),
      makeResource('G-00069', '1', 'matched permanent-magnet alternator', 'Alternator whose cut-in RPM matches turbine tip-speed ratio or hydro jet velocity.', ['src-doe-wind-hydro', 'src-openstax-em-induction'], 'high'),
    ],
    outputs: [makeResource('G-00068', '24-48', 'V DC renewable charging power', 'Rectified, diversion-protected DC charging output from continuous wind or stream energy.', ['src-doe-wind-hydro'], 'high')],
    tools: ['G-00062', 'G-00064', 'G-00067'],
    steps: [
      makeStep('EC000002-s1', 'Size site resource (head/flow or wind clearance) and mount rotor securely',
        'For micro-hydro, measure vertical net head (H) and flow rate (Q) ensuring wide smooth penstock piping minimizes friction loss; for wind, mount a balanced rotor on a guyed tower well above turbulent ground/tree obstructions (≥9 m above obstacles within 100 m) because available wind power scales with the cube of wind speed (v³).',
        ['src-doe-wind-hydro'],
        {
          auditory: aiClaim('Balanced hydro or wind rotor runs with smooth aerodynamic/hydraulic hum free of rhythmic tower-shaking vibration.', ['src-doe-wind-hydro'], 'high'),
          visual: aiClaim('Water jet strikes Pelton bucket splitters squarely without excessive splash mist; wind rotor furls cleanly in gusts.', ['src-doe-wind-hydro'], 'medium'),
        },
        [makeFailure('EC000002-f1', 'High', 'Micro-hydro power falls far below calculation or wind rotor stalls continuously.', 'Undersized penstock pipe created massive head loss, or wind turbine was mounted low in turbulent roof/tree eddies.', 'Increase penstock pipe diameter for low friction loss, or raise wind tower clear of surrounding turbulence.', ['src-doe-wind-hydro'])]
      ),
      makeStep('EC000002-s2', 'Wire 3-phase rectifier and always-connected diversion dump-load controller',
        'Feed alternator AC through a heatsinked rectifier to a diversion-style charge controller wired directly to the battery bank and a high-wattage resistive dump load (water heater element or air resistor) so excess energy continuously loads the generator whenever batteries reach full charge.',
        ['src-doe-wind-hydro'],
        {
          tactile: aiClaim('Rectifier heatsink and dump-load resistor run warm under full diversion without melting insulation; dump load sits clear of flammables.', ['src-doe-wind-hydro'], 'high'),
          olfactory: unknownClaim('No olfactory indicator applies during normal operation; scorched resistor dust indicates inadequate dump-load clearance.'),
        },
        [makeFailure('EC000002-f2', 'High', 'Turbine enters destructive runaway overspeed or burns out charge controller when battery finishes charging.', 'Series solar-style controller open-circuited the generator, removing Lenz Law electromagnetic braking torque and spiking unloaded voltage.', 'NEVER use a disconnect-style solar PWM controller on wind/hydro; always connect the generator permanently to battery + diversion dump load (plus mechanical furling/shutoff valve).', ['src-doe-wind-hydro'])]
      ),
    ],
    safety: [
      'CRITICAL MECHANICAL & OVERSPEED HAZARD: Unloaded wind turbines in high winds can overspeed and shed blades catastrophically. Never stand in the plane of rotation; fit a manual 3-phase short-circuit brake switch and passive furling/hydro shutoff valve.',
      'Diversion dump-load resistors reach high surface temperatures—mount in fireproof metal/ceramic enclosures away from combustible dust or wood.',
    ],
    successCriteria: ['System charges batteries reliably across rated flow/wind speeds and diverts excess energy smoothly to dump load without over-voltage or runaway overspeed.'],
    outputSpecification: 'Integrated wind or micro-hydro DC charging installation with documented head/flow or swept-area parameters and verified diversion braking.',
    dependencies: [{ nodeId: 'EC000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'ED000001',
    title: 'AC Power Transformation, Transformers & OSHA Earth-Fault Safety',
    epoch: 'Industrial',
    tags: ['Energy', 'Infrastructure'],
    sources: ['src-openstax-em-induction', 'src-osha-electrical'],
    summary: 'Step alternating-current voltage up for low-loss transmission or down for utilization via mutually coupled transformer windings (Vs/Vp = Ns/Np) and implement bonded copper earth grounding plus 5 mA GFCI protection against lethal electric shock.',
    inputs: [
      makeResource('G-00069', '12-240', 'VAC primary AC supply', 'Alternating-current input matching transformer primary voltage and frequency rating.', ['src-openstax-em-induction'], 'high'),
      makeResource('G-00065', '1', 'laminated-core AC power transformer', 'Matched primary/secondary insulated transformer rated for load VA and frequency.', ['src-openstax-em-induction'], 'high'),
    ],
    outputs: [makeResource('G-00069', '12-240', 'VAC isolated protected AC supply', 'Voltage-transformed, earth-bonded, GFCI-protected AC power circuit.', ['src-openstax-em-induction', 'src-osha-electrical'], 'high')],
    tools: ['G-00066', 'G-00067'],
    steps: [
      makeStep('ED000001-s1', 'Verify winding isolation, turns ratio, and transformer core lamination',
        'With power completely disconnected, measure winding resistances and confirm infinite resistance (>megaohms) between primary, secondary, and laminated steel frame; confirm turns ratio Vs/Vp = Ns/Np at low test voltage, ensuring core laminations remain thin and insulated to suppress eddy-current heating.',
        ['src-openstax-em-induction'],
        {
          auditory: aiClaim('Healthy loaded transformer produces a faint steady 50/60 Hz magnetostriction hum; loud buzzing indicates loose core laminations or overload.', ['src-openstax-em-induction'], 'medium'),
          tactile: aiClaim('Transformer core and windings stay comfortably within insulation temperature class without blistering.', ['src-openstax-em-induction'], 'high'),
        },
        [makeFailure('ED000001-f1', 'High', 'Transformer saturates and overheats rapidly on connection.', 'Applying DC voltage to an AC transformer primary (zero inductive reactance ωL), or operating a 60 Hz transformer at much lower frequency/higher voltage.', 'Transformers work ONLY on AC; never connect DC to a transformer primary, and obey rated V/Hz limits.', ['src-openstax-em-induction'])]
      ),
      makeStep('ED000001-s2', 'Bond conductive chassis to driven earth rod and test 5 mA GFCI trip',
        'Bond all exposed conductive metal enclosures to a low-resistance driven copper grounding electrode and install a Ground-Fault Circuit Interrupter (GFCI / RCD) on utilization outlets; press the mechanical TEST button to verify instantaneous tripping (~25 ms) whenever outgoing vs return current differs by ~5 mA (far below the 50–150 mA lethal ventricular-fibrillation zone).',
        ['src-osha-electrical'],
        {
          visual: aiClaim('GFCI test trips indicator flag immediately and cuts outlet voltage to 0 V as verified by DMM.', ['src-osha-electrical'], 'high'),
          olfactory: unknownClaim('No olfactory cue exists for intact electrical earthing or GFCI readiness; always verify mechanically and electrically with instruments.'),
        },
        [makeFailure('ED000001-f2', 'High', 'Exposed metal housing becomes energized without tripping breaker.', 'Missing equipment grounding conductor or swapped hot/neutral polarity defeated fault-clearing path.', 'Test hot-neutral-ground polarity and continuous chassis-to-earth bonding (<1 ohm continuity) before energizing.', ['src-osha-electrical'])]
      ),
    ],
    safety: [
      'CRITICAL LETHAL SHOCK HAZARD: Per OSHA physiological data, just 6–30 mA across the chest causes painful muscular freeze ("cannot let go"), and 50–150 mA causes respiratory arrest and death. De-energize and lock out circuits before touching conductors; work one-handed when probing live test circuits.',
      'Never defeat a ground pin or bypass a tripping GFCI—find and repair the insulation leakage fault.',
    ],
    successCriteria: ['Transformer turns ratio matches rated secondary voltage within tolerance, zero primary-to-secondary leakage, verified earth bonding, and GFCI trips cleanly on test.'],
    outputSpecification: 'Earth-bonded, GFCI-protected AC transformer distribution node with documented VA rating, turns ratio, and ground continuity check.',
    dependencies: [{ nodeId: 'EC000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'EE000001',
    title: 'DC Voltage Regulation, Buck/Boost Conversion & Overcurrent Protection',
    epoch: 'Information',
    tags: ['Energy', 'Computing', 'Infrastructure'],
    sources: ['src-doe-solar-pv', 'src-osha-electrical', 'src-nasa-workmanship-solder'],
    summary: 'Step raw battery or solar DC bus voltages cleanly down (buck) or up (boost) to stabilized 3.3 V / 5 V / 12 V rails with inline fuses, reverse-polarity diodes, and transient voltage suppression.',
    inputs: [
      makeResource('G-00068', '12-48', 'V raw DC battery bus', 'Fused battery or regulated DC supply input.', ['src-doe-solar-pv'], 'high'),
      makeResource('G-00113', '1', 'DC-DC regulator & protection board', 'Matched buck/boost converter module, slow-blow/fast-acting fuses, and TVS/Schottky protection.', ['src-doe-solar-pv', 'src-nasa-workmanship-solder'], 'high'),
    ],
    outputs: [makeResource('G-00068', '3.3-12', 'V stabilized low-ripple DC rail', 'Protected regulated DC supply suitable for sensitive microcontrollers, sensors, and radios.', ['src-doe-solar-pv'], 'high')],
    tools: ['G-00067', 'G-00115'],
    steps: [
      makeStep('EE000001-s1', 'Size inline fuses for wire ampacity and add reverse-polarity/TVS protection',
        'Place an inline fuse on the positive input lead rated below the smallest downstream wire ampacity (and ≥1.25× continuous load current), add a series Schottky diode or P-MOSFET reverse-polarity guard, and fit a TVS diode across inductive load buses.',
        ['src-osha-electrical', 'src-doe-solar-pv'],
        {
          visual: aiClaim('Fuse holder sits right at the power bus takeoff; wire gauge matches current rating with zero tight pinched bends.', ['src-osha-electrical'], 'high'),
          tactile: aiClaim('Converter inductor and MOSFETs remain cool to moderately warm under continuous rated load.', ['src-doe-solar-pv'], 'medium'),
        },
        [makeFailure('EE000001-f1', 'High', 'Downstream microcontroller destroyed immediately on power-up.', 'Trim-pot adjustable buck converter was left dialed to high voltage from factory testing before connecting the load.', 'Always power up and adjust output voltage with a DMM BEFORE connecting sensitive loads.', ['src-nasa-workmanship-solder'])]
      ),
      makeStep('EE000001-s2', 'Verify regulated voltage stability under no-load and full-load step tests',
        'Measure output voltage at zero load, then apply rated resistive or electronic load while monitoring voltage droop (<2–3%) and checking thermal dissipation across the regulator pass element or switching inductor.',
        ['src-doe-solar-pv'],
        {
          auditory: aiClaim('High-pitched ceramic capacitor or inductor whine indicates unstable switching loop or near-current-limit operation.', ['src-doe-solar-pv'], 'low'),
          olfactory: unknownClaim('No normal odor exists; sharp flux or hot-epoxy smell signals thermal overload.'),
        },
        [makeFailure('EE000001-f2', 'Medium', 'Linear regulator overheats and enters thermal shutdown.', 'Large voltage drop (e.g. 24 V → 5 V) multiplied by high load current dissipates excessive heat P = (Vin - Vout) × I.', 'Use high-efficiency (>85–95%) switching buck converters whenever Vin - Vout exceeds a few volts or load current exceeds ~100–200 mA.', ['src-doe-solar-pv'])]
      ),
    ],
    safety: [
      'Always verify output voltage with a multimeter prior to attaching radios, microcontrollers, or sensors.',
      'Ensure exposed circuit boards sit inside non-conductive enclosures clear of stray metal filings.',
    ],
    successCriteria: ['Regulated DC output holds within ±2% across rated load current with verified fuse protection and safe operating temperatures.'],
    outputSpecification: 'Fused, reverse-polarity-protected regulated DC power module with logged no-load/full-load voltage measurements.',
    dependencies: [{ nodeId: 'EB000002', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'EE000002',
    title: 'Through-Hole PCB Soldering, Wetting & Continuity Diagnostics',
    epoch: 'Information',
    tags: ['Tools', 'Computing', 'Energy'],
    sources: ['src-nasa-workmanship-solder', 'src-osha-electrical'],
    summary: 'Form mechanically and electrically reliable through-hole printed circuit board (PCB) solder joints following NASA workmanship criteria: clean oxidized surfaces, heat pad and lead simultaneously, feed rosin-core solder for concave 360° fillet wetting, and inspect for bridges or cold joints.',
    inputs: [
      makeResource('G-00114', '5-20', 'grams rosin-core solder wire', 'Eutectic Sn63/Pb37 or SAC305 lead-free solder with clean rosin/no-clean flux core.', ['src-nasa-workmanship-solder'], 'high'),
      makeResource('G-00113', '1', 'unpopulated PCB & through-hole components', 'Clean copper pads free of heavy dark tarnish, plus polarized and passive components.', ['src-nasa-workmanship-solder'], 'high'),
    ],
    outputs: [makeResource('G-00113', '1', 'inspected soldered circuit assembly', 'Populated circuit board passing visual fillet inspection and multimeter short/continuity verification.', ['src-nasa-workmanship-solder'], 'high')],
    tools: ['G-00115', 'G-00067'],
    steps: [
      makeStep('EE000002-s1', 'Tin iron tip, heat pad and lead together, and feed solder to wet 360° fillet',
        'Clean the temperature-controlled iron tip (~320–350°C Sn-Pb / ~350–370°C lead-free) on brass wool, touch a tiny bridge of fresh solder on the tip against BOTH the copper PCB pad and component lead simultaneously for 1–2 seconds, feed solder wire onto the opposite side of the joint until capillary flow forms a smooth concave meniscus, withdraw wire then iron, and hold completely still until solidified.',
        ['src-nasa-workmanship-solder'],
        {
          visual: aiClaim('Finished joint forms a smooth, bright concave volcano-like fillet wetting 360° around both pad and lead rather than a dull lumpy ball.', ['src-nasa-workmanship-solder'], 'high'),
          olfactory: aiClaim('Mild pine-rosin flux vapor rises briefly during wetting; avoid breathing the plume directly.', ['src-nasa-workmanship-solder'], 'medium'),
        },
        [makeFailure('EE000002-f1', 'High', 'Cold or disturbed fractured joint causes intermittent electrical failure.', 'Component lead moved during solidification, iron heated only the lead (not pad), or flux burned off before wetting.', 'Re-flux the joint, reheat cleanly until solder flows smoothly across both pad and lead, and keep motionless while cooling.', ['src-nasa-workmanship-solder'])]
      ),
      makeStep('EE000002-s2', 'Trim leads, clean flux residue, and verify zero power-rail shorts',
        'Clip excess component leads just above the fillet meniscus with flush cutters (holding lead tips so flying offcuts are contained), remove corrosive/sticky rosin flux with isopropyl alcohol if required, inspect adjacent pins under magnification for solder bridges, and test Vcc-to-GND continuity with a DMM before applying power.',
        ['src-nasa-workmanship-solder', 'src-osha-electrical'],
        {
          visual: aiClaim('Clear gap between all adjacent pads and traces with clean trimmed leads and visible pad perimeter.', ['src-nasa-workmanship-solder'], 'high'),
          auditory: aiClaim('Multimeter continuity buzzer stays silent between power rails and ground.', ['src-osha-electrical'], 'high'),
        },
        [makeFailure('EE000002-f2', 'High', 'Copper PCB pad lifts off fiberglass substrate.', 'Overheating (>380°C) or prying against pad while soldering delaminated adhesive.', 'Lower iron temperature, limit contact to ~2–3 seconds, and bridge lifted pads with fine insulated jumper wire.', ['src-nasa-workmanship-solder'])]
      ),
    ],
    safety: [
      'CRITICAL HEALTH & EYE SAFETY: Always use active fume extraction or work in strong cross-ventilation when soldering; wear safety glasses when trimming stiff leads or cleaning hot solder.',
      'Wash hands thoroughly after handling tin-lead solder before eating or touching face.',
    ],
    successCriteria: ['Every joint displays smooth concave 360° wetting without cold joints, lifted pads, or inter-pin bridges, and power rails pass DMM short check.'],
    outputSpecification: 'Clean, visually inspected soldered electronics assembly with verified rail-to-rail isolation.',
    dependencies: [],
  }),

  makeNode({
    id: 'EE000003',
    title: 'Electric Motor Wiring, Phase Direction & Thermal Overload Protection',
    epoch: 'Industrial',
    tags: ['Energy', 'Tools', 'Infrastructure'],
    sources: ['src-doe-motors-sourcebook', 'src-osha-electrical'],
    summary: 'Wire, ground, verify insulation resistance, and protect three-phase AC induction or brushless DC motors with matched thermal overload relays, confirming shaft rotation direction and no-load current balance per DOE industrial motor guidelines.',
    inputs: [
      makeResource('G-00069', '208-480', 'VAC 3-phase or single-phase supply', 'Matched AC power supply (or VFD output) verified within motor nameplate voltage/frequency.', ['src-doe-motors-sourcebook'], 'high'),
      makeResource('G-00116', '1', 'electric motor & overload starter', 'Nameplate-verified AC induction or BLDC motor with matched thermal overload relay.', ['src-doe-motors-sourcebook'], 'high'),
    ],
    outputs: [makeResource('G-00116', '1', 'commissioned electric motor drive', 'Grounded, overload-protected rotary electric drive verified for phase balance and rotation direction.', ['src-doe-motors-sourcebook'], 'high')],
    tools: ['G-00066', 'G-00067'],
    steps: [
      makeStep('EE000003-s1', 'Inspect nameplate, verify winding balance/grounding, and configure overload relay',
        'Verify motor nameplate voltage, frequency, star/delta terminal link configuration, and Full-Load Amps (FLA); test phase-to-phase resistance symmetry and infinite winding-to-frame isolation, bond the frame ground terminal solidly, and dial the thermal overload trip to nameplate FLA × service factor limits.',
        ['src-doe-motors-sourcebook', 'src-osha-electrical'],
        {
          visual: aiClaim('Terminal-box jumpers match supply voltage cleanly with tight ring lugs and strain-relieved conduit.', ['src-doe-motors-sourcebook'], 'high'),
          tactile: aiClaim('Motor shaft spins freely by hand prior to power-up with no seized bearing grind.', ['src-doe-motors-sourcebook'], 'high'),
        },
        [makeFailure('EE000003-f1', 'High', 'Motor hums loudly, fails to start, and trips breaker or burns winding ("single-phasing").', 'One phase leg is open due to a loose lug or blown fuse, causing locked-rotor overcurrent in remaining windings.', 'De-energize immediately, test all three supply phases and terminal continuity, and ensure 3-pole linked breakers and overload relays are installed.', ['src-doe-motors-sourcebook'])]
      ),
      makeStep('EE000003-s2', 'Bump-test rotation direction uncoupled and log phase currents under load',
        'With driven belt or coupling disconnected, momentarily energize ("bump") the motor to verify rotation direction matches the driven machine (swapping any two of the three lines on a 3-phase motor reverses rotation cleanly), then couple load and measure current on all phases with a clamp ammeter.',
        ['src-doe-motors-sourcebook'],
        {
          auditory: aiClaim('Smooth, quiet electromagnetic hum and cooling-fan airflow without bearing whine or mechanical knocking.', ['src-doe-motors-sourcebook'], 'high'),
          tactile: aiClaim('Motor frame remains comfortably below thermal class limits with minimal housing vibration.', ['src-doe-motors-sourcebook'], 'medium'),
        },
        [makeFailure('EE000003-f2', 'Medium', 'Motor runs backwards or draws unbalanced phase currents (>2–5% voltage imbalance causes severe rotor heating).', 'Incorrect phase sequence or poor single-phase voltage balance on supply lines.', 'Swap any two 3-phase leads after lockout to reverse rotation, and balance phase supply voltages before continuous duty.', ['src-doe-motors-sourcebook'])]
      ),
    ],
    safety: [
      'CRITICAL LOCKOUT/TAGOUT & ROTATION HAZARD: Never work inside motor junction boxes without verifying zero energy with a calibrated voltmeter; uncouple loads before bump-testing rotation so pumps or saws are not driven backwards.',
      'Never bypass thermal overload protection; stalled or single-phased motors overheat rapidly into winding fires.',
    ],
    successCriteria: ['Winding insulation is intact, frame is earthed, rotation matches driven equipment, and clamp-ammeter phase currents are balanced within nameplate FLA.'],
    outputSpecification: 'Commissioned electric motor installation with recorded FLA, overload setting, phase balance, and rotation verification.',
    dependencies: [{ nodeId: 'ED000001', type: 'prerequisite', version: null }],
  }),

  // Clean Biomass & Biogas Energy (2 nodes)
  makeNode({
    id: 'FD000001',
    title: 'Insulated Rocket Stove & Clean Biomass Combustion Chamber',
    epoch: 'Industrial',
    tags: ['Energy', 'Materials', 'Infrastructure'],
    sources: ['src-aprovecho-epa-agstar', 'src-usda-wood-handbook'],
    summary: 'Construct a high-efficiency natural-draft biomass cookstove following Aprovecho design principles: an insulated L-shaped combustion elbow, metered stick-tip fuel shelf, adequate secondary-burn residence chimney, and narrow pot skirt to slash fuelwood consumption and toxic indoor PM2.5/CO emissions.',
    inputs: [
      makeResource('G-00100', '1', 'insulated L-tunnel refractory core & metal skirt', 'Lightweight low-thermal-mass insulating brick/perlite-clay chamber maintaining uniform cross-sectional area and tight pot skirt gap.', ['src-aprovecho-epa-agstar'], 'high'),
      makeResource('G-00012', '1-2', 'kg dry split kindling sticks', 'Thin, dry (<20% MC) split sticks fed gradually by tips only.', ['src-aprovecho-epa-agstar', 'src-usda-wood-handbook'], 'high'),
    ],
    outputs: [makeResource('G-00100', '1', 'clean-burning rocket stove assembly', 'High-efficiency natural-draft solid-fuel stove achieving high combustion efficiency with minimal visible smoke.', ['src-aprovecho-epa-agstar'], 'high')],
    tools: [],
    steps: [
      makeStep('FD000001-s1', 'Form insulated L-elbow combustion chamber with uniform cross-sectional area',
        'Build an L-shaped feed tunnel and vertical insulated riser (~2.5–3× feed diameter in height) lined with lightweight insulating refractory material (avoiding heavy solid brick or bare uninsulated steel around the fire core) so core temperatures climb rapidly above ~600°C to oxidize wood gases completely.',
        ['src-aprovecho-epa-agstar'],
        {
          visual: aiClaim('Clean hot flame rises briskly up the insulated chimney with negligible unburned black smoke exiting the pot gap.', ['src-aprovecho-epa-agstar'], 'high'),
          auditory: aiClaim('Steady "rocket" draft roar indicates strong buoyant airflow drawing primary air underneath the elevated fuel shelf.', ['src-aprovecho-epa-agstar'], 'high'),
        },
        [makeFailure('FD000001-f1', 'Medium', 'Stove smokes heavily and blackens pot bottoms.', 'Dense uninsulated walls chilled the flame below ~600°C, or pot rested too close/far from chimney outlet choking draft.', 'Use lightweight insulating refractory lining, keep cross-sectional flow area constant through the skirt gap, and leave ~2–3 cm clearance above chimney top.', ['src-aprovecho-epa-agstar'])]
      ),
      makeStep('FD000001-s2', 'Meter dry stick tips over air shelf and surround pot with thermal skirt',
        'Place dry kindling sticks on an elevated horizontal shelf inside the feed tunnel so primary air enters underneath the burning tips; push sticks inward gradually (metering fuel rather than stuffing the tunnel full) and seat the cooking pot inside a closely spaced outer skirt forcing hot gases to scrub pot walls.',
        ['src-aprovecho-epa-agstar'],
        {
          olfactory: aiClaim('Sharp acrid woodsmoke drops markedly once insulated riser reaches operating temperature and only stick tips burn.', ['src-aprovecho-epa-agstar'], 'medium'),
          tactile: unknownClaim('Do not touch the stove body or chimney to judge combustion temperature; use water-boil timing and visual flame/smoke cleanliness.'),
        },
        [makeFailure('FD000001-f2', 'Medium', 'Sudden burst of thick white smoke erupts from feed mouth.', 'Too many sticks jammed tightly into the tunnel blocked airflow and drove massive pyrolysis gas release without enough oxygen ("too much gas, too little flame").', 'Burn only 2–4 small dry stick tips at a time leaving open air space beneath and around the fuel.', ['src-aprovecho-epa-agstar'])]
      ),
    ],
    safety: [
      'CRITICAL CO & INDOOR AIR SAFETY: Even well-tuned biomass stoves produce carbon monoxide (CO) and fine particulates; always operate outdoors or under a properly drafted exterior chimney hood—never in an unvented room.',
      'Ensure pot supports and stove base are wide and stable to prevent scalding boiling-pot tip-overs.',
    ],
    successCriteria: ['Sustains clean rapid draft after warm-up, boils measured water with significantly less dry wood than a 3-stone fire, and produces minimal visible smoke when metered cleanly.'],
    outputSpecification: 'Insulated rocket elbow stove and fitted pot skirt with documented tunnel diameter, riser height, and fuel consumption per boil.',
    dependencies: [{ nodeId: 'FA000001', type: 'prerequisite', version: null }],
  }),

  makeNode({
    id: 'FD000002',
    title: 'Anaerobic Biodigester for Biogas (Methane) & Digestate',
    epoch: 'Industrial',
    tags: ['Energy', 'Agriculture', 'Chemical'],
    sources: ['src-aprovecho-epa-agstar'],
    summary: 'Operate an airtight, oxygen-free anaerobic digester at mesophilic temperatures (~35–40°C) to convert livestock manure and organic slurry into flammable biogas (50–70% CH4, 30–45% CO2) and stabilized nutrient-rich digestate, incorporating H2S scrubbing, condensate trapping, and flame-arrestor safeguards.',
    inputs: [
      makeResource('G-00101', '1', 'airtight anaerobic digester & scrubber train', 'Leak-tested dark chamber with submerged inlet/outlet hydraulic seals, iron-oxide H2S scrubber, water trap, and brass mesh flame arrestor.', ['src-aprovecho-epa-agstar'], 'high'),
      makeResource('G-00023', '5-20', 'kg/day fresh manure & water slurry (~1:1)', 'Uncontaminated ruminant/swine manure or chopped food waste diluted cleanly without antibiotics or harsh disinfectants.', ['src-aprovecho-epa-agstar'], 'high'),
    ],
    outputs: [
      makeResource('G-00102', '0.3-2.0', 'm³/day scrubbed biogas & liquid digestate', 'Low-H2S methane fuel (~50–70% CH4) plus odor-reduced agricultural fertilizer effluent.', ['src-aprovecho-epa-agstar'], 'medium'),
    ],
    tools: [],
    steps: [
      makeStep('FD000002-s1', 'Soap-test gas seals, inoculate anaerobic slurry, and maintain mesophilic warmth',
        'Pressure-test all gas fittings with soapy water for zero leaks, seed the digester with active anaerobic sludge/rumen manure diluted ~1:1 with warm water (avoiding oxygen entry via submerged inlet/outlet pipes), and insulate/heat toward steady mesophilic temperature (~35–40°C).',
        ['src-aprovecho-epa-agstar'],
        {
          visual: aiClaim('Gas holder inflates steadily while soap solution around every valve and seam shows zero expanding bubbles.', ['src-aprovecho-epa-agstar'], 'high'),
          olfactory: aiClaim('Properly balanced anaerobic digester slurry has a mild earthy-tar/silage odor; sharp sour acid smell signals volatile fatty acid buildup ("sour digester") from overfeeding.', ['src-aprovecho-epa-agstar'], 'medium'),
        },
        [makeFailure('FD000002-f1', 'High', 'Initial gas collected fails to ignite or digester goes sour (pH <6.5).', 'First gas batches contain mostly CO2 and displaced N2 air; overfeeding fast-fermenting sugars outpaced slow methanogens.', 'Purge initial non-flammable startup gas safely outdoors, pause feeding until pH recovers near 6.8–7.4, and feed steady moderate daily rations.', ['src-aprovecho-epa-agstar'])]
      ),
      makeStep('FD000002-s2', 'Scrub corrosive H2S, drain water traps, and burn strictly through a flame arrestor',
        'Route biogas through a water condensate trap at the lowest pipe point, pass through iron-oxide pellets/rusted steel wool (converting toxic corrosive H2S into iron sulfide), and supply low-pressure biogas burners solely via a verified metal-mesh flame arrestor.',
        ['src-aprovecho-epa-agstar'],
        {
          visual: aiClaim('Clean scrubbed biogas burns with a steady pale-blue laminar flame without yellow soot or rotten-egg exhaust.', ['src-aprovecho-epa-agstar'], 'high'),
          tactile: unknownClaim('Never judge gas pressure or leaks by hand or open flame; use a water U-tube manometer and soap-bubble solution.'),
        },
        [makeFailure('FD000002-f2', 'High', 'Gas line clogs with condensed water or corrodes brass valves rapidly.', 'Warm saturated biogas condensed water in unsloped piping, or un-scrubbed H2S formed sulfuric acid condensate.', 'Slope all gas lines toward drainable water traps and regenerate/replace iron-oxide H2S scrubber media regularly.', ['src-aprovecho-epa-agstar'])]
      ),
    ],
    safety: [
      'CRITICAL EXPLOSION & ASPHYXIATION HAZARD: Methane-air mixtures (5–15% CH4) explode violently on ignition, and un-scrubbed hydrogen sulfide (H2S) is acutely toxic even at low ppm (olfactory fatigue masks lethal levels!). Keep digesters outdoors, strictly prohibit smoking/sparks, never enter a digester tank without confined-space SCBA/ventilation, and ALWAYS use a flame arrestor.',
      'Never burn startup gas until tested safely at an isolated burner tip after initial CO2/air purge.',
    ],
    successCriteria: ['Soap-tested gas train holds steady pressure with zero leaks, gas ignites cleanly with a steady blue flame through a flame arrestor, and effluent pH remains near neutral (6.8–7.5).'],
    outputSpecification: 'Insulated anaerobic digester with verified leak-free H2S scrubber, water trap, flame arrestor, and logged daily feed/gas yield.',
    dependencies: [],
  }),
];
