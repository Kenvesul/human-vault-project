// The existing Pages job uploads App/dist from a clean checkout. Everywhere
// else, including the separate CI job, protect the full app in dist.
const publishing = process.env.GITHUB_ACTIONS === 'true' && process.env.VITE_HV_DEMO === '1';
export const demoOutDir = publishing ? 'dist' : 'dist-demo';
export const demoBase = process.env.HV_BASE || '/human-vault-project/';
