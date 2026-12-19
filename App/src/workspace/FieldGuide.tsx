import { ExternalLink } from 'lucide-react';

export default function FieldGuide() {
  return (
    <article className="field-guide">
      <div className="page-heading">
        <div>
          <span className="eyebrow">A PRACTICAL START</span>
          <h1>Knowledge grows through evidence.</h1>
          <p>A guide to recording, connecting, and preserving what people know how to do.</p>
        </div>
      </div>
      <div className="guide-grid">
        <section className="card"><span className="step-number">01</span><h2>Begin with a draft</h2><p>Add a title, author, and branch. Record source material in Sources, then connect each claim to its evidence. Missing information belongs in an explicit unknown field with a reason.</p><p>Use Glossary for materials and tools. New terms begin as proposals; accepting one records the responsible maintainer. Propose new tags, epochs, or sub-blocks through the Taxonomy Proposals queue.</p></section>
        <section className="card"><span className="step-number">02</span><h2>Connect the prerequisites</h2><p>A prerequisite means another node is needed first. These links cannot form a cycle. An “improves” link describes a useful feedback relationship and may loop back.</p><p>Pin a dependency to a version when reproducibility matters. Inspect the ordered build sequence and full-chain Bill of Materials directly in the Node Reader.</p></section>
        <section className="card"><span className="step-number">03</span><h2>Keep every revision</h2><p>Editing creates a new version. Old instructions and evidence remain readable with structured diffs. Archive a node when it should leave the active collection; dependent references are preserved.</p><p>Review and replication records apply to the exact version assessed. A new version starts its own evidence history.</p></section>
        <section className="card">
          <span className="step-number">04</span><h2>Keep a backup you can restore</h2>
          <p>Choose <strong>Back up / import</strong> to download all saved revisions. Keep the SHA-256 checksum separately. Choose <strong>Test a restore</strong> and select the saved JSON file or the manifest and all its parts. The test runs in memory and leaves your archive untouched.</p>
          <p>Clearing site data removes the local workspace. Linked videos and papers stay online. Use BibTeX for citations or a FAIR publication package for sharing. Keep the complete backup private.</p>
        </section>
      </div>
      <section className="card">
        <h2>Follow a connection</h2>
        <p>In Explore, choose Graph and use Jump to node. Move between cards with the arrow keys and press Enter to open a record. Focus connections temporarily shows its immediate neighbors. Use Direct connections to follow a link to a pinned revision.</p>
      </section>
      <section className="card">
        <h2>Compare saved revisions</h2>
        <p>While editing an existing node, choose Preview changes to check your draft against the latest saved version. Look for claims needing renewed review and records that follow this node. Back to editing keeps your changes private until you save.</p>
        <p>In the reader, choose Compare revisions and select an earlier and a later version. Search the highlighted changes or filter by section. Choose Read to open a version.</p>
        <p>With one saved version, choose Revision details. Dependency impact shows which active records follow the latest version and which use a pin. Review history lists claim decisions and attestations by version.</p>
      </section>
      <section className="card">
        <h2>Find your next review</h2>
        <p>Open Evidence to search pending claims by title, record ID, or source ID. One record can contain several claims. Choose Source checks for citations that still need attention. After inspecting an item, choose Return to curation queue to keep your search, sort order, and page.</p>
      </section>
      <section className="card evidence-guide">
        <h2>Four evidence tiers</h2>
        <ol>
          <li><strong>Draft</strong><span>Work in progress. Missing evidence or unaccepted AI claims remain visible.</span></li>
          <li><strong>Internally consistent</strong><span>Passes structural and provenance-completeness checks. This does not establish scientific correctness.</span></li>
          <li><strong>Expert reviewed</strong><span>A named reviewer has recorded approval and qualifications for this revision.</span></li>
          <li><strong>Physically replicated</strong><span>An independent contributor has recorded a successful attempt, conditions, measurements, and supporting evidence.</span></li>
        </ol>
        <div className="notice">This local edition records attestations supplied by the user. It does not authenticate reviewer identities or certify safety. Conditions and hazards must be assessed separately.</div>
      </section>
      <section className="card">
        <h2>Human knowledge, visible assistance</h2>
        <p>AI may draft, but a claim counts only once a named human accepts it. AI-assisted candidates must keep their origin, model, and source information and require recorded human acceptance. Neither a source link nor a completed form is proof that an instruction works.</p>
        <p>Store unsuccessful replications and disagreements too. They help the next contributor understand where knowledge stops.</p>
      </section>
      <section className="card">
        <h2>Machine-readable schema &amp; research behind the design</h2>
        <div className="reference-links">
          <a href={`${import.meta.env.BASE_URL}schema/human-vault-v2.schema.json`} target="_blank" rel="noreferrer">Human Vault JSON Schema v2 (Draft 2020-12) <ExternalLink size={14} /></a>
          <a href={`${import.meta.env.BASE_URL}schema/human-vault-publication-v2.schema.json`} target="_blank" rel="noreferrer">Human Vault Publication Schema v2 (Draft 2020-12) <ExternalLink size={14} /></a>
          <a href="https://www.nature.com/articles/sdata201618" target="_blank" rel="noreferrer">FAIR principles for reusable scientific data <ExternalLink size={14} /></a>
          <a href="https://www.w3.org/TR/prov-o/" target="_blank" rel="noreferrer">W3C provenance model <ExternalLink size={14} /></a>
          <a href="https://www.nationalacademies.org/read/25303/chapter/3" target="_blank" rel="noreferrer">National Academies: reproducibility and replicability <ExternalLink size={14} /></a>
          <a href="https://www.inkandswitch.com/essay/local-first/" target="_blank" rel="noreferrer">Local-first software and data ownership <ExternalLink size={14} /></a>
          <a href="https://support.orcid.org/hc/en-us/articles/360006972413-Does-an-ORCID-iD-assure-my-identity" target="_blank" rel="noreferrer">What ORCID does and does not verify <ExternalLink size={14} /></a>
        </div>
      </section>
    </article>
  );
}
