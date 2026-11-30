import { neon } from "@neondatabase/serverless";
import { config } from "dotenv";

config({ path: ".env.local" });

const sql = neon(process.env.DATABASE_URL!);

async function seedClassification() {
  console.log("Seeding industries, professions, skills...");
  
  // Industries
  const industries = [
    { name: "Technology", slug: "technology", description: "Software, IT, and technology roles", displayOrder: 1 },
    { name: "Healthcare", slug: "healthcare", description: "Medical, nursing, and healthcare roles", displayOrder: 2 },
    { name: "Finance", slug: "finance", description: "Banking, accounting, and financial services", displayOrder: 3 },
    { name: "Engineering", slug: "engineering", description: "Civil, mechanical, electrical, and other engineering", displayOrder: 4 },
    { name: "Education", slug: "education", description: "Teaching, training, and academic roles", displayOrder: 5 },
    { name: "Sales & Marketing", slug: "sales-marketing", description: "Sales, marketing, and business development", displayOrder: 6 },
    { name: "Human Resources", slug: "human-resources", description: "HR, recruiting, and people operations", displayOrder: 7 },
    { name: "Operations & Logistics", slug: "operations-logistics", description: "Supply chain, operations, and logistics", displayOrder: 8 },
    { name: "Customer Service", slug: "customer-service", description: "Support, customer success, and service roles", displayOrder: 9 },
    { name: "Legal", slug: "legal", description: "Legal, compliance, and regulatory roles", displayOrder: 10 },
    { name: "Creative & Design", slug: "creative-design", description: "Design, creative, and media roles", displayOrder: 11 },
    { name: "Hospitality & Tourism", slug: "hospitality-tourism", description: "Hotel, restaurant, and tourism roles", displayOrder: 12 },
    { name: "Construction & Real Estate", slug: "construction-real-estate", description: "Construction, property, and real estate", displayOrder: 13 },
    { name: "Manufacturing", slug: "manufacturing", description: "Production, manufacturing, and industrial", displayOrder: 14 },
    { name: "Government & Public Sector", slug: "government-public-sector", description: "Government, NGO, and public administration", displayOrder: 15 },
    { name: "Agriculture", slug: "agriculture", description: "Farming, agriculture, and food production", displayOrder: 16 },
    { name: "Energy & Utilities", slug: "energy-utilities", description: "Oil, gas, renewable energy, and utilities", displayOrder: 17 },
    { name: "Transportation", slug: "transportation", description: "Transport, logistics, and automotive", displayOrder: 18 },
    { name: "Media & Communications", slug: "media-communications", description: "Journalism, PR, and communications", displayOrder: 19 },
    { name: "Science & Research", slug: "science-research", description: "Scientific research and development", displayOrder: 20 },
  ];

  for (const ind of industries) {
    await sql`
      INSERT INTO hireuo_industries (name, slug, description, display_order)
      VALUES (${ind.name}, ${ind.slug}, ${ind.description}, ${ind.displayOrder})
      ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        display_order = EXCLUDED.display_order,
        updated_at = now()
    `;
    console.log(`  ✓ Industry: ${ind.name}`);
  }

  // Get industry IDs
  const industryRows = await sql`SELECT id, slug FROM hireuo_industries`;
  const industryMap = Object.fromEntries(industryRows.map((r: any) => [r.slug, r.id]));

  // Professions (linked to industries)
  const professions = [
    // Technology
    { industry: "technology", name: "Software Developer", slug: "software-developer", description: "Backend, frontend, full-stack development", displayOrder: 1 },
    { industry: "technology", name: "DevOps Engineer", slug: "devops-engineer", description: "Infrastructure, CI/CD, cloud platforms", displayOrder: 2 },
    { industry: "technology", name: "Data Scientist", slug: "data-scientist", description: "Machine learning, analytics, statistics", displayOrder: 3 },
    { industry: "technology", name: "Product Manager", slug: "product-manager", description: "Product strategy, roadmap, execution", displayOrder: 4 },
    { industry: "technology", name: "UX/UI Designer", slug: "ux-ui-designer", description: "User experience and interface design", displayOrder: 5 },
    { industry: "technology", name: "QA Engineer", slug: "qa-engineer", description: "Quality assurance, testing, automation", displayOrder: 6 },
    { industry: "technology", name: "Engineering Manager", slug: "engineering-manager", description: "Technical leadership, team management", displayOrder: 7 },
    { industry: "technology", name: "System Administrator", slug: "system-administrator", description: "Server, network, infrastructure management", displayOrder: 8 },
    { industry: "technology", name: "Cybersecurity Analyst", slug: "cybersecurity-analyst", description: "Security monitoring, incident response", displayOrder: 9 },
    { industry: "technology", name: "Mobile Developer", slug: "mobile-developer", description: "iOS, Android, cross-platform mobile apps", displayOrder: 10 },
    
    // Healthcare
    { industry: "healthcare", name: "Registered Nurse", slug: "registered-nurse", description: "Patient care, clinical nursing", displayOrder: 1 },
    { industry: "healthcare", name: "Medical Doctor", slug: "medical-doctor", description: "Physician, specialist roles", displayOrder: 2 },
    { industry: "healthcare", name: "Pharmacist", slug: "pharmacist", description: "Medication dispensing, patient counseling", displayOrder: 3 },
    { industry: "healthcare", name: "Medical Laboratory Scientist", slug: "medical-laboratory-scientist", description: "Diagnostic testing, lab operations", displayOrder: 4 },
    { industry: "healthcare", name: "Physiotherapist", slug: "physiotherapist", description: "Physical therapy, rehabilitation", displayOrder: 5 },
    { industry: "healthcare", name: "Healthcare Administrator", slug: "healthcare-administrator", description: "Hospital, clinic management", displayOrder: 6 },
    
    // Finance
    { industry: "finance", name: "Accountant", slug: "accountant", description: "Financial accounting, reporting, audit", displayOrder: 1 },
    { industry: "finance", name: "Financial Analyst", slug: "financial-analyst", description: "Investment analysis, financial modeling", displayOrder: 2 },
    { industry: "finance", name: "Auditor", slug: "auditor", description: "Internal, external audit, compliance", displayOrder: 3 },
    { industry: "finance", name: "Tax Specialist", slug: "tax-specialist", description: "Tax planning, compliance, advisory", displayOrder: 4 },
    { industry: "finance", name: "Investment Banker", slug: "investment-banker", description: "M&A, capital markets, advisory", displayOrder: 5 },
    { industry: "finance", name: "Risk Manager", slug: "risk-manager", description: "Credit, market, operational risk", displayOrder: 6 },
    
    // Engineering
    { industry: "engineering", name: "Civil Engineer", slug: "civil-engineer", description: "Infrastructure, construction, structural", displayOrder: 1 },
    { industry: "engineering", name: "Mechanical Engineer", slug: "mechanical-engineer", description: "HVAC, machinery, product design", displayOrder: 2 },
    { industry: "engineering", name: "Electrical Engineer", slug: "electrical-engineer", description: "Power systems, electronics, controls", displayOrder: 3 },
    { industry: "engineering", name: "Chemical Engineer", slug: "chemical-engineer", description: "Process engineering, petrochemicals", displayOrder: 4 },
    { industry: "engineering", name: "Project Engineer", slug: "project-engineer", description: "Engineering project management", displayOrder: 5 },
    
    // Education
    { industry: "education", name: "Teacher", slug: "teacher", description: "Primary, secondary, subject specialist", displayOrder: 1 },
    { industry: "education", name: "University Lecturer", slug: "university-lecturer", description: "Higher education teaching, research", displayOrder: 2 },
    { industry: "education", name: "Corporate Trainer", slug: "corporate-trainer", description: "Workplace learning, development", displayOrder: 3 },
    { industry: "education", name: "Curriculum Developer", slug: "curriculum-developer", description: "Educational content, assessment design", displayOrder: 4 },
    
    // Sales & Marketing
    { industry: "sales-marketing", name: "Sales Representative", slug: "sales-representative", description: "B2B, B2C sales, account management", displayOrder: 1 },
    { industry: "sales-marketing", name: "Digital Marketer", slug: "digital-marketer", description: "SEO, SEM, social media, email", displayOrder: 2 },
    { industry: "sales-marketing", name: "Marketing Manager", slug: "marketing-manager", description: "Brand, campaign, strategy", displayOrder: 3 },
    { industry: "sales-marketing", name: "Business Development Manager", slug: "business-development-manager", description: "Partnerships, growth, new markets", displayOrder: 4 },
    { industry: "sales-marketing", name: "Content Writer", slug: "content-writer", description: "Copywriting, content strategy", displayOrder: 5 },
    
    // Human Resources
    { industry: "human-resources", name: "HR Generalist", slug: "hr-generalist", description: "Employee relations, policies, HR operations", displayOrder: 1 },
    { industry: "human-resources", name: "Recruiter", slug: "recruiter", description: "Talent acquisition, sourcing, hiring", displayOrder: 2 },
    { industry: "human-resources", name: "Compensation & Benefits Specialist", slug: "compensation-benefits-specialist", description: "Salary, benefits, total rewards", displayOrder: 3 },
    { industry: "human-resources", name: "Learning & Development Manager", slug: "learning-development-manager", description: "Training, career development", displayOrder: 4 },
    
    // Operations & Logistics
    { industry: "operations-logistics", name: "Operations Manager", slug: "operations-manager", description: "Process improvement, efficiency", displayOrder: 1 },
    { industry: "operations-logistics", name: "Supply Chain Analyst", slug: "supply-chain-analyst", description: "Procurement, inventory, logistics", displayOrder: 2 },
    { industry: "operations-logistics", name: "Warehouse Manager", slug: "warehouse-manager", description: "Storage, distribution, fulfillment", displayOrder: 3 },
    { industry: "operations-logistics", name: "Procurement Officer", slug: "procurement-officer", description: "Vendor management, purchasing", displayOrder: 4 },
    
    // Customer Service
    { industry: "customer-service", name: "Customer Support Agent", slug: "customer-support-agent", description: "Ticket resolution, customer communication", displayOrder: 1 },
    { industry: "customer-service", name: "Customer Success Manager", slug: "customer-success-manager", description: "Retention, upsell, relationship management", displayOrder: 2 },
    { industry: "customer-service", name: "Technical Support Engineer", slug: "technical-support-engineer", description: "Technical troubleshooting, escalation", displayOrder: 3 },
    
    // Legal
    { industry: "legal", name: "Corporate Lawyer", slug: "corporate-lawyer", description: "Contracts, M&A, compliance", displayOrder: 1 },
    { industry: "legal", name: "Litigation Attorney", slug: "litigation-attorney", description: "Dispute resolution, court representation", displayOrder: 2 },
    { industry: "legal", name: "Compliance Officer", slug: "compliance-officer", description: "Regulatory compliance, risk", displayOrder: 3 },
    { industry: "legal", name: "Paralegal", slug: "paralegal", description: "Legal research, document preparation", displayOrder: 4 },
    
    // Creative & Design
    { industry: "creative-design", name: "Graphic Designer", slug: "graphic-designer", description: "Brand, print, digital design", displayOrder: 1 },
    { industry: "creative-design", name: "Video Editor", slug: "video-editor", description: "Post-production, motion graphics", displayOrder: 2 },
    { industry: "creative-design", name: "Creative Director", slug: "creative-director", description: "Creative strategy, team leadership", displayOrder: 3 },
    { industry: "creative-design", name: "Copywriter", slug: "copywriter", description: "Advertising, marketing copy", displayOrder: 4 },
    
    // Other industries - generic professions
    { industry: "construction-real-estate", name: "Project Manager", slug: "project-manager-construction", description: "Construction project management", displayOrder: 1 },
    { industry: "construction-real-estate", name: "Real Estate Agent", slug: "real-estate-agent", description: "Property sales, leasing", displayOrder: 2 },
    { industry: "hospitality-tourism", name: "Hotel Manager", slug: "hotel-manager", description: "Hotel operations, guest services", displayOrder: 1 },
    { industry: "manufacturing", name: "Production Supervisor", slug: "production-supervisor", description: "Manufacturing operations, quality", displayOrder: 1 },
    { industry: "government-public-sector", name: "Policy Analyst", slug: "policy-analyst", description: "Public policy, government programs", displayOrder: 1 },
    { industry: "agriculture", name: "Agronomist", slug: "agronomist", description: "Crop science, soil management", displayOrder: 1 },
    { industry: "energy-utilities", name: "Electrical Engineer", slug: "electrical-engineer-energy", description: "Power generation, distribution", displayOrder: 1 },
    { industry: "transportation", name: "Logistics Coordinator", slug: "logistics-coordinator", description: "Transport planning, fleet management", displayOrder: 1 },
    { industry: "media-communications", name: "Journalist", slug: "journalist", description: "News reporting, investigative", displayOrder: 1 },
    { industry: "science-research", name: "Research Scientist", slug: "research-scientist", description: "Scientific research, experimentation", displayOrder: 1 },
  ];

  for (const prof of professions) {
    const industryId = industryMap[prof.industry];
    if (!industryId) {
      console.log(`  ⚠ Industry not found: ${prof.industry}`);
      continue;
    }
    await sql`
      INSERT INTO hireuo_professions (industry_id, name, slug, description, display_order)
      VALUES (${industryId}, ${prof.name}, ${prof.slug}, ${prof.description}, ${prof.displayOrder})
      ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        industry_id = EXCLUDED.industry_id,
        description = EXCLUDED.description,
        display_order = EXCLUDED.display_order,
        updated_at = now()
    `;
    console.log(`  ✓ Profession: ${prof.name} (${prof.industry})`);
  }

  // Skills
  const skills = [
    // Programming
    { name: "JavaScript", slug: "javascript", category: "programming" },
    { name: "TypeScript", slug: "typescript", category: "programming" },
    { name: "Python", slug: "python", category: "programming" },
    { name: "Java", slug: "java", category: "programming" },
    { name: "C#", slug: "csharp", category: "programming" },
    { name: "Go", slug: "go", category: "programming" },
    { name: "Rust", slug: "rust", category: "programming" },
    { name: "PHP", slug: "php", category: "programming" },
    { name: "Ruby", slug: "ruby", category: "programming" },
    { name: "Swift", slug: "swift", category: "programming" },
    { name: "Kotlin", slug: "kotlin", category: "programming" },
    { name: "C++", slug: "cpp", category: "programming" },
    { name: "C", slug: "c", category: "programming" },
    { name: "SQL", slug: "sql", category: "programming" },
    { name: "NoSQL", slug: "nosql", category: "programming" },
    
    // Frameworks
    { name: "React", slug: "react", category: "framework" },
    { name: "Next.js", slug: "nextjs", category: "framework" },
    { name: "Vue.js", slug: "vuejs", category: "framework" },
    { name: "Angular", slug: "angular", category: "framework" },
    { name: "Node.js", slug: "nodejs", category: "framework" },
    { name: "Express", slug: "express", category: "framework" },
    { name: "Django", slug: "django", category: "framework" },
    { name: "Flask", slug: "flask", category: "framework" },
    { name: "Spring Boot", slug: "spring-boot", category: "framework" },
    { name: ".NET Core", slug: "dotnet-core", category: "framework" },
    { name: "Laravel", slug: "laravel", category: "framework" },
    { name: "Rails", slug: "rails", category: "framework" },
    
    // Cloud & DevOps
    { name: "AWS", slug: "aws", category: "cloud-devops" },
    { name: "Azure", slug: "azure", category: "cloud-devops" },
    { name: "Google Cloud", slug: "google-cloud", category: "cloud-devops" },
    { name: "Docker", slug: "docker", category: "cloud-devops" },
    { name: "Kubernetes", slug: "kubernetes", category: "cloud-devops" },
    { name: "Terraform", slug: "terraform", category: "cloud-devops" },
    { name: "CI/CD", slug: "ci-cd", category: "cloud-devops" },
    { name: "Jenkins", slug: "jenkins", category: "cloud-devops" },
    { name: "GitHub Actions", slug: "github-actions", category: "cloud-devops" },
    { name: "GitLab CI", slug: "gitlab-ci", category: "cloud-devops" },
    
    // Data & AI
    { name: "Machine Learning", slug: "machine-learning", category: "data-ai" },
    { name: "Deep Learning", slug: "deep-learning", category: "data-ai" },
    { name: "TensorFlow", slug: "tensorflow", category: "data-ai" },
    { name: "PyTorch", slug: "pytorch", category: "data-ai" },
    { name: "Pandas", slug: "pandas", category: "data-ai" },
    { name: "NumPy", slug: "numpy", category: "data-ai" },
    { name: "Data Visualization", slug: "data-visualization", category: "data-ai" },
    { name: "Tableau", slug: "tableau", category: "data-ai" },
    { name: "Power BI", slug: "power-bi", category: "data-ai" },
    { name: "Big Data", slug: "big-data", category: "data-ai" },
    { name: "Spark", slug: "spark", category: "data-ai" },
    { name: "Kafka", slug: "kafka", category: "data-ai" },
    
    // Design
    { name: "Figma", slug: "figma", category: "design" },
    { name: "Adobe XD", slug: "adobe-xd", category: "design" },
    { name: "Sketch", slug: "sketch", category: "design" },
    { name: "Photoshop", slug: "photoshop", category: "design" },
    { name: "Illustrator", slug: "illustrator", category: "design" },
    { name: "InDesign", slug: "indesign", category: "design" },
    { name: "UI Design", slug: "ui-design", category: "design" },
    { name: "UX Research", slug: "ux-research", category: "design" },
    { name: "Prototyping", slug: "prototyping", category: "design" },
    
    // Business & Finance
    { name: "Financial Modeling", slug: "financial-modeling", category: "business-finance" },
    { name: "Excel", slug: "excel", category: "business-finance" },
    { name: "Accounting", slug: "accounting", category: "business-finance" },
    { name: "Audit", slug: "audit", category: "business-finance" },
    { name: "Tax Preparation", slug: "tax-preparation", category: "business-finance" },
    { name: "Risk Assessment", slug: "risk-assessment", category: "business-finance" },
    { name: "Investment Analysis", slug: "investment-analysis", category: "business-finance" },
    { name: "Budgeting", slug: "budgeting", category: "business-finance" },
    { name: "Forecasting", slug: "forecasting", category: "business-finance" },
    
    // Marketing
    { name: "SEO", slug: "seo", category: "marketing" },
    { name: "SEM", slug: "sem", category: "marketing" },
    { name: "Google Analytics", slug: "google-analytics", category: "marketing" },
    { name: "Social Media Marketing", slug: "social-media-marketing", category: "marketing" },
    { name: "Content Marketing", slug: "content-marketing", category: "marketing" },
    { name: "Email Marketing", slug: "email-marketing", category: "marketing" },
    { name: "Marketing Automation", slug: "marketing-automation", category: "marketing" },
    { name: "A/B Testing", slug: "ab-testing", category: "marketing" },
    { name: "Conversion Optimization", slug: "conversion-optimization", category: "marketing" },
    
    // Sales
    { name: "B2B Sales", slug: "b2b-sales", category: "sales" },
    { name: "B2C Sales", slug: "b2c-sales", category: "sales" },
    { name: "Account Management", slug: "account-management", category: "sales" },
    { name: "Lead Generation", slug: "lead-generation", category: "sales" },
    { name: "CRM", slug: "crm", category: "sales" },
    { name: "Salesforce", slug: "salesforce", category: "sales" },
    { name: "HubSpot", slug: "hubspot", category: "sales" },
    { name: "Negotiation", slug: "negotiation", category: "sales" },
    
    // Project Management
    { name: "Agile", slug: "agile", category: "project-management" },
    { name: "Scrum", slug: "scrum", category: "project-management" },
    { name: "Kanban", slug: "kanban", category: "project-management" },
    { name: "Jira", slug: "jira", category: "project-management" },
    { name: "Project Planning", slug: "project-planning", category: "project-management" },
    { name: "Risk Management", slug: "risk-management", category: "project-management" },
    { name: "Stakeholder Management", slug: "stakeholder-management", category: "project-management" },
    
    // HR
    { name: "Recruiting", slug: "recruiting", category: "hr" },
    { name: "Employee Relations", slug: "employee-relations", category: "hr" },
    { name: "Performance Management", slug: "performance-management", category: "hr" },
    { name: "HRIS", slug: "hris", category: "hr" },
    { name: "Workday", slug: "workday", category: "hr" },
    { name: "BambooHR", slug: "bamboohr", category: "hr" },
    { name: "Compensation Planning", slug: "compensation-planning", category: "hr" },
    { name: "Benefits Administration", slug: "benefits-administration", category: "hr" },
    
    // Languages
    { name: "English", slug: "english", category: "language" },
    { name: "French", slug: "french", category: "language" },
    { name: "Spanish", slug: "spanish", category: "language" },
    { name: "German", slug: "german", category: "language" },
    { name: "Mandarin", slug: "mandarin", category: "language" },
    { name: "Arabic", slug: "arabic", category: "language" },
    { name: "Hausa", slug: "hausa", category: "language" },
    { name: "Yoruba", slug: "yoruba", category: "language" },
    { name: "Igbo", slug: "igbo", category: "language" },
    { name: "Portuguese", slug: "portuguese", category: "language" },
  ];

  for (const skill of skills) {
    await sql`
      INSERT INTO hireuo_skills (name, slug, category)
      VALUES (${skill.name}, ${skill.slug}, ${skill.category})
      ON CONFLICT (slug) DO UPDATE SET
        name = EXCLUDED.name,
        category = EXCLUDED.category,
        updated_at = now()
    `;
    console.log(`  ✓ Skill: ${skill.name} (${skill.category})`);
  }

  console.log("\n✅ Classification seeding complete!");
}

seedClassification().catch(console.error);