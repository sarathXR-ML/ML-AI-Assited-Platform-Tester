import { generateTestDraft } from '../ai/generator';

async function runPrismProofs() {
  console.log('========================================================');
  console.log('🤖 Running AI Test Generator Proofs for 3 Prism Flows');
  console.log('========================================================\n');

  const flows = [
    {
      name: 'draft-lead-explorer-analytics',
      description: 'Lead user signs into Prism staff portal at /dashboard/login with password and TOTP, navigates to Candidates roster, applies filter, opens Explorer and verifies pool analytics KPI cards render'
    },
    {
      name: 'draft-assessor-queue-tabs',
      description: 'Assessor user signs into Prism staff portal at /dashboard/login with password and TOTP, opens assigned candidate queue at /dashboard/candidates, clicks candidate to open Detail tabs (profile, scoring, responses, timeline), and confirms RBAC isolation'
    },
    {
      name: 'draft-ibm-persistence-check',
      description: 'Item-Bank Manager signs into Prism staff portal at /dashboard/login with password and TOTP, navigates to Browse Items at /dashboard/items, verifies items list persists across full page reload and brand new browser session context'
    }
  ];

  for (let i = 0; i < flows.length; i++) {
    const f = flows[i];
    console.log(`\n--- Flow ${i + 1}/${flows.length}: ${f.name} ---`);
    console.log(`Prompt: "${f.description}"`);
    const path = await generateTestDraft(f.description, f.name, 'prism');
    console.log(`Generated: ${path}`);
  }

  console.log('\n========================================================');
  console.log('✅ All 3 Prism AI test generator proofs completed!');
  console.log('========================================================');
}

runPrismProofs().catch((err) => {
  console.error('❌ Failed running AI generator proofs:', err);
  process.exit(1);
});
