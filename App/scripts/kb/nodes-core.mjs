import { aiClaim, atomicStep, makeCoreNode, makeFailure, makeResource, makeStep, plainUnknownClaim, revisedUnknownClaim, unknownClaim } from './helpers.mjs';

export const CORE_NODES = [
  // R01
  makeCoreNode({
    id: 'PA000001',
    title: 'Lithic Raw-Material Identification & Selection',
    epoch: 'Paleolithic',
    tags: ['Materials', 'Tools', 'Survival'],
    sources: ['src-whittaker-flintknapping', 'src-andrefsky-lithics', 'src-conchoidal-framework'],
    summary: 'Identify brittle, isotropic, fine-grained silica-rich stones (chert, flint, obsidian, fine quartzite) capable of predictable conchoidal fracture while screening out internal frost cracks and coarse crystalline flaws.',
    inputs: [makeResource('G-00001', '1-5', 'kg raw cobbles', 'Unweathered nodules free of deep bedding planes or freeze-thaw microfractures.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'])],
    outputs: [makeResource('G-00137', '1-3', 'kg tested toolstone core', 'Cortex-tested raw lithic core confirmed for homogeneous fine texture and predictable fracture.', ['src-whittaker-flintknapping'])],
    tools: ['G-00031'],
    steps: [
      makeStep('PA000001-s1', 'Inspect geological source and surface texture',
        'Examine cobbles from alluvial beds or outcrops for dense, smooth, waxy-to-glassy luster and absence of visible mineral grain boundaries, chalky seams, or parallel cleavage planes.',
        ['src-whittaker-flintknapping', 'src-andrefsky-lithics'],
        {
          visual: aiClaim('Freshly exposed interior appears homogeneous and matte-waxy to glassy rather than sugary or layered.', ['src-andrefsky-lithics']),
          tactile: aiClaim('Smooth, dense feel on fresh surfaces with sharp edge feel compared to gritty coarse sandstone.', ['src-whittaker-flintknapping']),
        },
        [makeFailure('PA000001-f1', 'Medium', 'Selecting coarse sedimentary or heavily weathered cobbles that crumble on impact.', 'High porosity, coarse grain boundaries, or deep chemical weathering prevent smooth Hertzian crack propagation.', 'Discard crumbling cobbles and sample fresher exposures or sub-surface nodules.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'])]
      ),
      atomicStep('PA000001-s2', 'Tap the cobble and listen',
        'Tap the cobble lightly with a hard hammerstone and listen to the sound.',
        ['src-whittaker-flintknapping', 'src-conchoidal-framework'],
        {
          auditory: aiClaim('Sound, unfractured nodules produce a crisp, high-pitched ringing clink when tapped; internally cracked stone sounds dull or flat.', ['src-whittaker-flintknapping']),
        },
        []
      ),
      atomicStep('PA000001-s2b', 'Strike off a small test flake',
        'Strike an existing natural acute edge (<90°) lightly with the hammerstone to remove a small test flake and expose the rock beneath the outer cortex.',
        ['src-whittaker-flintknapping', 'src-conchoidal-framework'],
        {
          visual: aiClaim('Clean ripple marks and a smooth curved bulb of percussion appear on the detached flake face.', ['src-conchoidal-framework']),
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
  makeCoreNode({
    id: 'PA000002',
    title: 'Stone-Tool Production & Edge Maintenance (Flintknapping)',
    epoch: 'Paleolithic',
    tags: ['Tools', 'Materials', 'Survival'],
    sources: ['src-whittaker-flintknapping', 'src-andrefsky-lithics', 'src-dibble-lithic-mechanics', 'src-conchoidal-framework'],
    summary: 'Produce sharp flakes and bifacial cutting edges from tested toolstone using controlled platform angle preparation (<90°), direct hard/soft percussion, and pressure-flaking maintenance.',
    inputs: [makeResource('G-00137', '0.5-2', 'kg tested core', 'Flaw-free chert, flint, or obsidian core with accessible platform margins.', ['src-whittaker-flintknapping'])],
    outputs: [makeResource('G-00002', '1-10', 'flakes or 1 biface', 'Sharp feathered-termination flakes or shaped cutting tool.', ['src-whittaker-flintknapping', 'src-dibble-lithic-mechanics'])],
    tools: ['G-00031', 'G-00032', 'G-00033'],
    steps: [
      atomicStep('PA000002-s1', 'Find or make an acute platform angle',
        'Identify or establish an exterior platform angle strictly less than 90° (typically ~65–80°).',
        ['src-whittaker-flintknapping', 'src-dibble-lithic-mechanics'],
        {
          visual: aiClaim('Target ridge runs down the core face below the striking point to guide flake length.', ['src-dibble-lithic-mechanics']),
        },
        [makeFailure('PA000002-f1', 'Medium', 'Platform crushes into powder without detaching a flake.', 'Exterior platform angle is ≥90° or edge was left too thin without abrasion.', 'Re-establish an acute bevel from the opposite face and abrade firmly before striking again.', ['src-whittaker-flintknapping', 'src-dibble-lithic-mechanics'])]
      ),
      atomicStep('PA000002-s1b', 'Abrade the platform edge',
        'Lightly scrub the platform edge with a coarse abrader stone so the percussor bites cleanly instead of crushing weak overhangs.',
        ['src-whittaker-flintknapping', 'src-dibble-lithic-mechanics'],
        {
          tactile: aiClaim('Abraded platform margin feels slightly dulled and sturdy rather than paper-thin and crumbly.', ['src-whittaker-flintknapping']),
        },
        []
      ),
      atomicStep('PA000002-s2', 'Support the core',
        'Support the core firmly against a padded thigh or leather guard.',
        ['src-whittaker-flintknapping', 'src-conchoidal-framework'],
        {},
        []
      ),
      atomicStep('PA000002-s2b', 'Strike off a flake',
        'Strike inward and downward with a hammerstone or soft billet at a controlled distance back from the platform edge.',
        ['src-whittaker-flintknapping', 'src-conchoidal-framework'],
        {
          kinesthetic: aiClaim('Clean detachment feels crisp with minimal rebound shock into the supporting hand.', ['src-whittaker-flintknapping']),
          visual: aiClaim('Flake terminates cleanly in a razor-thin feathered edge rather than rolling abruptly outward.', ['src-andrefsky-lithics']),
        },
        [makeFailure('PA000002-f2', 'High', 'Hinge or step termination leaves an abrupt wall on the core face blocking subsequent thinning.', 'Insufficient striking force, overly obtuse angle, or poor follow-through caused fracture energy to stall.', 'Approach from the opposite edge or an adjacent ridge to undercut and remove the step/hinge mass.', ['src-whittaker-flintknapping', 'src-andrefsky-lithics'])]
      ),
      makeStep('PA000002-s3', 'Retouch and resharpen working edge by pressure flaking',
        'Press a pointed antler or hardwood flaker inward and downward against a supported, abraded edge to pop off small shaping flakes and restore dull cutting edges.',
        ['src-whittaker-flintknapping'],
        {
          auditory: aiClaim('Sharp, quiet snap confirms clean pressure-flake detachment.', ['src-whittaker-flintknapping']),
          tactile: plainUnknownClaim('No sourced touch cue has been recorded for this step.'),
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
  makeCoreNode({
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
      atomicStep('PB000001-s1', 'Harvest mature stalks',
        'Collect mature, unrotted fibrous stalks near the end of the growing season, when bast cell walls are well developed.',
        ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'],
        {
          visual: aiClaim('Mature stems show firm fibrous outer bark rather than soft watery green shoots.', ['src-bergfjord-nettle-2012']),
          tactile: aiClaim('Outer bark peels in long continuous ribbons when scored rather than snapping short.', ['src-bodros-nettle-tensile']),
        },
        [makeFailure('PB000001-f1', 'Medium', 'Harvested fibers snap easily with low tensile strength.', 'Stems were harvested too young (underdeveloped cellulose walls) or already field-rotted by fungi.', 'Harvest mature standing stems before prolonged winter decay and dry promptly if not retting immediately.', ['src-bodros-nettle-tensile'])]
      ),
      atomicStep('PB000001-s1b', 'Strip leaves and side shoots',
        'Strip off leaves and side shoots.',
        ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'],
        {},
        []
      ),
      atomicStep('PB000001-s2', 'Loosen the bast from the woody core',
        'Either split and peel the outer fibrous bark directly from crushed stalks, or ret the stalks in dew or water under regular inspection to loosen the pectin binders.',
        ['src-bergfjord-bast-microscopy', 'src-bergfjord-nettle-2012'],
        {
          tactile: aiClaim('Properly retted bast slips cleanly off the inner woody core without turning mushy.', ['src-bergfjord-nettle-2012']),
          olfactory: aiClaim('Water retting produces a noticeable organic fermentation odor; pungent putrefaction indicates over-retting risk.', ['src-bergfjord-nettle-2012']),
        },
        [makeFailure('PB000001-f2', 'High', 'Over-retted fibers weaken and turn brittle or slimy.', 'Microbial breakdown progressed past pectin into the structural cellulose microfibrils.', 'Inspect retted stalks daily; stop retting immediately once bark separates cleanly from the core, rinse, and air-dry.', ['src-bergfjord-nettle-2012', 'src-bodros-nettle-tensile'])]
      ),
      atomicStep('PB000001-s2b', 'Dry the stalks',
        'Dry the retted stalks before breaking them.',
        ['src-bergfjord-bast-microscopy', 'src-bergfjord-nettle-2012'],
        {},
        []
      ),
      atomicStep('PB000001-s2c', 'Break and comb away the woody core',
        'Break the brittle inner woody core (hurd) and comb it away from the fibers.',
        ['src-bergfjord-bast-microscopy', 'src-bergfjord-nettle-2012'],
        {},
        []
      ),
    ],
    safety: ['Wear gloves when handling fresh stinging nettle (Urtica dioica) or irritating sap plants; wash hands after water retting due to microbial load in stagnant retting water.'],
    successCriteria: ['Individual extracted fiber strands flex without snapping and resist hand-pull breakage with uniform pale-tan to silvery cellulose strands.'],
    outputSpecification: 'Dry, comb-cleaned cellulose bast fiber bundles with woody hurd removed and natural twist direction noted.',
    dependencies: [],
  }),

  // R04
  makeCoreNode({
    id: 'PB000002',
    title: 'Two-Ply Reverse-Wrap Fiber Cordage',
    epoch: 'Paleolithic',
    tags: ['Materials', 'Tools', 'Survival'],
    sources: ['src-ropemaker-two-strand', 'src-hardy-cord-2020', 'src-bohr-olsen-rope-2011', 'src-wallenberg-splicing-2026'],
    summary: 'Make two-ply cord by hand from prepared plant fibers: twist both strands in one direction, wrap them around each other in the opposite direction so that the cord cannot unwind, and add new fibers a little at a time, keeping the joins in the two strands apart.',
    inputs: [makeResource('G-00004', '30-100', 'grams bast fiber', 'Cleaned fiber bundles, long enough to start off-center with one side about twice as long as the other.', ['src-ropemaker-two-strand'])],
    outputs: [makeResource('G-00005', '2-5', 'meters 2-ply cordage', 'Even two-ply cord in which the twist of the strands is balanced by the wrap in the opposite direction.', ['src-ropemaker-two-strand', 'src-bohr-olsen-rope-2011'])],
    tools: [],
    steps: [
      atomicStep('PB000002-s1', 'Fold the bundle off-center',
        'Fold the fiber bundle off-center, with one side about twice as long as the other, so that the first joins do not weaken both strands at the same place.',
        ['src-ropemaker-two-strand', 'src-hardy-cord-2020'],
        {},
        []
      ),
      atomicStep('PB000002-s1b', 'Twist both strands in the same direction',
        'Twist both strands in the same direction (for example S-twist).',
        ['src-ropemaker-two-strand', 'src-hardy-cord-2020'],
        {
          tactile: revisedUnknownClaim('The cited sources describe no reliable feel for a well-balanced cord.'),
        },
        []
      ),
      atomicStep('PB000002-s1c', 'Wrap the strands around each other the opposite way',
        'Wrap the two strands around each other in the direction opposite to their twist (Z-ply), and repeat the twist and the wrap along the length.',
        ['src-ropemaker-two-strand', 'src-hardy-cord-2020'],
        {
          visual: aiClaim('The strands form an even spiral along the cord. In an ideal two-strand rope the twists balance at a pitch angle of 39.4°, measured from the plane across the rope.', ['src-bohr-olsen-rope-2011']),
        },
        [makeFailure('PB000002-f1', 'Medium', 'Cord unravels immediately when released.', 'The strands were twisted and wrapped in the same direction instead of opposite directions.', 'Wrap the two strands in the direction opposite to their own twist.', ['src-hardy-cord-2020', 'src-bohr-olsen-rope-2011'])]
      ),
      atomicStep('PB000002-s2', 'Lay in new fibers before a strand runs out',
        'When a strand becomes short or thin, lay a few new fibers alongside it and twist them in. Add a few fibers often instead of many at once, and keep the joins in the two strands apart.',
        ['src-ropemaker-two-strand'],
        {
          visual: aiClaim('The cord stays smooth and even in thickness; frequent thin additions give a more uniform cord than one large bunch.', ['src-ropemaker-two-strand']),
          auditory: unknownClaim('No diagnostic auditory cue is documented for manual cordage twisting.'),
        },
        []
      ),
      atomicStep('PB000002-s2b', 'Trap the free ends',
        'Tuck the free ends of the new fibers under the other strand so that they do not pull out.',
        ['src-ropemaker-two-strand'],
        {},
        [makeFailure('PB000002-f2', 'High', 'Cord pulls apart at a splice.', 'The free ends of the new fibers were not held under the other strand, or both strands were joined at the same place.', 'Add fibers before a strand runs out, trap their ends under the other strand and keep the joins apart. The cited sources give no tested overlap for cord under load; in experiments with linen thread, flax ribbons overlapped by a few centimetres.', ['src-ropemaker-two-strand', 'src-wallenberg-splicing-2026'])]
      ),
    ],
    safety: ['Never rely on unrated hand-made natural cordage for human life-support suspension or overhead loads without generous safety margins and destructive sample load testing.'],
    successCriteria: ['Finished cord does not unravel when slack, has an even diameter, and passes a pull test suited to its intended use.'],
    outputSpecification: 'Continuous two-ply plant-fiber cord with staggered splices and knotted or whipped ends.',
    dependencies: [{ nodeId: 'PB000001', type: 'prerequisite', version: null }],
  }),

  // R05
  makeCoreNode({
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
    outputs: [makeResource('G-00138', '1', 'joined frame assembly', 'Triangulated notched-and-lashed timber joint assembly capable of resisting shear and racking.', ['src-usda-wood-handbook'])],
    tools: ['G-00002'],
    steps: [
      atomicStep('PC000001-s1', 'Select straight-grained poles',
        'Select structural poles with straight longitudinal grain (parallel to the load axis).',
        ['src-usda-wood-handbook'],
        {},
        []
      ),
      atomicStep('PC000001-s1b', 'Strip the bark',
        'Strip the bark to reduce insect and fungal decay during seasoning.',
        ['src-usda-wood-handbook'],
        {
          visual: aiClaim('Bark-stripped wood shows continuous straight grain lines without large dead knots near mid-span tension faces.', ['src-usda-wood-handbook']),
          tactile: aiClaim('Seasoned wood feels noticeably lighter and drier than green timber, which shrinks tangentially and radially as it dries below fiber saturation (~30% MC).', ['src-usda-wood-handbook']),
        },
        []
      ),
      atomicStep('PC000001-s1c', 'Place horizontal beams with the bow upward',
        'Orient natural sweep upward on horizontal beams.',
        ['src-usda-wood-handbook'],
        {},
        [makeFailure('PC000001-f1', 'High', 'Horizontal beam splits or breaks suddenly under load.', 'Large knot or severe cross-grain located on the lower (tension) side of a bending member greatly reduces modulus of rupture.', 'Keep knot-free straight grain on the tension face, increase pole diameter, or reduce unsupported span.', ['src-usda-wood-handbook'])]
      ),
      atomicStep('PC000001-s2', 'Cut shallow seating notches',
        'Cut shallow seating notches (≤1/4 pole depth to avoid weakening the beam) so vertical loads bear directly wood-on-wood.',
        ['src-usda-wood-handbook'],
        {},
        []
      ),
      atomicStep('PC000001-s2b', 'Lash the joints',
        'Bind the joints with square or diagonal lashings.',
        ['src-usda-wood-handbook'],
        {},
        [makeFailure('PC000001-f2', 'Medium', 'Lashings loosen days or weeks after construction.', 'Green poles shrink radially/tangentially during drying below 30% moisture content and wet cordage stretches.', 'Use seasoned poles where possible, pre-stretch cordage, rely on wood-on-wood bearing notches, and re-tension lashings after drying.', ['src-usda-wood-handbook'])]
      ),
      atomicStep('PC000001-s2c', 'Tighten with frapping turns',
        'Tighten each lashing with frapping turns perpendicular to it.',
        ['src-usda-wood-handbook'],
        {
          kinesthetic: aiClaim('Completed joint shows zero play or rotation when racked by hand.', ['src-usda-wood-handbook']),
          auditory: plainUnknownClaim('No sourced sound cue has been recorded for this step.'),
        },
        []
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
  makeCoreNode({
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
      atomicStep('PD000001-s1', 'Wet a sample to a workable consistency',
        'Wet a small sample to workable consistency.',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {},
        []
      ),
      atomicStep('PD000001-s1b', 'Bend a coil to test plasticity',
        'Roll a pencil-thick coil and bend it around a finger to test plasticity.',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {
          tactile: aiClaim('Workable plastic clay bends into a tight loop without tearing; overly sticky "fat" smectite-rich clay clings heavily to fingers and shrinks excessively.', ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime']),
        },
        []
      ),
      atomicStep('PD000001-s1c', 'Dry a test bar to measure shrinkage',
        'Dry a measured 100 mm test bar and measure the linear shrinkage percentage.',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Excessive drying cracks or >10–12% bar shrinkage indicates high-shrink clay requiring non-plastic temper.', ['src-rye-pottery-smithsonian']),
        },
        [makeFailure('PD000001-f1', 'High', 'Pure untempered clay cracks apart while drying.', 'High clay-mineral surface area (especially smectite/montmorillonite) causes steep moisture-gradient shrinkage stresses.', 'Blend 15–30% inert temper (sand or crushed grog) thoroughly into the clay and re-test shrinkage bars.', ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'])]
      ),
      atomicStep('PD000001-s2', 'Remove limestone pebbles',
        'Dry, crush, and sieve the raw clay (or levigate it in water) to remove limestone pebbles (>1 mm).',
        ['src-rye-pottery-smithsonian'],
        {
          olfactory: aiClaim('Damp natural clay has a characteristic earthy geosmin scent; sour sulfurous odor indicates anaerobic bacterial aging (often improving plasticity if free of debris).', ['src-rye-pottery-smithsonian']),
        },
        [makeFailure('PD000001-f2', 'High', 'Lime popping (spalling craters) blows out vessel walls days after firing.', 'Unremoved calcium carbonate (limestone) chunks calcined to CaO during firing and later expanded explosively by absorbing ambient humidity.', 'Sieve dry clay finely or levigate to remove all carbonate pebbles prior to tempering.', ['src-rye-pottery-smithsonian'])]
      ),
      atomicStep('PD000001-s2b', 'Fold in temper',
        'Fold in measured non-plastic temper.',
        ['src-rye-pottery-smithsonian'],
        {},
        []
      ),
      atomicStep('PD000001-s2c', 'Wedge the clay',
        'Knead or wedge repeatedly to equalize moisture and expel trapped air pockets.',
        ['src-rye-pottery-smithsonian'],
        {
          visual: aiClaim('Cross-section sliced with a cord shows uniform temper dispersion with zero air voids or dry streaks.', ['src-rye-pottery-smithsonian']),
        },
        []
      ),
    ],
    safety: ['Control dry clay and silica sand dust during crushing and sieving by working outdoors upwind or using wet levigation; crystalline silica dust is a serious respiratory hazard.'],
    successCriteria: ['Tempered test bar dries intact without warping or cracking and bends cleanly as a wet coil without surface tearing.'],
    outputSpecification: 'Documented clay-temper paste with measured drying shrinkage rate, temper ratio, and verified absence of coarse limestone inclusions.',
    dependencies: [],
  }),

  // R07
  makeCoreNode({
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
      atomicStep('PD000002-s1', 'Form the base',
        'Form a slightly rounded flat base.',
        ['src-rye-pottery-smithsonian'],
        {},
        []
      ),
      atomicStep('PD000002-s1b', 'Stack coils',
        'Stack uniform coils, each slightly overlapping the one below.',
        ['src-rye-pottery-smithsonian'],
        {},
        []
      ),
      atomicStep('PD000002-s1c', 'Smear every join',
        'Smear clay firmly downward across every interior and exterior join while supporting the opposite wall to maintain even thickness (typically 6–10 mm).',
        ['src-rye-pottery-smithsonian'],
        {
          tactile: aiClaim('Wall thickness feels uniform between thumb and fingers from base to rim with no thin pinched rings or heavy thick lumps.', ['src-rye-pottery-smithsonian']),
          visual: aiClaim('Surface shows smooth joined contours without horizontal seam grooves.', ['src-rye-pottery-smithsonian']),
        },
        [makeFailure('PD000002-f1', 'High', 'Horizontal cracking along coil seams during drying or firing.', 'Incomplete mechanical bonding or overly dry coils prevented clay platelets from interlocking across the join.', 'Score and lightly moisten joins, smear clay firmly across seams on both faces, and avoid joining clay at mismatched moisture states.', ['src-rye-pottery-smithsonian'])]
      ),
      atomicStep('PD000002-s2', 'Dry slowly to leather-hard',
        'Dry vessels slowly out of direct sun and wind, covered loosely at first so rim and base dry at matching rates, until leather-hard.',
        ['src-rye-pottery-smithsonian'],
        {},
        [makeFailure('PD000002-f2', 'Medium', 'Vertical rim cracks or warped base during drying.', 'Uneven evaporation caused the thin rim to shrink faster than the thicker damp base.', 'Keep wall thickness uniform, set vessels on porous boards, invert once leather-hard, and dry slowly under loose cloth or shade.', ['src-rye-pottery-smithsonian'])]
      ),
      atomicStep('PD000002-s2b', 'Smooth or burnish if wanted',
        'Smooth or burnish the leather-hard surface if wanted.',
        ['src-rye-pottery-smithsonian'],
        {},
        []
      ),
      atomicStep('PD000002-s2c', 'Dry to bone-dry',
        'Continue drying until the vessel is fully bone-dry.',
        ['src-rye-pottery-smithsonian'],
        {
          tactile: aiClaim('Bone-dry greenware feels at room temperature against the cheek or wrist rather than cool and damp.', ['src-rye-pottery-smithsonian']),
          visual: aiClaim('Clay color lightens uniformly across the entire base and rim with no dark damp patches remaining.', ['src-rye-pottery-smithsonian']),
        },
        []
      ),
    ],
    safety: ['Bone-dry clay dust should be wiped with a damp sponge rather than dry-sanded indoors to avoid inhaling fine silica and clay particulates.'],
    successCriteria: ['Vessel reaches uniform ambient temperature and lightened dry color with zero visible seam cracks, rim splits, or base warping.'],
    outputSpecification: 'Uniform-walled, crack-free bone-dry greenware ready for slow water-smoking preheat.',
    dependencies: [{ nodeId: 'PD000001', type: 'prerequisite', version: null }],
  }),

  // R08
  makeCoreNode({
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
      atomicStep('FA000001-s1', 'Split large logs',
        'Split logs larger than ~8–10 cm diameter to expose porous end-grain and radial surfaces.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {},
        []
      ),
      atomicStep('FA000001-s1b', 'Stack off the ground',
        'Stack the splits off damp soil under a top cover with open sides so air circulates freely through the pile.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {
          visual: aiClaim('Radial end-grain checking (small radial cracks) develops as wood dries below fiber saturation (~30% MC).', ['src-usda-wood-handbook']),
          tactile: aiClaim('Seasoned fuel feels noticeably lighter and warmer to the touch than heavy, cool green wood.', ['src-usda-wood-handbook']),
        },
        [makeFailure('FA000001-f1', 'Medium', 'Stacked wood develops fungal rot or remains too wet (>30% MC) after months.', 'Direct ground contact or airtight plastic wrapping trapped moisture and prevented evaporation.', 'Elevate stacks on skids, leave sides open to prevailing wind, and cover only the top from rain.', ['src-usda-wood-handbook', 'src-fao-charcoal-41'])]
      ),
      atomicStep('FA000001-s2', 'Knock two billets together',
        'Knock two split billets together and listen.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {
          auditory: aiClaim('Dry seasoned wood billets produce a sharp, hollow resonant clack when struck together; wet wood produces a dull thud.', ['src-usda-wood-handbook']),
        },
        []
      ),
      atomicStep('FA000001-s2b', 'Check the moisture',
        'Inspect freshly split interior faces, or measure oven-dry weight loss or a moisture meter reading, to confirm that moisture is below ~20% before firing kilns or hearths.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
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
  makeCoreNode({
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
    outputs: [makeResource('G-00139', '1', 'active controlled hearth fire', 'Sustained flaming hearth fire with documented fuel type, dryness, and airflow context.', ['src-usda-wood-handbook'])],
    tools: ['G-00034', 'G-00002'],
    steps: [
      atomicStep('FA000002-s1', 'Shape the spindle and hearth board',
        'Shape a dry spindle and flat hearth board from compatible soft-to-medium wood.',
        ['src-usda-wood-handbook'],
        {
          tactile: aiClaim('Notched wood feels completely dry and dents slightly with a thumbnail (neither rock-hard nor punky rotten).', ['src-usda-wood-handbook']),
        },
        []
      ),
      atomicStep('FA000002-s1b', 'Burn in the socket',
        'Burn a shallow mating socket into the hearth board with the spindle.',
        ['src-usda-wood-handbook'],
        {},
        [makeFailure('FA000002-f1', 'Medium', 'Socket polishes glossy and squeaks without producing dark dust.', 'Excessive resin, overly dense wood, or insufficient downward pressure glazed the interface instead of abrading dust.', 'Roughen the socket with a pinch of dry sand or switch to a less resinous, lower-density wood species.', ['src-usda-wood-handbook'])]
      ),
      atomicStep('FA000002-s1c', 'Carve the notch',
        'Carve a ~45° V-shaped notch that stops just short of the socket center, to collect fine char dust.',
        ['src-usda-wood-handbook'],
        {
          visual: aiClaim('Socket shows a clean dark scorched ring and notch apex reaches near the socket center.', ['src-usda-wood-handbook']),
        },
        []
      ),
      atomicStep('FA000002-s2', 'Bow until the dust pile smokes',
        'Operate smooth full-length bow strokes with steady downward pressure until coarse brown dust shifts to fine black char and dense smoke rises from the notch pile itself.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {
          visual: aiClaim('Char dust transitions from tan to fine dark brown/black and emits a persistent thin plume of smoke after drilling stops.', ['src-usda-wood-handbook']),
          olfactory: aiClaim('Sharp acrid wood-pyrolysis scent intensifies just as the char pile approaches self-ignition.', ['src-usda-wood-handbook']),
          auditory: aiClaim('Smooth, quiet rhythmic grinding rather than high-pitched squeaking indicates active char production.', ['src-usda-wood-handbook']),
        },
        []
      ),
      atomicStep('FA000002-s2b', 'Pause and check for an ember',
        'Pause and verify that the ember glows and keeps itself going.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {},
        [makeFailure('FA000002-f2', 'Medium', 'Dust pile smokes while drilling but cools immediately when stopping.', 'Moisture in the wood absorbed thermal energy via evaporation or drilling stopped before the char mass exceeded ~400°C.', 'Pre-dry components, fill the notch completely with fine black dust, and apply a final 10-second burst of higher speed and downward pressure.', ['src-usda-wood-handbook'])]
      ),
      atomicStep('FA000002-s2c', 'Transfer the ember to tinder',
        'Transfer the ember to a dry tinder nest.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {},
        []
      ),
      atomicStep('FA000002-s2d', 'Blow the tinder to flame',
        'Supply a gentle, steady airflow until flame erupts.',
        ['src-usda-wood-handbook', 'src-fao-charcoal-41'],
        {},
        []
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
  makeCoreNode({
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
          tactile: aiClaim('Vessels become too hot to hold comfortably (~60–90°C) evenly all around before entering the main fuel bed.', ['src-rye-pottery-smithsonian']),
          auditory: aiClaim('Absence of popping or ticking sounds indicates moisture is escaping without internal steam pressure buildup.', ['src-rye-pottery-smithsonian']),
        },
        [makeFailure('FB000001-f1', 'High', 'Explosive spalling (dunting flakes pop off vessel walls) early in firing.', 'Rapid heating above 100°C flashed residual pore water into steam faster than clay permeability could vent it.', 'Ensure vessels are truly bone-dry and extend gentle water-smoking preheat before direct flame contact.', ['src-rye-pottery-smithsonian'])]
      ),
      atomicStep('FB000001-s2', 'Build fuel around the preheated vessels',
        'Build dry fuel evenly around and over the preheated vessels.',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {},
        []
      ),
      atomicStep('FB000001-s2b', 'Raise the heat steadily to the peak',
        'Raise the heat steadily through clay dehydroxylation (~500–650°C) and quartz inversion (573°C) to a dull-to-cherry red glow (~700–850°C).',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Vessels glow dull red (~650–750°C) to bright cherry red (~800–900°C) inside the ember bed.', ['src-rye-pottery-smithsonian']),
        },
        []
      ),
      atomicStep('FB000001-s2c', 'Cool slowly under the ash',
        'Let the ash blanket insulate the vessels while they cool slowly to ambient temperature.',
        ['src-rye-pottery-smithsonian', 'src-usgs-mcs-clays-lime'],
        {
          auditory: aiClaim('Once completely cool, properly fired earthenware emits a clear metallic-like ring when tapped lightly with a knuckle, whereas underfired clay sounds dull.', ['src-rye-pottery-smithsonian']),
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
  makeCoreNode({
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
      atomicStep('FC000001-s1', 'Stack the logs densely',
        'Arrange seasoned logs densely around a central kindling chimney to minimize void spaces.',
        ['src-fao-charcoal-41'],
        {},
        []
      ),
      atomicStep('FC000001-s1b', 'Cover with brush and damp soil',
        'Cover the stack with a layer of green brush or leaves and then with damp sandy soil (10–20 cm thick).',
        ['src-fao-charcoal-41'],
        {
          visual: aiClaim('Earth cover is continuous and compacted without open cracks that could admit uncontrolled air.', ['src-fao-charcoal-41']),
          tactile: aiClaim('Cover soil is slightly damp and sandy-loam enough to seal without baking into wide shrinkage fissures.', ['src-fao-charcoal-41']),
        },
        [makeFailure('FC000001-f1', 'High', 'Air leaks develop in the soil mantle, burning wood completely to white ash.', 'Dry clayey cover cracked under heat or rapid settling collapsed part of the stack.', 'Patrol the mound continuously and immediately patch any glowing cracks or settling depressions with fresh damp earth.', ['src-fao-charcoal-41'])]
      ),
      atomicStep('FC000001-s1c', 'Leave air inlets and a flue',
        'Leave small air inlets at the base and a flue at the top.',
        ['src-fao-charcoal-41'],
        {},
        []
      ),
      atomicStep('FC000001-s2', 'Light the central flue',
        'Ignite the central flue and allow moisture to vent as thick white steam-smoke.',
        ['src-fao-charcoal-41'],
        {},
        []
      ),
      atomicStep('FC000001-s2b', 'Throttle the air inlets',
        'Progressively throttle the base air inlets once heavy yellowish-grey acrid pyrolysis smoke emerges.',
        ['src-fao-charcoal-41'],
        {
          olfactory: aiClaim('Acrid wood-vinegar and tar smell peaks during active pyrolysis and subsides noticeably as carbonization finishes.', ['src-fao-charcoal-41']),
        },
        []
      ),
      atomicStep('FC000001-s2c', 'Watch for thin blue smoke',
        'Watch the vent smoke until it turns thin, crisp, and pale blue.',
        ['src-fao-charcoal-41'],
        {
          visual: aiClaim('Smoke progresses from dense white water vapor → heavy yellow-grey pyrolysis smoke → thin translucent blue haze signaling carbonization completion.', ['src-fao-charcoal-41']),
        },
        [makeFailure('FC000001-f2', 'Medium', 'Yield contains large amounts of uncarbonized brown "brands".', 'Kiln vents were sealed too early or wet logs prevented heat propagation to outer edges.', 'Use uniformly dried wood and wait until thin blue smoke appears across perimeter vents before final sealing.', ['src-fao-charcoal-41'])]
      ),
      atomicStep('FC000001-s3', 'Plug all vents',
        'Plug all inlet and exhaust vents tightly with damp soil.',
        ['src-fao-charcoal-41'],
        {},
        []
      ),
      atomicStep('FC000001-s3b', 'Let the mound cool completely',
        'Allow the mound to cool completely (often 24–72+ hours depending on size).',
        ['src-fao-charcoal-41'],
        {
          tactile: aiClaim('Soil mantle feels cool to the back of the hand across the entire mound prior to opening.', ['src-fao-charcoal-41']),
        },
        [makeFailure('FC000001-f3', 'High', 'Hot charcoal spontaneously re-ignites upon exposure to air when opened prematurely.', 'Residual core temperatures above ~80–100°C rapidly oxidize fresh atmospheric oxygen.', 'Never open a warm kiln; keep water or dry earth ready when raking out and spread charcoal in a thin layer to monitor for hotspots.', ['src-fao-charcoal-41'])]
      ),
      atomicStep('FC000001-s3c', 'Uncover and sort the charcoal',
        'Uncover the mound and sort the lump charcoal.',
        ['src-fao-charcoal-41'],
        {
          auditory: aiClaim('Well-carbonized lump charcoal fractures cleanly with a crisp metallic clink when pieces are tapped together.', ['src-fao-charcoal-41']),
        },
        []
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
  makeCoreNode({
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
      atomicStep('CA000001-s1', 'Load the kiln',
        'Load uniform limestone lumps into a stone or clay kiln with fuel.',
        ['src-usgs-mcs-clays-lime'],
        {},
        []
      ),
      atomicStep('CA000001-s1b', 'Hold 900–1000°C',
        'Maintain ~900–1000°C until thermal decomposition drives off CO2 (CaCO3 → CaO + CO2).',
        ['src-usgs-mcs-clays-lime'],
        {},
        [makeFailure('CA000001-f1', 'Medium', 'Lumps remain dense, heavy, and fail to react with water ("underburnt core").', 'Kiln temperature remained below ~850–900°C or soak time was too short for core calcination.', 'Screen out unslaked core stones after slaking; use smaller, more uniform limestone chunks and maintain >900°C longer.', ['src-usgs-mcs-clays-lime'])]
      ),
      atomicStep('CA000001-s1c', 'Cool the quicklime dry',
        'Cool the quicklime and keep it dry.',
        ['src-usgs-mcs-clays-lime'],
        {
          visual: aiClaim('Fully calcined quicklime lumps appear bright matte white/chalky and slightly shrunken compared to raw grey limestone.', ['src-usgs-mcs-clays-lime']),
          tactile: aiClaim('Properly burnt quicklime feels dramatically lighter (~40–44% mass loss) than unburnt limestone of the same size.', ['src-usgs-mcs-clays-lime']),
        },
        []
      ),
      atomicStep('CA000001-s2', 'Add quicklime slowly to excess water',
        'Add cooled quicklime gradually into a large heat-resistant vessel of clean water while stirring from arm’s length. Never pour a small amount of water onto a large amount of quicklime.',
        ['src-usgs-mcs-clays-lime'],
        {},
        [makeFailure('CA000001-f2', 'High', 'Violent steam eruption and caustic splatter ("drowning" or "burning" the lime).', 'Too little water caused localized overheating above 100°C, or quicklime was dumped in all at once.', 'Always add quicklime incrementally into excess water with continuous stirring and full chemical splash PPE.', ['src-usgs-mcs-clays-lime'])]
      ),
      atomicStep('CA000001-s2b', 'Let the reaction subside',
        'Allow the violent exothermic boiling and steaming (CaO + H2O → Ca(OH)2) to subside.',
        ['src-usgs-mcs-clays-lime'],
        {
          auditory: aiClaim('Vigorous hissing, crackling, and bubbling confirms active exothermic hydration of reactive CaO.', ['src-usgs-mcs-clays-lime']),
          visual: aiClaim('Solid white lumps swell, fracture into fine powder, and form a smooth creamy white suspension.', ['src-usgs-mcs-clays-lime']),
        },
        []
      ),
      atomicStep('CA000001-s2c', 'Sieve the putty',
        'Sieve the slaked lime.',
        ['src-usgs-mcs-clays-lime'],
        {},
        []
      ),
      atomicStep('CA000001-s2d', 'Mature it under water',
        'Mature the putty under a thin water seal.',
        ['src-usgs-mcs-clays-lime'],
        {},
        []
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
  makeCoreNode({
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
      atomicStep('MA000001-s1', 'Lever: place the fulcrum close to the load',
        'For a lever, place a solid non-crushing fulcrum close to the load so that the input lever arm (l_i) greatly exceeds the output arm (l_o) (IMA = l_i / l_o).',
        ['src-openstax-simple-machines'],
        {
          visual: aiClaim('Fulcrum sits squarely on firm ground without tipping; pulley anchor point sits directly above the load center of gravity.', ['src-openstax-simple-machines']),
        },
        [makeFailure('MA000001-f1', 'High', 'Fulcrum kicks out sideways or lever slips off load under tension.', 'Rounded unstable fulcrum or angled load contact generated a lateral thrust component.', 'Use a flat-bedded broad fulcrum block, keep force perpendicular to the lever, and crib/chock the load incrementally as it rises.', ['src-openstax-simple-machines'])]
      ),
      atomicStep('MA000001-s1b', 'Pulleys: count the supporting rope segments',
        'For pulleys, count the supporting rope segments attached to the moving load block to determine the ideal mechanical advantage.',
        ['src-openstax-simple-machines'],
        {
          kinesthetic: aiClaim('Input force drops in proportion to longer pull distance, minus sheave axle friction.', ['src-openstax-simple-machines']),
        },
        []
      ),
      atomicStep('MA000001-s2', 'Reduce friction',
        'Lubricate wooden axles or use smooth sheaves to minimize friction loss (actual MA < ideal MA).',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('MA000001-s2b', 'Haul smoothly',
        'Haul smoothly without shock-loading.',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {
          auditory: aiClaim('Creaking wood fibers or sharp rope-fiber popping warns of approaching overload—stop immediately and lower onto cribbing.', ['src-usda-wood-handbook']),
        },
        [makeFailure('MA000001-f2', 'High', 'Rope parts or beam fractures under dynamic shock load.', 'Jerking a suspended mass multiplies peak tension well above static weight; knots also reduce rope breaking strength.', 'Apply smooth steady pull, inspect rope for abrasion, keep everyone clear of snap-back zones, and never stand under suspended loads.', ['src-openstax-simple-machines', 'src-usda-wood-handbook'])]
      ),
      atomicStep('MA000001-s2c', 'Crib the load as it rises',
        'Slide solid wooden cribbing blocks beneath the lifted load at every step.',
        ['src-openstax-simple-machines', 'src-usda-wood-handbook'],
        {},
        []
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
  makeCoreNode({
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
      atomicStep('MB000001-s1', 'Pre-warm the crucible',
        'Pre-warm the tempered ceramic crucible slowly near the hearth to prevent thermal shock.',
        ['src-copper-chalcolithic-tp', 'src-rye-pottery-smithsonian'],
        {
          visual: aiClaim('Crucible reaches uniform dull-red preheat glow before intense air blast is applied.', ['src-copper-chalcolithic-tp']),
          auditory: aiClaim('Absence of sharp cracking confirms crucible survived thermal ramp intact.', ['src-rye-pottery-smithsonian']),
        },
        [makeFailure('MB000001-f1', 'High', 'Crucible cracks from thermal shock and leaks molten metal into hearth ash.', 'Cold or damp crucible was plunged directly into an intense bellows blast.', 'Dry crucibles thoroughly, use heavily tempered open-textured refractory clay, and ramp heat gradually over 20–30 minutes.', ['src-copper-chalcolithic-tp', 'src-rye-pottery-smithsonian'])]
      ),
      atomicStep('MB000001-s1b', 'Load malachite and charcoal in layers',
        'Load alternating layers of crushed malachite and fine charcoal powder.',
        ['src-copper-chalcolithic-tp', 'src-rye-pottery-smithsonian'],
        {},
        []
      ),
      atomicStep('MB000001-s1c', 'Cover with glowing charcoal',
        'Cover the charge with a thick glowing charcoal cap to maintain a CO-rich reducing zone.',
        ['src-copper-chalcolithic-tp', 'src-rye-pottery-smithsonian'],
        {},
        []
      ),
      atomicStep('MB000001-s2', 'Blow air to exceed 1100°C',
        'Direct steady air from bellows through a clay tuyere into the charcoal bed above and around the crucible to sustain >1100°C for 20–40 minutes.',
        ['src-copper-chalcolithic-tp'],
        {
          visual: aiClaim('Charcoal core glows bright yellow-orange (~1100–1200°C) with characteristic pale green-blue copper flame tints flickering above the crucible.', ['src-copper-chalcolithic-tp']),
          olfactory: plainUnknownClaim('No sourced smell cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('MB000001-s2b', 'Let the copper coalesce',
        'Hold the heat while malachite decomposes to CuO, CO reduces CuO → Cu, and liquid copper coalesces into prills or a bottom button.',
        ['src-copper-chalcolithic-tp'],
        {},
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
  makeCoreNode({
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
      atomicStep('MB000002-s1', 'Dry and preheat the furnace',
        'Dry and preheat the clay shaft furnace thoroughly.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {},
        []
      ),
      atomicStep('MB000002-s1b', 'Establish a glowing charcoal column',
        'Establish a full incandescent charcoal column under a steady tuyere air blast.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {
          visual: aiClaim('Internal combustion zone ahead of the tuyere reaches bright yellow-white (>1200°C) while CO flame burns pale blue-orange at the top shaft throat.', ['src-haubner-bloomery-2014']),
          auditory: aiClaim('Steady rhythmic bellows roar without choking indicates unobstructed tuyere airflow.', ['src-haubner-bloomery-2014']),
        },
        []
      ),
      atomicStep('MB000002-s1c', 'Charge charcoal and ore',
        'Add measured charges of charcoal and roasted iron ore (~1:1 to 1.5:1 charcoal:ore by weight) as the burden descends.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {},
        [makeFailure('MB000002-f1', 'High', 'Viscous slag freezes over the tuyere nozzle, choking airflow and aborting the smelt.', 'Too little silica or temperature drop below ~1150–1200°C prevented fluid fayalite (Fe2SiO4) formation.', 'Maintain steady blast rate, clear slag gently from the tuyere with an iron rod, and tap molten slag periodically through the lower tap arch.', ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'])]
      ),
      atomicStep('MB000002-s2', 'Tap the slag',
        'Open the lower tap hole to drain the liquid black fayalite slag.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {},
        []
      ),
      atomicStep('MB000002-s2b', 'Burn down the last charge',
        'Burn down the final charge.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {},
        []
      ),
      atomicStep('MB000002-s2c', 'Extract the bloom',
        'Open the furnace base and extract the glowing spongy iron bloom with tongs.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {
          visual: aiClaim('Liquid fayalite slag flows dark orange-red and solidifies black-glassy; raw bloom glows bright yellow-orange and sprays bright slag droplets under initial compression blows.', ['src-haubner-bloomery-2014']),
        },
        []
      ),
      atomicStep('MB000002-s2d', 'Hammer the bloom at once',
        'Compact the bloom immediately with controlled hammer blows on an anvil to expel trapped liquid slag and weld the iron grains.',
        ['src-haubner-bloomery-2014', 'src-stepanov-bloomery-2019'],
        {
          kinesthetic: aiClaim('Initially spongy bloom resists hammer rebound more firmly as slag drains and metal consolidates into solid iron.', ['src-haubner-bloomery-2014']),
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
  makeCoreNode({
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
      atomicStep('AA000001-s1', 'Blend carbon and nitrogen materials',
        'Blend coarse carbon bulking material with nitrogen-rich feedstocks (C:N 25–30:1), optionally mixing in 5–10% crushed charcoal.',
        ['src-usda-compost-neh637'],
        {
          visual: aiClaim('Mix contains visible coarse twigs/straw air channels rather than a dense matted paste.', ['src-usda-compost-neh637']),
        },
        []
      ),
      atomicStep('AA000001-s1b', 'Build a pile of at least 1 m³',
        'Build a pile at least 1 m × 1 m × 1 m so that it retains metabolic heat.',
        ['src-usda-compost-neh637'],
        {},
        [makeFailure('AA000001-f1', 'Medium', 'Pile fails to heat above ambient temperature.', 'Pile volume is too small (<0.8 m³), moisture dropped below ~35%, or carbon-to-nitrogen ratio is far above 40:1.', 'Increase pile mass, add nitrogen-rich greens, and water evenly while turning.', ['src-usda-compost-neh637'])]
      ),
      atomicStep('AA000001-s1c', 'Moisten evenly',
        'Moisten the pile evenly to 40–60% moisture.',
        ['src-usda-compost-neh637'],
        {
          tactile: aiClaim('Squeeze test: a tightly gripped handful feels damp and holds shape briefly with at most 1–2 drops of free water expressed.', ['src-usda-compost-neh637']),
        },
        []
      ),
      atomicStep('AA000001-s2', 'Measure the core temperature daily',
        'Measure the core temperature daily with a long-stem thermometer.',
        ['src-usda-compost-neh637'],
        {},
        []
      ),
      atomicStep('AA000001-s2b', 'Hold 55–65°C',
        'Sustain 55–65°C for at least 3 consecutive days (or 15 days with 5 turns for windrows per USDA NRCS guidelines) to reduce pathogens and weed seeds.',
        ['src-usda-compost-neh637'],
        {},
        []
      ),
      atomicStep('AA000001-s2c', 'Turn the pile',
        'Turn the pile when the core temperature drops or exceeds ~65–70°C.',
        ['src-usda-compost-neh637'],
        {
          visual: aiClaim('Warm water vapor rises when turning during peak thermophilic activity; finished cured compost is dark brown and crumbly with unrecognizable original feedstocks.', ['src-usda-compost-neh637']),
        },
        [makeFailure('AA000001-f2', 'Medium', 'Foul anaerobic odor and slimy clumps develop inside pile.', 'Excess water (>65%) or fine compacted feedstocks displaced air pores, shifting microbes to anaerobic fermentation.', 'Turn pile immediately while incorporating coarse dry carbon bulking material (straw or woodchips) to restore airflow.', ['src-usda-compost-neh637'])]
      ),
      atomicStep('AA000001-s2d', 'Cure',
        'Cure the compost until it stays at ambient temperature.',
        ['src-usda-compost-neh637'],
        {
          olfactory: aiClaim('Healthy aerobic compost smells earthy and faintly sweet; foul rotten-egg or sour odors indicate anaerobic oxygen starvation, while sharp ammonia indicates excess nitrogen.', ['src-usda-compost-neh637']),
        },
        []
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
  makeCoreNode({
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
    outputs: [makeResource('G-00140', '1', 'active evaporative clay cooler', 'Passive off-grid food cooler capable of reducing interior temperature significantly below hot, low-humidity ambient air.', ['src-mit-dlab-evap'])],
    tools: [],
    steps: [
      atomicStep('AB000001-s1', 'Check the outer pot',
        'Verify that the outer pot is unglazed and moderately porous: when it is filled, water seeps slowly and darkens the exterior.',
        ['src-mit-dlab-evap'],
        {},
        [makeFailure('AB000001-f1', 'High', 'Inner chamber shows little or no temperature drop.', 'Outer pot was glazed/vitrified (blocking evaporation), placed in direct sunlight, or ambient relative humidity exceeds ~60–70% (limiting evaporative gradient).', 'Use unglazed porous low-fired earthenware, relocate to a shaded well-ventilated spot, and recognize that evaporative cooling physics is inherently limited in humid climates.', ['src-mit-dlab-evap'])]
      ),
      atomicStep('AB000001-s1b', 'Plug the drain holes',
        'Plug any bottom drain holes so water cannot seep into the food space.',
        ['src-mit-dlab-evap'],
        {},
        []
      ),
      atomicStep('AB000001-s1c', 'Lay a wet sand bed',
        'Place a 3–5 cm wet sand bed in the outer pot.',
        ['src-mit-dlab-evap'],
        {},
        []
      ),
      atomicStep('AB000001-s1d', 'Center the inner pot and pack the gap',
        'Center the inner pot and pack clean, wet sand evenly around the gap.',
        ['src-mit-dlab-evap'],
        {
          visual: aiClaim('Outer pot wall visibly darkens with moisture within minutes of saturating the sand gap without free water pooling inside the food chamber.', ['src-mit-dlab-evap']),
          tactile: aiClaim('Outer terracotta surface feels noticeably cooler than ambient air when placed in a breeze.', ['src-mit-dlab-evap']),
        },
        []
      ),
      atomicStep('AB000001-s2', 'Place the cooler in shade and wind',
        'Position the cooler off the ground in a shaded, breezy location.',
        ['src-mit-dlab-evap'],
        {},
        []
      ),
      atomicStep('AB000001-s2b', 'Cover the top',
        'Cover the top with a damp breathable cloth.',
        ['src-mit-dlab-evap'],
        {},
        []
      ),
      atomicStep('AB000001-s2c', 'Rewet the sand',
        'Top up the sand with clean water once or twice daily.',
        ['src-mit-dlab-evap'],
        {},
        []
      ),
      atomicStep('AB000001-s2d', 'Clean the inner pot',
        'Clean the inner pot regularly to prevent mold on stored produce.',
        ['src-mit-dlab-evap'],
        {
          olfactory: aiClaim('Inner food chamber smells clean and earthy; musty odors indicate mold growth requiring washing and drying.', ['src-mit-dlab-evap']),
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
  makeCoreNode({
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
      atomicStep('CB000001-s1', 'Sieve the gravel and sand',
        'Sieve quarry or river rock and sand to exact size fractions.',
        ['src-cawst-bsf'],
        {},
        [makeFailure('CB000001-f1', 'High', 'Outlet flow rate is far too fast (>0.4 L/min) or stalls completely.', 'Sand was too coarse (poor pathogen removal) or contained excessive unwashed silt/clay that clogged pores.', 'Re-sieve sand to CAWST grain-size specification and re-wash until initial filtered turbidity clears.', ['src-cawst-bsf'])]
      ),
      atomicStep('CB000001-s1b', 'Wash the media',
        'Wash the media thoroughly until rinse water runs clear of silt, while keeping the fine sand grains needed for filtration.',
        ['src-cawst-bsf'],
        {
          tactile: aiClaim('Sand grains feel fine and gritty rather than sticky clay-silt.', ['src-cawst-bsf']),
        },
        []
      ),
      atomicStep('CB000001-s1c', 'Load the layers into standing water',
        'Load the underdrain gravel, the separating gravel, and ~54 cm of filtration sand into the water-filled housing to avoid air pockets.',
        ['src-cawst-bsf'],
        {
          visual: aiClaim('Top sand surface is level and sits 5 cm (acceptable range 4–6 cm) below the standing water level fixed by the outlet spout height.', ['src-cawst-bsf']),
        },
        []
      ),
      atomicStep('CB000001-s2', 'Pour through the diffuser',
        'Always pour raw water through the perforated diffuser plate so the sand surface is never disturbed.',
        ['src-cawst-bsf', 'src-who-hwts-2011'],
        {},
        []
      ),
      atomicStep('CB000001-s2b', 'Use it daily, with pauses',
        'Charge the filter daily and allow 1–48 hour pause periods so the living biolayer matures over ~2–4 weeks.',
        ['src-cawst-bsf', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Filtered effluent emerges visibly clear (<5–10 NTU) in a steady trickle rather than cloudy stream; standing water stays cleanly ~5 cm above sand during pause.', ['src-cawst-bsf']),
          olfactory: aiClaim('Effluent is free of stagnant sulfur odor (excess standing water depth >6 cm starves the biolayer of oxygen).', ['src-cawst-bsf']),
        },
        [makeFailure('CB000001-f2', 'High', 'Pathogen removal drops sharply because the biolayer died or was scoured away.', 'Standing water exceeded ~6 cm (oxygen starvation), filter dried out for days, chlorinated water was poured in, or water was poured without the diffuser plate.', 'Maintain 4–6 cm standing water, feed daily with unchlorinated raw water, always use the diffuser, and apply secondary disinfection (such as SODIS or boiling) during the 2–4 week ripening period.', ['src-cawst-bsf', 'src-who-hwts-2011'])]
      ),
      atomicStep('CB000001-s2c', 'Clean the top sand only when needed',
        'Perform a gentle "swirl-and-dump" cleaning of the top sand only when flow slows significantly.',
        ['src-cawst-bsf', 'src-who-hwts-2011'],
        {},
        []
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
  makeCoreNode({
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
      atomicStep('EA000001-s1', 'Wash a clear PET bottle',
        'Wash a clear, unscratched 1–2 L PET bottle with its labels removed.',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {},
        []
      ),
      atomicStep('EA000001-s1b', 'Check the turbidity',
        'Fill the bottle with clarified water, stand it upright on large newspaper headline print, and look straight down through the bottle neck to verify that headlines remain readable (<30 NTU).',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Newspaper headline text is clearly readable looking vertically through the full water column; bottle plastic is clear rather than hazy or deeply scratched.', ['src-eawag-sodis']),
        },
        [makeFailure('EA000001-f1', 'High', 'Pathogens survive treatment because UV-A failed to penetrate the water column.', 'Water turbidity exceeded 30 NTU, bottle volume was too thick (>2 L), or old scratched/tinted plastic blocked UV-A wavelengths.', 'Pre-filter turbid water (e.g., via biosand filter) until <30 NTU, use clear 1–2 L PET bottles, and replace hazy/scratched bottles every ~6 months.', ['src-eawag-sodis'])]
      ),
      atomicStep('EA000001-s1c', 'Add oxygen and fill it',
        'Shake the bottle half-full briefly to oxygenate the water, then fill it completely and cap it tightly.',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {
          tactile: plainUnknownClaim('No sourced touch cue has been recorded for this step.'),
        },
        []
      ),
      atomicStep('EA000001-s2', 'Lay the bottles in full sun',
        'Lay the capped bottles horizontally on a sun-exposed corrugated metal roof or dark reflective surface.',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {},
        []
      ),
      atomicStep('EA000001-s2b', 'Expose for 6 hours, or 2 days if cloudy',
        'Expose them for at least 6 continuous hours under bright sky (≥500 W/m²), or 2 consecutive days under ~50% cloud cover.',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {
          visual: aiClaim('Bottles rest fully unshaded horizontally; small dissolved-air microbubbles often form along warm interior walls.', ['src-eawag-sodis']),
          tactile: aiClaim('Exposed bottles feel distinctly warm (reaching 40–50°C+ on dark metal surfaces accelerates UV-A thermal synergy).', ['src-eawag-sodis']),
        },
        [makeFailure('EA000001-f2', 'High', 'Incomplete disinfection during heavy overcast or continuous rain.', 'Insufficient UV-A fluence reaches the bottle during dense overcast weather.', 'During continuous rain or heavy overcast, switch to boiling or approved chemical disinfection instead of SODIS.', ['src-eawag-sodis', 'src-who-hwts-2011'])]
      ),
      atomicStep('EA000001-s2c', 'Cool and drink from the bottle',
        'Allow the water to cool and drink it directly from the clean bottle.',
        ['src-eawag-sodis', 'src-who-hwts-2011'],
        {},
        []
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
  makeCoreNode({
    id: 'EA000002',
    title: 'Thermosiphon Passive Solar Water Heater',
    epoch: 'Industrial',
    tags: ['Energy', 'Infrastructure', 'Materials'],
    sources: ['src-doe-thermosiphon', 'src-usda-wood-handbook'],
    summary: 'Build a pump-free passive solar water heating system where solar-warmed water rises naturally by buoyancy from an equator-facing insulated flat-plate collector into an elevated insulated storage tank.',
    inputs: [
      makeResource('G-00029', '1', 'flat-plate solar collector (~1.5-2 m²)', 'Darkened conductive absorber tubing/plate in an insulated weatherproof box with UV-stable glazing.', ['src-doe-thermosiphon']),
      makeResource('G-00006', '1', 'structural collector & elevated tank stand', 'Braced timber or metal frame engineered to support full water-tank mass above the collector.', ['src-doe-thermosiphon', 'src-usda-wood-handbook']),
      makeResource('G-00158', '6-12', 'meters copper riser/header tubing', 'Thermally conductive corrosion-resistant absorber tubing bonded to dark absorber fins.', ['src-doe-thermosiphon']),
    ],
    outputs: [makeResource('G-00030', '80-150', 'liters/day solar-heated water', 'Passively heated domestic utility water delivered without electrical pumps.', ['src-doe-thermosiphon'])],
    tools: ['G-00039'],
    steps: [
      atomicStep('EA000002-s1', 'Aim the collector',
        'Mount the insulated collector facing true south (northern hemisphere) or true north (southern hemisphere) at a tilt angle near local latitude.',
        ['src-doe-thermosiphon'],
        {},
        []
      ),
      atomicStep('EA000002-s1b', 'Put the tank above the collector',
        'Position the bottom of the insulated storage tank at least 30–60 cm ABOVE the top of the collector, to enable passive buoyancy flow and prevent nighttime reverse thermosiphoning.',
        ['src-doe-thermosiphon'],
        {
          visual: aiClaim('All connecting pipes slope continuously upward from collector outlet to tank upper inlet with zero downward dips or air-lock humps.', ['src-doe-thermosiphon']),
          tactile: aiClaim('Top hot riser pipe feels distinctly warmer than the lower cold return pipe within 30–60 minutes of bright sunlight.', ['src-doe-thermosiphon']),
        },
        [makeFailure('EA000002-f1', 'High', 'Water fails to circulate (air lock) or tank loses all heat overnight (reverse thermosiphoning).', 'High spot in riser pipe trapped air bubbles, or tank was mounted level with/below the collector top allowing cooled night collector water to siphon warm tank water backward.', 'Eliminate pipe humps, install a manual/automatic air vent at the high point, and elevate the tank bottom ≥30 cm above the collector header.', ['src-doe-thermosiphon'])]
      ),
      atomicStep('EA000002-s2', 'Fit a relief valve',
        'Fit a proper pressure-and-temperature relief (T&P) valve to prevent steam over-pressurization during stagnation.',
        ['src-doe-thermosiphon'],
        {
          auditory: aiClaim('Boiling/gurgling noises in collector lines indicate airlock or stagnation overheating—vent safely and shade collector before servicing.', ['src-doe-thermosiphon']),
        },
        []
      ),
      atomicStep('EA000002-s2b', 'Insulate the tank and pipes',
        'Wrap the storage tank and external piping in weatherproof thermal insulation.',
        ['src-doe-thermosiphon'],
        {
          visual: aiClaim('Zero dripping joints under operating pressure and intact weatherproofing over tank insulation.', ['src-doe-thermosiphon']),
        },
        []
      ),
      atomicStep('EA000002-s2c', 'Protect it from freezing',
        'Use drain-down or indirect glycol heat-exchanger loops in any climate that freezes.',
        ['src-doe-thermosiphon'],
        {},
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
